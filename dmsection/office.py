"""Office documents: Word (.docx) and Excel (.xlsx) export and import for the in-app editors.

Documents live in the items table (kinds "wdoc" for Word, "wsheet" for spreadsheets) like every other record.
This blueprint only converts: editor HTML -> .docx, editor sheets -> .xlsx (formulas kept), and uploaded
.docx / .xlsx / .csv -> editor HTML / sheets.
"""
import csv
import io
import re
from html.parser import HTMLParser

from flask import Blueprint, jsonify, request, send_file

from .auth import login_required

bp = Blueprint("office", __name__)
MAX_UPLOAD = 25 * 1024 * 1024
FONT = "Mangal"  # ships with Windows and renders Devanagari


def _err(code, message, status=400):
    return jsonify(error=code, message=message), status


def _safe_name(title, ext):
    base = re.sub(r"[^\w\u0900-\u097F .()-]+", "", str(title or "")).strip()[:80] or "document"
    ascii_name = re.sub(r"[^A-Za-z0-9._-]+", "-", base).strip("-") or "document"
    return ascii_name + ext, base + ext


def _send(data, title, ext, mimetype):
    ascii_name, _ = _safe_name(title, ext)
    return send_file(io.BytesIO(data), mimetype=mimetype, as_attachment=True, download_name=ascii_name)


# ------------------------------------------------------------------ HTML -> .docx
class _DocxBuilder(HTMLParser):
    BLOCK = {"p", "div", "h1", "h2", "h3", "h4", "li", "blockquote"}

    def __init__(self, doc):
        super().__init__(convert_charrefs=True)
        from docx.shared import Pt
        self.Pt = Pt
        self.doc = doc
        self.para = None
        self.fmt = []          # stack of dicts: bold/italic/underline/strike/size/color/font
        self.lists = []        # stack of "ul"/"ol"
        self.table = None      # (table, row index, col index, rows data)
        self.cell = None
        self.align = None

    # helpers
    def _style_of(self, attrs):
        st = dict(attrs).get("style", "") or ""
        out = {}
        m = re.search(r"text-align\s*:\s*(left|right|center|justify)", st)
        if m:
            out["align"] = m.group(1)
        m = re.search(r"font-size\s*:\s*([\d.]+)\s*(pt|px)", st)
        if m:
            v = float(m.group(1))
            out["size"] = v if m.group(2) == "pt" else v * 0.75
        m = re.search(r"(?<!background-)color\s*:\s*#?([0-9a-fA-F]{6})", st)
        if m:
            out["color"] = m.group(1)
        m = re.search(r"font-family\s*:\s*['\"]?([^;'\",]+)", st)
        if m:
            out["font"] = m.group(1).strip()
        if re.search(r"font-weight\s*:\s*(bold|[6-9]00)", st):
            out["bold"] = True
        if "italic" in st:
            out["italic"] = True
        if "underline" in st:
            out["underline"] = True
        if "line-through" in st:
            out["strike"] = True
        return out

    def _new_para(self, style=None, align=None):
        target = self.cell if self.cell is not None else self.doc
        if self.cell is not None and len(self.cell.paragraphs) == 1 and not self.cell.paragraphs[0].text and self.para is None:
            self.para = self.cell.paragraphs[0]
        else:
            self.para = target.add_paragraph(style=style) if style else target.add_paragraph()
        a = align or self.align
        if a:
            from docx.enum.text import WD_ALIGN_PARAGRAPH as A
            self.para.alignment = {"left": A.LEFT, "right": A.RIGHT, "center": A.CENTER, "justify": A.JUSTIFY}[a]
        return self.para

    def _run(self, text):
        if self.para is None:
            self._new_para()
        run = self.para.add_run(text)
        f = {}
        for x in self.fmt:
            f.update(x)
        run.bold = f.get("bold") or None
        run.italic = f.get("italic") or None
        run.underline = f.get("underline") or None
        if f.get("strike"):
            run.font.strike = True
        if f.get("size"):
            run.font.size = self.Pt(f["size"])
        if f.get("color"):
            from docx.shared import RGBColor
            run.font.color.rgb = RGBColor.from_string(f["color"].upper())
        font = f.get("font") or FONT
        run.font.name = font
        rpr = run._element.get_or_add_rPr()
        fonts = rpr.find("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}rFonts")
        if fonts is None:
            from docx.oxml import OxmlElement
            fonts = OxmlElement("w:rFonts")
            rpr.append(fonts)
        from docx.oxml.ns import qn
        fonts.set(qn("w:cs"), font)
        fonts.set(qn("w:hAnsi"), font)
        fonts.set(qn("w:ascii"), font)

    # parser events
    def handle_starttag(self, tag, attrs):
        st = self._style_of(attrs)
        if tag in ("b", "strong"):
            self.fmt.append({"bold": True})
        elif tag in ("i", "em"):
            self.fmt.append({"italic": True})
        elif tag == "u":
            self.fmt.append({"underline": True})
        elif tag in ("s", "strike", "del"):
            self.fmt.append({"strike": True})
        elif tag in ("span", "font"):
            d = dict(attrs)
            if tag == "font" and d.get("color"):
                st["color"] = d["color"].lstrip("#")
            if tag == "font" and d.get("face"):
                st["font"] = d["face"]
            self.fmt.append({k: v for k, v in st.items() if k != "align"})
        elif tag in ("ul", "ol"):
            self.lists.append(tag)
        elif tag == "br":
            if self.para is None:
                self._new_para()
            self.para.add_run().add_break()
        elif tag == "hr":
            self._new_para().add_run("_" * 60)
            self.para = None
        elif tag == "table":
            self.table = {"rows": [], "cur": None}
        elif tag == "tr" and self.table is not None:
            self.table["cur"] = []
            self.table["rows"].append(self.table["cur"])
        elif tag in ("td", "th") and self.table is not None and self.table["cur"] is not None:
            self.table["cur"].append({"parts": [], "head": tag == "th"})
        elif tag in self.BLOCK:
            if self.table is not None and self.table.get("cur"):
                return
            self.align = st.get("align")
            if tag in ("h1", "h2", "h3", "h4"):
                self._new_para(style="Heading " + tag[1])
            elif tag == "li":
                kind = self.lists[-1] if self.lists else "ul"
                self._new_para(style="List Number" if kind == "ol" else "List Bullet")
            else:
                self._new_para()
            if "page-break-before" in (dict(attrs).get("style") or "") or "pagebreak" in (dict(attrs).get("class") or ""):
                from docx.enum.text import WD_BREAK
                self.para.add_run().add_break(WD_BREAK.PAGE)
            self.fmt.append({k: v for k, v in st.items() if k != "align"})

    def handle_endtag(self, tag):
        if tag in ("b", "strong", "i", "em", "u", "s", "strike", "del", "span", "font"):
            if self.fmt:
                self.fmt.pop()
        elif tag in ("ul", "ol"):
            if self.lists:
                self.lists.pop()
        elif tag == "table" and self.table is not None:
            rows = [r for r in self.table["rows"] if r]
            self.table = None
            if rows:
                ncol = max(len(r) for r in rows)
                t = self.doc.add_table(rows=len(rows), cols=ncol)
                t.style = "Table Grid"
                for i, r in enumerate(rows):
                    for j, c in enumerate(r):
                        cell = t.cell(i, j)
                        self.cell, self.para = cell, None
                        self.fmt = [{"bold": True}] if c["head"] else []
                        self._run(re.sub(r"\s+", " ", "".join(c["parts"])).strip())
                self.cell, self.para, self.fmt = None, None, []
        elif tag in self.BLOCK:
            if self.table is not None:
                return
            if self.fmt:
                self.fmt.pop()
            self.para = None
            self.align = None

    def handle_data(self, data):
        if self.table is not None:
            cur = self.table.get("cur")
            if cur:
                cur[-1]["parts"].append(data)
            return
        if not data.strip() and self.para is None:
            return
        self._run(re.sub(r"[ \t\r\n]+", " ", data))


def html_to_docx(html, title=""):
    from docx import Document
    from docx.shared import Cm, Pt
    doc = Document()
    sec = doc.sections[0]
    sec.page_height, sec.page_width = Cm(29.7), Cm(21.0)
    sec.left_margin = sec.right_margin = Cm(2.2)
    sec.top_margin = sec.bottom_margin = Cm(2.0)
    normal = doc.styles["Normal"]
    normal.font.name = FONT
    normal.font.size = Pt(12)
    doc.core_properties.title = str(title or "")[:200]
    _DocxBuilder(doc).feed(str(html or ""))
    out = io.BytesIO()
    doc.save(out)
    return out.getvalue()


def docx_to_html(data):
    from docx import Document
    doc = Document(io.BytesIO(data))
    esc = lambda s: s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    body = doc.element.body
    out = []
    from docx.table import Table
    from docx.text.paragraph import Paragraph
    for child in body.iterchildren():
        tag = child.tag.rsplit("}", 1)[-1]
        if tag == "p":
            p = Paragraph(child, doc)
            runs = []
            for r in p.runs:
                t = esc(r.text)
                if not t:
                    continue
                if r.bold:
                    t = "<b>" + t + "</b>"
                if r.italic:
                    t = "<i>" + t + "</i>"
                if r.underline:
                    t = "<u>" + t + "</u>"
                runs.append(t)
            text = "".join(runs) or "<br>"
            style = (p.style.name if p.style is not None else "") or ""
            align = {1: "center", 2: "right", 3: "justify"}.get(int(p.alignment) if p.alignment is not None else 0, "")
            st = ' style="text-align:' + align + '"' if align else ""
            m = re.match(r"Heading (\d)", style)
            if m and int(m.group(1)) <= 3:
                out.append(f"<h{m.group(1)}{st}>{text}</h{m.group(1)}>")
            elif "List" in style:
                out.append(f"<ul><li>{text}</li></ul>")
            else:
                out.append(f"<p{st}>{text}</p>")
        elif tag == "tbl":
            t = Table(child, doc)
            rows = []
            for row in t.rows:
                cells = []
                for c in row.cells:
                    cells.append("<td>" + esc(c.text).replace("\n", "<br>") + "</td>")
                rows.append("<tr>" + "".join(cells) + "</tr>")
            out.append('<table class="wt"><tbody>' + "".join(rows) + "</tbody></table>")
    html = "".join(out)
    return re.sub(r"</ul><ul>", "", html)


# ------------------------------------------------------------------ sheets <-> .xlsx
CELL_RE = re.compile(r"^([A-Z]{1,3})(\d{1,6})$")


def sheets_to_xlsx(sheets, title=""):
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    wb = Workbook()
    wb.remove(wb.active)
    for sh in sheets or [{"name": "Sheet1", "cells": {}}]:
        ws = wb.create_sheet(title=re.sub(r"[\[\]:*?/\\]", "", str(sh.get("name") or "Sheet"))[:31] or "Sheet")
        for ref, c in (sh.get("cells") or {}).items():
            if not CELL_RE.match(ref) or not isinstance(c, dict):
                continue
            v = c.get("f") or c.get("v")
            if v is None or v == "":
                continue
            if isinstance(v, str) and not str(v).startswith("="):
                try:
                    v = float(v) if re.fullmatch(r"-?\d+(\.\d+)?", v.strip()) else v
                    if isinstance(v, float) and v.is_integer() and "." not in str(c.get("v")):
                        v = int(v)
                except ValueError:
                    pass
            cell = ws[ref]
            cell.value = v
            cell.font = Font(name=FONT, bold=bool(c.get("b")), italic=bool(c.get("i")))
            if c.get("al"):
                cell.alignment = Alignment(horizontal=c["al"], vertical="top", wrap_text=True)
            if c.get("bg") and re.fullmatch(r"#?[0-9a-fA-F]{6}", str(c["bg"])):
                cell.fill = PatternFill("solid", fgColor=str(c["bg"]).lstrip("#").upper())
        for col, w in (sh.get("widths") or {}).items():
            if re.fullmatch(r"[A-Z]{1,3}", col):
                ws.column_dimensions[col].width = max(4, min(80, float(w) / 7))
        if sh.get("freeze"):
            ws.freeze_panes = "A2"
    out = io.BytesIO()
    wb.properties.title = str(title or "")[:200]
    wb.save(out)
    return out.getvalue()


def xlsx_to_sheets(data):
    from openpyxl import load_workbook
    from openpyxl.utils import get_column_letter
    wb_f = load_workbook(io.BytesIO(data), data_only=False)
    wb_v = load_workbook(io.BytesIO(data), data_only=True)
    sheets = []
    for ws in wb_f.worksheets[:20]:
        wv = wb_v[ws.title]
        merged = {}
        for m in ws.merged_cells.ranges:
            merged[(m.min_row, m.min_col)] = (m.max_row, m.max_col)
        cells = {}
        for row in ws.iter_rows(min_row=1, max_row=min(ws.max_row, 3000), max_col=min(ws.max_column, 60)):
            for c in row:
                if c.value is None:
                    continue
                ref = c.coordinate
                d = {}
                if isinstance(c.value, str) and c.value.startswith("="):
                    d["f"] = c.value
                    cv = wv[ref].value
                    d["v"] = "" if cv is None else (round(cv, 6) if isinstance(cv, float) else cv)
                else:
                    v = c.value
                    if hasattr(v, "isoformat"):
                        v = v.isoformat()[:10]
                    d["v"] = round(v, 6) if isinstance(v, float) else v
                if c.font is not None and c.font.b:
                    d["b"] = 1
                if c.alignment is not None and c.alignment.horizontal in ("left", "center", "right"):
                    d["al"] = c.alignment.horizontal
                cells[ref] = d
        widths = {}
        for i in range(1, min(ws.max_column, 60) + 1):
            col = get_column_letter(i)
            dim = ws.column_dimensions.get(col)
            if dim is not None and dim.width:
                widths[col] = round(dim.width * 7)
        sheets.append({"name": ws.title[:31], "cells": cells, "widths": widths,
                       "rows": min(max(ws.max_row + 10, 40), 3000), "cols": min(max(ws.max_column + 3, 12), 60)})
    return sheets


def csv_to_sheets(text):
    from openpyxl.utils import get_column_letter
    rows = list(csv.reader(io.StringIO(text)))
    cells = {}
    for i, r in enumerate(rows[:3000], 1):
        for j, v in enumerate(r[:60], 1):
            if v != "":
                cells[get_column_letter(j) + str(i)] = {"v": v}
    return [{"name": "Sheet1", "cells": cells, "rows": max(len(rows) + 10, 40), "cols": max(max((len(r) for r in rows), default=0) + 3, 12)}]


# ------------------------------------------------------------------ routes
@bp.post("/api/office/docx")
@login_required
def export_docx():
    body = request.get_json(silent=True) or {}
    html = str(body.get("html") or "")
    if len(html) > 5_000_000:
        return _err("too_large", "दस्तावेज़ बहुत बड़ा है।", 413)
    return _send(html_to_docx(html, body.get("title")), body.get("title"), ".docx",
                 "application/vnd.openxmlformats-officedocument.wordprocessingml.document")


@bp.post("/api/office/xlsx")
@login_required
def export_xlsx():
    body = request.get_json(silent=True) or {}
    sheets = body.get("sheets")
    if not isinstance(sheets, list) or not sheets:
        return _err("bad_json", "शीट नहीं मिली।")
    return _send(sheets_to_xlsx(sheets, body.get("title")), body.get("title"), ".xlsx",
                 "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")


@bp.post("/api/office/import")
@login_required
def import_file():
    f = request.files.get("file")
    if f is None or not f.filename:
        return _err("no_file", "फ़ाइल नहीं मिली।")
    data = f.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD:
        return _err("too_large", "फ़ाइल 25 MB से बड़ी है।", 413)
    name = f.filename.rsplit("/", 1)[-1].rsplit("\\", 1)[-1]
    ext = ("." + name.rsplit(".", 1)[-1].lower()) if "." in name else ""
    title = name[: -len(ext)] if ext else name
    try:
        if ext == ".docx":
            return jsonify(kind="wdoc", title=title, html=docx_to_html(data))
        if ext in (".xlsx", ".xlsm"):
            return jsonify(kind="wsheet", title=title, sheets=xlsx_to_sheets(data))
        if ext == ".csv":
            text = data.decode("utf-8-sig", "replace")
            return jsonify(kind="wsheet", title=title, sheets=csv_to_sheets(text))
    except Exception:  # damaged or password-protected file
        return _err("bad_file", "यह फ़ाइल खोली नहीं जा सकी। फ़ाइल सही है और पासवर्ड से बंद नहीं है, ये जाँचें।", 422)
    return _err("bad_type", "सिर्फ़ Word (.docx), Excel (.xlsx) या CSV फ़ाइल खोली जा सकती है। पुरानी .doc / .xls को पहले Word / Excel में .docx / .xlsx के रूप में सहेजें।")
