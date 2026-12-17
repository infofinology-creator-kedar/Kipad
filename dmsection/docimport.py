"""Import documents from a folder on the server computer.

The admin pastes a folder (or file) path; the server lists the documents in it, pulls out their text
(PDF, Word, Excel, CSV, text, KML) and guesses which register each belongs to and its letter number,
date, sender and subject. The browser shows that for review, and only then copies the chosen files
into the app's own uploads folder (`ingest`). The original files are never changed or moved.
"""
import hashlib
import mimetypes
import os
import re
import shutil
import time
import uuid
import zipfile
from datetime import date
from xml.etree import ElementTree

from flask import Blueprint, current_app, g, jsonify, request

from . import ai
from .auth import login_required
from .db import get_db

bp = Blueprint("docimport", __name__)

DOC_EXT = {".pdf", ".docx", ".doc", ".xlsx", ".xls", ".csv", ".txt", ".jpg", ".jpeg", ".png", ".webp", ".gif",
           ".kml", ".kmz", ".geojson"}
GEO_EXT = {".kml", ".kmz", ".geojson"}
IMAGE_TYPES = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif"}
NO_TEXT_EXT = {".doc", ".xls", *IMAGE_TYPES}
MAX_FILES = 400
MAX_FILE_BYTES = 25 * 1024 * 1024
MAX_AI_BYTES = 15 * 1024 * 1024
TEXT_LIMIT = 12000
SKIP_DIRS = {"$recycle.bin", "system volume information", "windows", "program files", "program files (x86)",
             "programdata", "appdata", "node_modules", "__pycache__", ".git", ".venv", "venv"}


def _err(code, message, status=400):
    return jsonify(error=code, message=message), status


def _admin():
    return bool(g.user["is_admin"])


def _clean_path(raw):
    p = str(raw or "").strip().strip('"').strip("'").strip()
    if not p:
        return ""
    if p.startswith("file:///"):
        p = p[8:] if re.match(r"^file:///[A-Za-z]:", p) else p[7:]
    return os.path.realpath(os.path.expanduser(p))


def _under(path, root):
    path, root = os.path.normcase(os.path.realpath(path)), os.path.normcase(os.path.realpath(root))
    return path == root or path.startswith(root.rstrip("\\/") + os.sep)


# ------------------------------------------------------------------ text extraction
def _xml_text(data, para_tag):
    try:
        tree = ElementTree.fromstring(data)
    except ElementTree.ParseError:
        return ""
    out = []
    for el in tree.iter():
        tag = el.tag.rsplit("}", 1)[-1]
        if tag == "t" and el.text:
            out.append(el.text)
        elif tag == "tab":
            out.append(" ")
        elif tag in ("br", "cr"):
            out.append("\n")
        elif tag == para_tag:
            out.append("\n")
    return "".join(out)


def _docx_text(path):
    with zipfile.ZipFile(path) as z:
        return _xml_text(z.read("word/document.xml"), "p")


def _xlsx_text(path):
    with zipfile.ZipFile(path) as z:
        names = z.namelist()
        shared = []
        if "xl/sharedStrings.xml" in names:
            root = ElementTree.fromstring(z.read("xl/sharedStrings.xml"))
            for si in root:
                shared.append("".join(t.text or "" for t in si.iter() if t.tag.endswith("}t")))
        rows = []
        for name in sorted(n for n in names if re.match(r"xl/worksheets/sheet\d+\.xml$", n))[:3]:
            root = ElementTree.fromstring(z.read(name))
            for row in root.iter():
                if not row.tag.endswith("}row"):
                    continue
                cells = []
                for c in row:
                    v = next((x.text for x in c if x.tag.endswith("}v")), None)
                    if v is None:
                        v = "".join(t.text or "" for t in c.iter() if t.tag.endswith("}t"))
                    elif c.get("t") == "s" and v.isdigit() and int(v) < len(shared):
                        v = shared[int(v)]
                    cells.append(v or "")
                rows.append(" | ".join(cells))
                if len(rows) > 400:
                    break
        return "\n".join(rows)


def _pdf_text(path):
    try:
        from pypdf import PdfReader
    except ImportError:
        return ""
    reader = PdfReader(path)
    out = []
    for page in reader.pages[:6]:
        try:
            out.append(page.extract_text() or "")
        except Exception:  # damaged page: keep what we have
            continue
        if sum(map(len, out)) > TEXT_LIMIT:
            break
    return "\n".join(out)


def _plain_text(path):
    with open(path, "rb") as f:
        raw = f.read(TEXT_LIMIT * 4)
    for enc in ("utf-8-sig", "utf-16", "cp1252"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", "ignore")


def _kml_names(path):
    data = b""
    if path.lower().endswith(".kmz"):
        with zipfile.ZipFile(path) as z:
            kml = next((n for n in z.namelist() if n.lower().endswith(".kml")), None)
            data = z.read(kml) if kml else b""
    else:
        with open(path, "rb") as f:
            data = f.read(2_000_000)
    names = re.findall(rb"<name>(.*?)</name>", data, re.S)[:20]
    return " ".join(n.decode("utf-8", "ignore").strip() for n in names)


def extract_text(path):
    ext = os.path.splitext(path)[1].lower()
    try:
        if ext == ".pdf":
            text = _pdf_text(path)
        elif ext == ".docx":
            text = _docx_text(path)
        elif ext == ".xlsx":
            text = _xlsx_text(path)
        elif ext in (".csv", ".txt", ".geojson"):
            text = _plain_text(path)
        elif ext in (".kml", ".kmz"):
            text = _kml_names(path)
        else:
            text = ""
    except Exception:  # unreadable or damaged file: the review screen says so
        return "", "read_error"
    text = re.sub(r"[ \t\u00a0]+", " ", text)
    text = re.sub(r"\n\s*\n+", "\n", text).strip()
    return text[:TEXT_LIMIT], ""


# ------------------------------------------------------------------ guessing
KRUTI_MARKS = ("dk;kZy;", "fnukad", "fo\"k;", "izfr", "Øekad", "foHkkx", "ou e.My", "laca/k")
KIND_WORDS = {
    "fcp": ["वन संरक्षण", "वन (संरक्षण", "forest conservation", "fc act", "stage-i", "stage i", "stage-ii", "fp/cg",
            "parivesh", "परिवेश", "व्यपवर्तन", "diversion", "क्षतिपूर्ति वृक्षारोपण", "compensatory afforestation",
            "npv", "वन भूमि", "forest land", "user agency", "उपयोगकर्ता अभिकरण", "वन संवर्धन"],
    "fra": ["वन अधिकार", "forest rights", "fra", "पट्टा", "वनाधिकार", "sdlc", "उपखण्ड स्तरीय", "ग्राम सभा", "dlc",
            "धारा 3(2)", "section 3(2)", "दावा", "सामुदायिक वन"],
    "rti": ["सूचना का अधिकार", "सूचना के अधिकार", "right to information", "rti", "जन सूचना अधिकारी", "प्रथम अपील",
            "अपीलीय अधिकारी"],
    "bill": ["देयक", "invoice", "tax invoice", "gstin", "भुगतान हेतु", "बिल क्र", "bill no"],
}
SEC_WORDS = {
    "estab": ["वेतन", "अवकाश", "पदोन्नति", "स्थानांतरण", "पेंशन", "सेवा पुस्तिका", "वेतनवृद्धि", "विभागीय जाँच",
              "विभागीय जांच", "transfer", "pension", "increment", "leave"],
    "campa": ["कैम्पा", "campa", "apo", "वार्षिक कार्ययोजना"],
    "rev": ["वन अपराध", "por", "जप्ती", "राजीनामा", "offence", "seizure"],
    "audit": ["ऑडिट", "अंकेक्षण", "audit", "कंडिका", "महालेखाकार"],
    "exp": ["बजट", "आवंटन", "budget", "allotment", "व्यय"],
    "tech": ["कार्य आयोजना", "working plan", "कूप", "मौका निरीक्षण", "सीमांकन"],
}
KIND_SEC = {"fcp": "tech", "fra": "tech", "rti": "rti", "bill": "exp"}
MONTHS = {m: i + 1 for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"])}
DEV_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")


def _iso(d, m, y):
    try:
        y = int(y)
        y = y + 2000 if y < 100 else y
        return date(y, int(m), int(d)).isoformat()
    except (ValueError, TypeError):
        return ""


def find_date(text):
    m = re.search(r"दिनांक\s*[:\-–.]*\s*(\d{1,2})\s*[./\-]\s*(\d{1,2})\s*[./\-]\s*(\d{2,4})", text) or \
        re.search(r"(?:dated?|dt\.?)\s*[:\-–.]*\s*(\d{1,2})\s*[./\-]\s*(\d{1,2})\s*[./\-]\s*(\d{2,4})", text, re.I) or \
        re.search(r"\b(\d{1,2})[./\-](\d{1,2})[./\-](20\d{2})\b", text)
    if m:
        return _iso(*m.groups())
    m = re.search(r"\b(\d{1,2})(?:st|nd|rd|th)?[\s\-]+([A-Za-z]{3})[a-z]*[\s,\-]+(20\d{2})\b", text)
    if m and m.group(2).lower()[:3] in MONTHS:
        return _iso(m.group(1), MONTHS[m.group(2).lower()[:3]], m.group(3))
    return ""


def find_letter_no(text):
    for pat in (r"(?:पत्र\s*)?क्रमांक\s*[:\-–.]*\s*([^\s,;]*[/\-][^\s,;]+(?:\s*/\s*[^\s,;]+)*)",
                r"क्र\.\s*[:\-–]*\s*([^\s,;]*/[^\s,;]+)",
                r"(?:letter\s+no|no|f\.?\s*no|file\s+no)\.?\s*[:\-–]*\s*([A-Za-z0-9][^\s,;]*/[^\s,;]+)"):
        m = re.search(pat, text, re.I)
        if m:
            return re.sub(r"\s+", "", m.group(1)).strip(".:-/")[:80]
    return ""


def find_subject(text):
    m = re.search(r"(?:विषय|subject|sub)\s*[:\-–—]+\s*(.+)", text, re.I)
    if not m:
        return ""
    subj = m.group(1).strip()
    rest = text[m.end():].lstrip("\n").split("\n", 1)[0].strip()
    # A subject often wraps onto a second line; stop at the reference / salutation line.
    if (rest and len(subj) < 140 and not re.match(r"(संदर्भ|सन्दर्भ|ref|reference|महोदय|sir|madam|प्रति|---)", rest, re.I)
            and not re.match(r"^[^\s:]{1,20}(\s[^\s:]{1,12})?\s*[:：]", rest)):  # next line is another "label: value"
        subj += " " + rest
    return subj[:250].strip(" .:-")


def find_sender(text):
    for line in text.split("\n")[:15]:
        s = line.strip()
        m = re.match(r"^(?:कार्यालय|office of the|office of)\s*[,:\-]*\s*(.+)$", s, re.I)
        if m and len(m.group(1)) > 3:
            return m.group(1).strip(" ,:-")[:160]
    m = re.search(r"(?:^|\n)\s*(?:from|प्रेषक)\s*[:\-–]+\s*(.+)", text, re.I)
    return m.group(1).strip()[:160] if m else ""


def _score(text, words):
    t = text.lower()
    return sum(1 for w in words if re.search(r"(?<![a-z])" + re.escape(w) + r"(?![a-z])", t) if w.isascii()) + \
        sum(1 for w in words if not w.isascii() and w in t)


def guess(name, text):
    ext = os.path.splitext(name)[1].lower()
    hay = (name + "\n" + text).translate(DEV_DIGITS)
    out = {"kind": "inward", "sec": "", "from": "", "lno": "", "ldate": "", "subj": "", "propNo": "", "applicant": "",
           "payee": "", "conf": "low"}
    if ext in GEO_EXT:
        out.update(kind="layer", sec="tech", subj=os.path.splitext(name)[0], conf="high")
        return out
    kinds = {k: _score(hay, w) for k, w in KIND_WORDS.items()}
    best = max(kinds, key=kinds.get)
    if kinds[best] >= 2 or (kinds[best] == 1 and best in ("rti", "bill")):
        out["kind"] = best
    secs = {k: _score(hay, w) for k, w in SEC_WORDS.items()}
    sec = KIND_SEC.get(out["kind"]) or (max(secs, key=secs.get) if max(secs.values()) else "")
    m = re.search(r"\b(?:FP|SW)/[A-Z]{2}/[A-Z]{2,6}/[0-9A-Z]+/\d{4}\b", hay)
    out.update(sec=sec, ldate=find_date(hay), lno=find_letter_no(hay), subj=find_subject(text),
               **{"from": find_sender(text)}, propNo=m.group(0) if m else "")
    m = re.search(r"(?:आवेदक(?:\s*का\s*नाम)?|applicant(?:'s)?\s*name|applicant)\s*[:\-–]+\s*(.+)", text, re.I)
    if m:
        out["applicant"] = m.group(1).strip()[:120]
    if out["kind"] == "bill":
        first = next((l.strip() for l in text.split("\n") if l.strip() and not re.search(r"invoice|gstin|बिल|देयक", l, re.I)), "")
        out["payee"] = out["from"] or first[:120]
    if not out["subj"]:
        out["subj"] = re.sub(r"[_\-]+", " ", os.path.splitext(name)[0]).strip()
    found = sum(bool(out[k]) for k in ("ldate", "lno", "from")) + (out["subj"] != "")
    out["conf"] = "high" if found >= 3 and text else "mid" if text else "low"
    return out


CAT_WORDS = {
    "mining": ["mining", "coal", "mine", "open cast", "opencast", "ocp", "bauxite", "limestone", "iron ore", "खनन", "खदान", "कोयला"],
    "road": ["road", "highway", "nh-", "bypass", "pmgsy", "सड़क", "मार्ग"],
    "rail": ["railway", "rail line", "railway line", "रेल"],
    "irrigation": ["irrigation", "dam", "canal", "reservoir", "barrage", "anicut", "सिंचाई", "बाँध", "बांध", "नहर", "जलाशय"],
    "power": ["transmission", "kv line", "power line", "substation", "पारेषण", "विद्युत"],
    "pipeline": ["pipeline", "gas pipe", "पाइपलाइन"],
    "water": ["drinking water", "water supply", "पेयजल"],
    "ofc": ["optical fibre", "optical fiber", "ofc"],
    "industry": ["industry", "industrial", "steel plant", "cement plant", "thermal power", "उद्योग"],
    "defence": ["defence", "defense", "रक्षा"],
}


def _first(patterns, text, flags=re.I):
    for pat in patterns:
        m = re.search(pat, text, flags)
        if m:
            v = re.sub(r"\s+", " ", m.group(1)).strip(" .,:;-|")
            if v:
                return v
    return ""


def _most_common(pattern, text):
    found = re.findall(pattern, text)
    return max(set(found), key=found.count) if found else ""


def case_fields(folder, files):
    """Pull the main FCA case details out of every document in one case folder."""
    names = folder + "\n" + "\n".join(f.get("rel", "") for f in files)
    texts = "\n".join(f.get("text", "") for f in files if not f.get("kruti"))
    hay = (names.replace("-", "/") + "\n" + texts).translate(DEV_DIGITS)
    out = {"propNo": _most_common(r"\bFP/[A-Z]{2}/[A-Z]{2,10}/\d{3,9}/\d{4}\b", hay),
           "swNo": _most_common(r"\bSW/\d{3,9}/\d{4}\b", hay),
           "moefNo": _most_common(r"\b\d{1,2}-\d{1,5}/\d{4}-FC\b", texts)}
    out["agency"] = _first([r"name of (?:the )?user agency\s*[:\-–|]?\s*([^\n|]{3,120})",
                            r"user agency(?: name)?\s*[:\-–|]\s*([^\n|]{3,120})",
                            r"उपयोगकर्ता अभिकरण(?: का नाम)?\s*[:\-–|]\s*([^\n|]{3,120})"], texts)
    out["areaForest"] = _first([r"(?:forest land|area of forest|वन भूमि|वनभूमि)[^\n]{0,90}?(?:\(in ha\.?\)|\(ha\.?\)|\(हे\.?\)|\(हेक्टेयर में\)|in hectares?)\s*[:\-–|]?\s*(\d{1,5}(?:\.\d{1,4})?)",
                                r"(?:forest land|area of forest|वन भूमि|वनभूमि)[^\n]{0,90}?(\d{1,5}(?:\.\d{1,4})?)\s*(?:ha\b|hectares?|हे\.?|हेक्टेयर)"],
                               texts.translate(DEV_DIGITS))
    out["villages"] = _first([r"(?:name of (?:the )?village(?:\(s\)|s)?|villages?(?:\(s\))?)\s*[:\-–|]\s*([^\n|]{2,150})",
                              r"(?:ग्राम(?:ों)?(?: का नाम)?)\s*[:\-–|]\s*([^\n|]{2,150})"], texts)
    out["range"] = _first([r"(?:forest range|range)\s*[:\-–|]\s*([^\n|]{2,60})", r"परिक्षेत्र\s*[:\-–|]\s*([^\n|]{2,60})"], texts)
    low = (folder + " " + texts[:200000]).lower()
    scores = {k: sum(low.count(w) for w in ws) for k, ws in CAT_WORDS.items()}
    best = max(scores, key=scores.get)
    out["cat"] = best if scores[best] else "other"
    nlow = names.lower()
    if re.search(r"stage[\s_-]*(?:ii|2)\b|final approval|अंतिम स्वीकृति", nlow) or re.search(r"(?:stage[\s-]*ii|final)\s+approval\s+(?:is|has been)\s+(?:hereby\s+)?(?:accorded|granted)", low):
        out["stage"], out["stageWhy"] = "s2", "Stage-II / अंतिम स्वीकृति का दस्तावेज़ मिला"
    elif re.search(r"stage[\s_-]*(?:i|1)\b|in[\s_-]*principle|सैद्धांतिक", nlow) or re.search(r"(?:stage[\s-]*i|in[\s-]*principle)\s+approval\s+(?:is|has been)\s+(?:hereby\s+)?(?:accorded|granted)", low):
        out["stage"], out["stageWhy"] = "s1", "Stage-I / सैद्धांतिक स्वीकृति का दस्तावेज़ मिला"
    elif re.search(r"part[\s_-]*(?:ii|2)\b|site inspection|स्थल निरीक्षण", nlow):
        out["stage"], out["stageWhy"] = "dfo", "Part-II / स्थल निरीक्षण का दस्तावेज़ मिला"
    else:
        out["stage"], out["stageWhy"] = "draft", ""
    name = re.sub(r"FP[/_\-][A-Z]{2}[/_\-][A-Z]{2,10}[/_\-]\d{3,9}[/_\-]\d{4}", "", folder, flags=re.I)
    name = re.sub(r"\bSW[/_\-]\d{3,9}[/_\-]\d{4}\b", "", name, flags=re.I)
    out["name"] = re.sub(r"^[\s_\-.,()0-9]+|[\s_\-.,(]+$", "", re.sub(r"[_]+", " ", name)).strip() or out["agency"] or folder
    # The PARIVESH reader knows the proposal form's labels: its values win where it found them.
    from . import parivesh
    pv = parivesh.extract(files)
    F = pv["fields"]
    for key in ("propNo", "swNo", "moefNo", "agency", "areaForest", "villages", "range"):
        if key in F:
            out[key] = F[key]["v"]
    if "propName" in F:
        out["name"] = F["propName"]["v"]
    if "category" in F:
        c = F["category"]["v"].lower()
        hit = max(CAT_WORDS, key=lambda k: sum(w in c for w in CAT_WORDS[k]))
        if any(w in c for w in CAT_WORDS[hit]):
            out["cat"] = hit
    st, why = parivesh.stage_from(files, pv["dcats"], F)
    if st != "draft" or out["stage"] == "draft":
        out["stage"], out["stageWhy"] = st, why
    out["pv"] = pv
    return out


def _sha1(path):
    h = hashlib.sha1()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def describe(path, root):
    st = os.stat(path)
    name = os.path.basename(path)
    info = {"path": path, "rel": os.path.relpath(path, root) if os.path.isdir(root) else name, "name": name,
            "ext": os.path.splitext(name)[1].lower(), "size": st.st_size,
            "mtime": date.fromtimestamp(st.st_mtime).isoformat()}
    if st.st_size > MAX_FILE_BYTES:
        info.update(problem="too_large", text="", guess=guess(name, ""), hash="")
        return info
    text, problem = extract_text(path)
    info["hash"] = _sha1(path)
    info["kruti"] = bool(text) and sum(text.count(k) for k in KRUTI_MARKS) >= 2
    info["scanned"] = info["ext"] == ".pdf" and len(text.strip()) < 15 and not problem
    info["noText"] = not text and info["ext"] in NO_TEXT_EXT
    info["problem"] = problem
    info["text"] = text
    info["guess"] = guess(name, "" if info["kruti"] else text)
    return info


def _walk(root, recursive):
    if os.path.isfile(root):
        yield root
        return
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if not d.startswith(".") and d.lower() not in SKIP_DIRS) if recursive else []
        for fn in sorted(filenames):
            if fn.startswith(("~$", ".")):
                continue
            if os.path.splitext(fn)[1].lower() in DOC_EXT:
                yield os.path.join(dirpath, fn)


# ------------------------------------------------------------------ routes
def _checked_file(body):
    root, path = _clean_path(body.get("root")), _clean_path(body.get("path"))
    if not root or not path or not _under(path, root) or not os.path.isfile(path):
        return None, _err("bad_path", "फ़ाइल नहीं मिली, फ़ोल्डर दोबारा स्कैन करें।", 404)
    if os.path.splitext(path)[1].lower() not in DOC_EXT:
        return None, _err("bad_type", "यह फ़ाइल प्रकार आयात नहीं होता।")
    if os.path.getsize(path) > MAX_FILE_BYTES:
        return None, _err("too_large", "फ़ाइल 25 MB से बड़ी है।", 413)
    return path, None


@bp.post("/api/docs/scan")
@login_required
def scan():
    if not _admin():
        return _err("forbidden", "फ़ोल्डर से आयात सिर्फ़ व्यवस्थापक (admin) कर सकते हैं।", 403)
    body = request.get_json(silent=True) or {}
    root = _clean_path(body.get("path"))
    if not root:
        return _err("empty", "फ़ोल्डर या फ़ाइल का पता लिखें।")
    if not os.path.exists(root):
        return _err("not_found", "यह फ़ोल्डर / फ़ाइल सर्वर कंप्यूटर पर नहीं मिला: " + root
                    + "। पता उसी कंप्यूटर का होना चाहिए जिस पर ऐप चल रहा है।", 404)
    if os.path.isfile(root) and os.path.splitext(root)[1].lower() not in DOC_EXT:
        return _err("bad_type", "यह फ़ाइल प्रकार आयात नहीं होता। PDF, Word, Excel, CSV, फ़ोटो या KML दें।")
    started, files, more = time.time(), [], False
    try:
        for p in _walk(root, bool(body.get("recursive"))):
            if len(files) >= MAX_FILES or time.time() - started > 90:
                more = True
                break
            try:
                files.append(describe(p, root))
            except Exception:  # one odd file must not stop the whole folder
                current_app.logger.exception("folder import: could not read %s", p)
                files.append({"path": p, "rel": os.path.relpath(p, root), "name": os.path.basename(p), "ext": "",
                              "size": 0, "mtime": "", "problem": "read_error", "text": "", "hash": "",
                              "guess": guess(os.path.basename(p), "")})
    except PermissionError:
        return _err("denied", "इस फ़ोल्डर को पढ़ने की अनुमति नहीं है।", 403)
    out = dict(root=root, isFile=os.path.isfile(root), files=files, more=more, ai=ai.enabled(),
               seconds=round(time.time() - started, 1))
    if body.get("case"):
        out["case"] = case_fields(os.path.basename(root.rstrip("\\/")), files)
    return jsonify(out)


@bp.post("/api/docs/cases")
@login_required
def list_cases():
    """List the sub-folders of a folder: each one is taken as one FCA case."""
    if not _admin():
        return _err("forbidden", "फ़ोल्डर से आयात सिर्फ़ व्यवस्थापक (admin) कर सकते हैं।", 403)
    root = _clean_path((request.get_json(silent=True) or {}).get("path"))
    if not root:
        return _err("empty", "फ़ोल्डर का पता लिखें।")
    if not os.path.isdir(root):
        return _err("not_found", "यह फ़ोल्डर सर्वर कंप्यूटर पर नहीं मिला: " + root
                    + "। पता उसी कंप्यूटर का होना चाहिए जिस पर ऐप चल रहा है।", 404)
    cases, loose = [], 0
    try:
        entries = sorted(os.scandir(root), key=lambda e: e.name.lower())
    except PermissionError:
        return _err("denied", "इस फ़ोल्डर को पढ़ने की अनुमति नहीं है।", 403)
    for e in entries:
        try:
            if e.is_dir() and not e.name.startswith(".") and e.name.lower() not in SKIP_DIRS:
                n = size = 0
                for p in _walk(e.path, True):
                    n += 1
                    try:
                        size += os.path.getsize(p)
                    except OSError:
                        pass
                cases.append({"name": e.name, "path": e.path, "files": n, "size": size})
            elif e.is_file() and os.path.splitext(e.name)[1].lower() in DOC_EXT and not e.name.startswith(("~$", ".")):
                loose += 1
        except OSError:
            continue
    return jsonify(root=root, cases=cases, loose=loose)


@bp.post("/api/docs/ai")
@login_required
def ai_read():
    if not _admin():
        return _err("forbidden", "सिर्फ़ व्यवस्थापक।", 403)
    path, error = _checked_file(request.get_json(silent=True) or {})
    if error:
        return error
    ext = os.path.splitext(path)[1].lower()
    text, _ = extract_text(path)
    file_bytes = media = None
    size = os.path.getsize(path)
    if size <= MAX_AI_BYTES and (ext == ".pdf" or ext in IMAGE_TYPES):
        with open(path, "rb") as f:
            file_bytes = f.read()
        media = "application/pdf" if ext == ".pdf" else IMAGE_TYPES[ext]
    if file_bytes is None and not text:
        return _err("no_text", "इस फ़ाइल से AI को पढ़ने लायक कुछ नहीं मिला।", 422)
    try:
        return jsonify(data=ai.classify_document(os.path.basename(path), text, file_bytes, media))
    except ai.AIError as e:
        return _err(e.code, e.message, e.status)


@bp.post("/api/docs/ingest")
@login_required
def ingest():
    """Copy one reviewed file into the app's uploads and return it like /api/upload does."""
    if not _admin():
        return _err("forbidden", "सिर्फ़ व्यवस्थापक।", 403)
    path, error = _checked_file(request.get_json(silent=True) or {})
    if error:
        return error
    name = os.path.basename(path)[:200]
    ext = os.path.splitext(name)[1].lower()
    file_id = uuid.uuid4().hex
    stored = file_id + ext
    shutil.copyfile(path, os.path.join(current_app.config["UPLOAD_FOLDER"], stored))
    size = os.path.getsize(path)
    mimetype = mimetypes.guess_type(name)[0] or "application/octet-stream"
    db = get_db()
    db.execute(
        "INSERT INTO uploads (id, filename, stored_name, mimetype, size, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (file_id, name, stored, mimetype, size, g.user["id"], time.time()),
    )
    db.commit()
    return jsonify(id=file_id, url=f"/files/{file_id}", name=name, size=size)
