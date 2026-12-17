"""Read a PARIVESH (FCA) proposal's documents and pull out its details, like the proposal page on the portal.

`extract(files)` takes [{rel, ext, text}] and returns:
  fields  {key: {"v": value, "src": file, "alt": [other values seen]}}  — the PARIVESH fields below
  kv      [[label, value, file], ...]                                    — every "label : value" line found
  dcats   {file: category}                                               — what kind of document each file is
Values are only ever copied from the documents; nothing is guessed except the category of each file.
"""
import os
import re

from flask import Blueprint, current_app, jsonify, request

from . import ai
from .auth import login_required
from .db import get_db

bp = Blueprint("parivesh", __name__)

# key, kind, labels (lower-case; the first ones are the most specific)
FIELDS = [
    ("propNo", "propno", ["proposal no", "proposal number", "proposal id", "प्रस्ताव क्रमांक", "प्रस्ताव क्र"]),
    ("nsws", "yesno", ["applied through nsws", "applied through nsw", "nsws"]),
    ("cafNo", "cafno", ["caf no", "caf number", "caf id"]),
    ("swNo", "swno", ["single window no.", "single window number", "single window no", "single window application", "sw no", "sw number"]),
    ("moefNo", "text", ["moefcc file no", "file no. of moef", "f. no.", "file no"]),
    ("propName", "text", ["project name", "name of the proposal", "proposal name", "name of proposal", "name of the project",
                          "title of the proposal", "परियोजना का नाम", "प्रस्ताव का नाम"]),
    ("category", "text", ["category of the proposal", "category of proposal", "proposal category", "project category",
                          "category of project", "sector", "श्रेणी"]),
    ("shape", "text", ["shape of the project", "shape of project", "project shape", "linear/non-linear"]),
    ("areaApplied", "area", ["area (in ha", "area(in ha", "total area applied", "area applied for", "area applied", "area proposed for diversion",
                             "total area proposed", "प्रस्तावित क्षेत्र"]),
    ("areaForest", "area", ["forest land proposed for diversion", "area of forest land proposed", "area of forest land",
                            "forest land required", "total forest land", "forest land (ha", "forest area", "forest land",
                            "वन भूमि का क्षेत्रफल", "वन भूमि"]),
    ("areaNonForest", "area", ["non-forest land", "non forest land", "non-forest area", "non forest area", "गैर वन भूमि",
                               "गैर-वन भूमि"]),
    ("areaTotal", "area", ["total project area", "total area of the project", "total land", "total area"]),
    ("legalStatus", "text", ["legal status of forest land", "legal status of the forest", "legal status", "वैधानिक स्थिति"]),
    ("trees", "int", ["number of trees to be felled", "no. of trees to be felled", "trees to be felled", "number of trees",
                      "no. of trees", "वृक्षों की संख्या"]),
    ("agency", "text", ["proponent name", "name of proponent", "name of the proponent", "project proponent", "name of the user agency", "name of user agency", "user agency name", "name of the organization",
                        "organization name", "user agency", "उपयोगकर्ता अभिकरण", "उपयोगकर्ता एजेंसी"]),
    ("agencyType", "text", ["category of user agency", "type of user agency", "legal status of user agency",
                            "user agency category", "type of organization"]),
    ("agencyAddress", "text", ["address of the user agency", "address of user agency", "registered address",
                               "correspondence address"]),
    ("applicant", "text", ["name of the applicant", "applicant name", "name of applicant", "authorized signatory",
                           "nodal officer", "name of nodal officer", "आवेदक का नाम"]),
    ("designation", "text", ["designation"]),
    ("mobile", "phone", ["mobile no", "mobile number", "contact no", "phone no", "mobile"]),
    ("email", "email", ["email id", "e-mail", "email"]),
    ("state", "text", ["name of state", "state name", "state"]),
    ("district", "text", ["name of district", "district name", "district(s)", "districts", "district", "जिला"]),
    ("division", "text", ["division(s)", "name of forest division", "forest division", "division name", "division", "वनमण्डल", "वनमंडल"]),
    ("range", "text", ["forest range", "range name", "range", "परिक्षेत्र"]),
    ("tehsil", "text", ["tehsil", "taluka", "block", "तहसील"]),
    ("villages", "text", ["name of village(s)", "name of villages", "name of village", "village(s)", "villages", "village",
                          "ग्राम"]),
    ("compartments", "text", ["compartment no", "compartment number", "compartment(s)", "compartments", "compartment",
                              "कक्ष क्रमांक", "कक्ष क्र"]),
    ("protectedArea", "text", ["protected area", "eco-sensitive zone", "eco sensitive zone", "wildlife sanctuary",
                               "national park", "tiger reserve"]),
    ("caArea", "area", ["area of compensatory afforestation", "compensatory afforestation area", "area for compensatory",
                        "ca land area", "area of ca land", "ca area", "क्षतिपूर्ति वनीकरण हेतु"]),
    ("caType", "text", ["type of compensatory afforestation", "type of ca", "compensatory afforestation on",
                        "ca land type", "ca on"]),
    ("npv", "money", ["net present value", "npv amount", "npv"]),
    ("projectCost", "money", ["total cost of the project", "cost of the project", "project cost", "total project cost",
                              "परियोजना की लागत"]),
    ("employment", "int", ["number of persons to be employed", "employment generation", "direct employment",
                           "employment"]),
    ("submitDate", "date", ["proposal submission date", "date of submission", "submission date", "submitted on", "date of application",
                            "application date", "proposal submitted on", "प्रस्तुति दिनांक"]),
    ("recvState", "date", ["application received at state"]),
    ("recvIRO", "date", ["application received at iro"]),
    ("recvMoef", "date", ["application received at moef&cc", "application received at moefcc", "application received at moef"]),
    ("scenario", "text", ["scenario"]),
    ("addlDemand", "status", ["additional demand/payment", "additional demand / payment", "additional demand"]),
    ("demandPayment", "status", ["demand/payment", "demand / payment", "demand and payment"]),
    ("inPrinciple", "approval", ["in-principle approval", "in principle approval", "stage-i approval", "stage i approval"]),
    ("finalApproval", "approval", ["final approval", "stage-ii approval", "stage ii approval"]),
    ("status", "text", ["proposal status", "current status", "status of the proposal", "status"]),
    ("s1Date", "date", ["stage-i approval date", "date of stage-i", "in-principle approval date", "stage i approval date"]),
    ("s2Date", "date", ["stage-ii approval date", "date of stage-ii", "final approval date", "stage ii approval date"]),
]
FIELD_KIND = {k: kind for k, kind, _ in FIELDS}
ALL_LABELS = sorted({lab for _, _, labs in FIELDS for lab in labs}, key=len, reverse=True)
# Only long, specific labels may end a value early ("Chhattisgarh State Power…" must not be cut at "state").
CUT_LABELS = [lab for lab in ALL_LABELS if len(lab) >= 12] + ["designation", "mobile no", "mobile number", "email id",
                                                              "e-mail", "tehsil", "district"]

# What kind of document a file is, from its name (first) and opening text.
DOC_CATS = [
    ("kml", "KML / नक्शा फ़ाइल", []),
    ("caf", "प्रस्ताव (CAF / Form-A / Part-I)", ["caf", "form-a", "form a", "forma", "form_a", "part-i ", "part i ", "part-1",
                                               "part 1", "proposal", "application", "common application"]),
    ("dgps", "DGPS / सर्वे नक्शा", ["dgps", "toposheet", "topo sheet", "survey of india", "geo-referenced", "georeferenced",
                                   "map", "नक्शा"]),
    ("ca", "क्षतिपूर्ति वनीकरण (CA)", ["compensatory", "ca land", "ca scheme", "ca plan", "c.a.", "_ca", " ca ", "क्षतिपूर्ति"]),
    ("fra", "FRA प्रमाण-पत्र / ग्राम सभा", ["fra", "forest rights", "forest right", "gram sabha", "ग्राम सभा", "वन अधिकार"]),
    ("tree", "वृक्ष गणना", ["tree", "enumeration", "वृक्ष"]),
    ("cba", "लागत-लाभ विश्लेषण", ["cost benefit", "cost-benefit", "cba", "cost_benefit"]),
    ("justif", "औचित्य / विकल्प", ["justification", "alternative", "minimum requirement", "need of forest", "औचित्य"]),
    ("undert", "शपथ पत्र / Undertaking", ["undertaking", "affidavit", "शपथ"]),
    ("noc", "अनापत्ति / NOC", ["noc", "no objection", "अनापत्ति"]),
    ("site", "स्थल निरीक्षण / Part-II, III", ["site inspection", "inspection report", "part-ii", "part ii", "part-2", "part 2",
                                              "part-iii", "part iii", "स्थल निरीक्षण"]),
    ("approval", "स्वीकृति पत्र (Stage-I / II)", ["stage-i", "stage i", "stage-ii", "stage ii", "stage 1", "stage 2",
                                                 "in-principle", "in principle", "final approval", "approval", "स्वीकृति"]),
    ("eds", "EDS / कमियाँ / स्पष्टीकरण", ["eds", "essential details", "shortcoming", "clarification", "deficiency", "कमी"]),
    ("wildlife", "वन्यप्राणी संरक्षण योजना", ["wildlife", "conservation plan", "वन्यप्राणी"]),
    ("rr", "पुनर्वास (R&R)", ["r&r", "rehabilitation", "resettlement", "पुनर्वास"]),
    ("photo", "फ़ोटो", []),
    ("other", "अन्य दस्तावेज़", []),
]
DOC_CAT_LABEL = {k: lab for k, lab, _ in DOC_CATS}
# The documents a complete FC proposal normally has (shown as a checklist).
CHECKLIST = ["caf", "kml", "dgps", "ca", "fra", "tree", "cba", "justif", "undert", "site"]

PROP_RE = re.compile(r"\bFP/[A-Z]{2}/[A-Z]{2,10}/\d{3,9}/\d{4}\b")
SW_RE = re.compile(r"\bSW/\d{3,9}/\d{4}\b")
CAFNO_RE = re.compile(r"\bCAF/\d{3,9}/\d{4}\b")
STATUS_RE = re.compile(r"\b(granted|completed|pending|rejected|returned|closed|withdrawn|in progress|under process|approved|not applicable|n/a|na)\b", re.I)
NUM_RE = re.compile(r"\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|\d+(?:\.\d+)?")
DEV_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")
SEP = " \t:：-–—|.)(=>"


def doc_category(rel, ext, text=""):
    if ext in (".kml", ".kmz", ".geojson"):
        return "kml"
    if ext in (".jpg", ".jpeg", ".png", ".webp", ".gif"):
        return "photo"
    name = " " + re.sub(r"[_\-]+", " ", os.path.splitext(rel)[0].lower()) + " "
    raw = " " + os.path.splitext(rel)[0].lower() + " "
    for key, _, words in DOC_CATS:
        if any(w in name or w in raw for w in words):
            return key
    head = text[:600].lower()
    for key in ("caf", "site", "approval", "fra", "ca", "tree", "cba", "undert", "noc", "eds"):
        words = dict((k, w) for k, _, w in DOC_CATS)[key]
        if any(w in head for w in words if len(w) > 4):
            return key
    return "other"


def _clean(value):
    v = value.strip(SEP + "\"'").strip()
    # A table row often carries the next label on the same line: cut the value there.
    low = v.lower()
    cut = len(v)
    for lab in CUT_LABELS:
        i = low.find(lab, 2)
        if 2 < i < cut and (i == 0 or not low[i - 1].isalnum()):
            cut = i
    v = v[:cut].strip(SEP + "\"'").strip()
    return re.sub(r"\s+", " ", v)[:200]


def _typed(kind, v):
    v = v.translate(DEV_DIGITS)
    if kind == "propno":
        m = PROP_RE.search(v.replace("-", "/").upper())
        return m.group(0) if m else ""
    if kind == "cafno":
        m = CAFNO_RE.search(v.replace("-", "/").upper())
        return m.group(0) if m else ""
    if kind == "yesno":
        m = re.match(r"\s*(yes|no|हाँ|नहीं)\b", v, re.I)
        return m.group(1).capitalize() if m else ""
    if kind in ("status", "approval"):
        m = STATUS_RE.search(v)
        st = ""
        if m:
            st = m.group(1).upper() if m.group(1).lower() in ("n/a", "na") else m.group(1).title()
            st = "N/A" if st == "NA" else st
        if kind == "status":
            return st
        from .docimport import find_date
        d = find_date(v)
        return (st or "") + ("|" + d if d else "") if (st or d) else ""
    if kind == "swno":
        m = SW_RE.search(v.replace("-", "/").upper())
        return m.group(0) if m else ""
    if kind in ("area", "int", "money"):
        m = NUM_RE.search(v)
        if not m:
            return ""
        n = m.group(0).replace(",", "")
        if kind == "int":
            n = n.split(".")[0]
        return n
    if kind == "date":
        from .docimport import find_date
        if re.match(r"\s*n\s*/?\s*a\b", v, re.I):
            return "N/A"
        return find_date(v)
    if kind == "phone":
        m = re.search(r"(?:\+?91[\s-]?)?[6-9]\d{9}\b", v.replace(" ", ""))
        return m.group(0) if m else ""
    if kind == "email":
        m = re.search(r"[\w.+-]+@[\w-]+\.[\w.-]+", v)
        return m.group(0) if m else ""
    if not re.search(r"[A-Za-z\u0900-\u097F0-9]", v) or v.lower() in ("na", "n/a", "nil", "-", "select", "yes", "no", "details", "detail",
                                                                      "information", "info", "particulars"):
        return ""
    return v


def _is_label_line(line, own=()):
    low = line.strip().lower()
    for lab in ALL_LABELS:
        if low.startswith(lab):
            if lab not in own:  # another field's label starts this line
                return True
            rest = re.sub(r"^\s*\([^)]{0,20}\)", "", low[len(lab):]).strip()
            if not rest or rest[0] in ":：|-–":  # "Label", "Label:", "Label : value" — not "Scenario 4"
                return True
    return bool(re.match(r"^[^:]{2,45}:\s*$", line.strip()))


def _find_in_lines(lines, labels, kind):
    for lab in labels:  # the most specific label first, across the whole document
        for i, line in enumerate(lines):
            low = line.lower()
            j = low.find(lab)
            if j >= 0 and low[max(0, j - 4):j] in ("non-", "non "):
                continue
            if j < 0 or (j > 0 and low[j - 1].isalnum()) or (j + len(lab) < len(low) and low[j + len(lab)].isalpha()
                                                              and not lab.endswith(" ")):
                continue
            if len(lab) < 10 and j > 3:  # short labels ("state", "range") only count at the start of a line
                continue
            if j > 0 and re.search(r"\b(?:of|of the)\s*$", low[:j]):  # "Category of User Agency" is not "User Agency"
                continue
            rest = line[j + len(lab):]
            # "(in ha.)", "(ha)", "(Rs. in lakh)" right after the label
            rest = re.sub(r"^\s*\((?:in\s+)?[^)]{0,20}\)", "", rest)
            if kind == "approval":  # "Granted" and the date may sit on the next lines
                more = []
                for nxt in lines[i + 1:i + 3]:
                    if _is_label_line(nxt, labels):
                        break
                    more.append(nxt)
                rest = rest + " " + " ".join(more)
            value = _typed(kind, _clean(rest))
            if not value and kind != "approval":
                for nxt in lines[i + 1:i + 3]:
                    if nxt.strip():
                        if not _is_label_line(nxt, labels):  # the value line, not the next "Label:"
                            value = _typed(kind, _clean(nxt))
                        break
            if value:
                return value
    return ""


KV_RE = re.compile(r"^\s*(?:\d{1,2}[.)]\s*)?([A-Za-z\u0900-\u097F][^:|\n]{2,70}?)\s*[:|：]\s*(\S.{0,200}?)\s*$")


def _same(v):
    return re.sub(r"[\s.,]+", " ", str(v)).strip().lower().removesuffix(" division")


def extract(files):
    """files: [{rel, ext, text}] → {fields, kv, dcats}"""
    dcats = {f["rel"]: doc_category(f["rel"], f.get("ext", ""), f.get("text", "")) for f in files}
    # Read the proposal form first so its values win over letters that only mention them.
    # The portal's own "Proposal Details" page comes first, then the proposal form, letters last.
    def is_pd(f):
        t = (f.get("text") or "")[:4000].lower()
        return "proposal details" in t and ("proponent name" in t or "single window no" in t or "caf no" in t)
    order = sorted(files, key=lambda f: (not is_pd(f), dcats[f["rel"]] != "caf", dcats[f["rel"]] in ("approval", "eds", "other"), f["rel"]))
    fields = {}
    kv, seen = [], set()
    for f in order:
        text = (f.get("text") or "").translate(DEV_DIGITS)
        if not text or f.get("kruti"):
            continue
        lines = [l for l in text.split("\n") if l.strip()]
        for key, kind, labels in FIELDS:
            v = _find_in_lines(lines, labels, kind)
            if not v:
                continue
            if key not in fields:
                fields[key] = {"v": v, "src": f["rel"], "alt": []}
            elif _same(v) != _same(fields[key]["v"]) and _same(v) not in map(_same, fields[key]["alt"]) and len(fields[key]["alt"]) < 3:
                fields[key]["alt"].append(v)
        for line in lines:
            m = KV_RE.match(line)
            if m and len(kv) < 300:
                lab, val = m.group(1).strip(), m.group(2).strip()
                k = (lab.lower(), val.lower())
                if k not in seen and not re.fullmatch(r"[\d\s./-]+", lab):
                    seen.add(k)
                    kv.append([lab, val, f["rel"]])
    # Numbers that appear anywhere even without a label.
    allt = "\n".join((f.get("rel") or "").replace("-", "/").replace("_", "/") + "\n" + (f.get("text") or "") for f in order).translate(DEV_DIGITS)
    for key, rx in (("propNo", PROP_RE), ("swNo", SW_RE)):
        if key not in fields:
            found = rx.findall(allt.upper())
            if found:
                v = max(set(found), key=found.count)
                src = next((f["rel"] for f in order if v in ((f.get("rel") or "").replace("-", "/").replace("_", "/") + (f.get("text") or "")).upper()), "")
                fields[key] = {"v": v, "src": src, "alt": []}
    return {"fields": fields, "kv": kv, "dcats": dcats}


def stage_from(files, dcats, fields=None):
    F = fields or {}
    for key, st, why in (("finalApproval", "s2", "Final Approval: Granted"), ("inPrinciple", "s1", "In-Principle Approval: Granted")):
        v = (F.get(key) or {}).get("v", "")
        if v.lower().startswith(("granted", "approved")):
            return st, why
    names = " ".join(f["rel"].lower() for f in files)
    texts = " ".join((f.get("text") or "")[:5000].lower() for f in files if dcats.get(f["rel"]) == "approval")
    if re.search(r"stage[\s_-]*(?:ii|2)\b|final approval|अंतिम स्वीकृति", names) or re.search(r"(?:stage[\s-]*ii|final)\s+approval", texts):
        return "s2", "Stage-II / अंतिम स्वीकृति का दस्तावेज़ मिला"
    if re.search(r"stage[\s_-]*(?:i|1)\b|in[\s_-]*principle|सैद्धांतिक", names) or re.search(r"(?:stage[\s-]*i|in[\s-]*principle)\s+approval", texts):
        return "s1", "Stage-I / सैद्धांतिक स्वीकृति का दस्तावेज़ मिला"
    if any(c == "site" for c in dcats.values()):
        return "dfo", "स्थल निरीक्षण / Part-II का दस्तावेज़ मिला"
    return "draft", ""


# ------------------------------------------------------------------ routes
@bp.post("/api/pv/extract")
@login_required
def extract_uploads():
    """Read files already uploaded with /api/upload and return the PARIVESH details found in them."""
    from .docimport import _sha1, extract_text
    ids = (request.get_json(silent=True) or {}).get("ids") or []
    if not isinstance(ids, list) or not ids or len(ids) > 300:
        return jsonify(error="bad_ids", message="फ़ाइलें नहीं मिलीं।"), 400
    folder = current_app.config["UPLOAD_FOLDER"]
    files = []
    for fid in ids:
        row = get_db().execute("SELECT * FROM uploads WHERE id = ?", (str(fid),)).fetchone()
        if row is None:
            continue
        path = os.path.join(folder, row["stored_name"])
        ext = os.path.splitext(row["filename"])[1].lower()
        text, problem = extract_text(path) if os.path.exists(path) else ("", "missing")
        files.append({"id": row["id"], "rel": row["filename"], "ext": ext, "text": text, "problem": problem,
                      "hash": _sha1(path) if os.path.exists(path) else "",
                      "scanned": ext == ".pdf" and len(text.strip()) < 15 and not problem})
    out = extract(files)
    out["stage"], out["stageWhy"] = stage_from(files, out["dcats"], out["fields"])
    out["files"] = [{k: f[k] for k in ("id", "rel", "ext", "hash", "scanned", "problem")} for f in files]
    out["ai"] = ai.enabled()
    return jsonify(out)


@bp.post("/api/pv/ai")
@login_required
def ai_read():
    """Let Claude read one uploaded proposal (PDF / photo / text) and fill the PARIVESH fields."""
    from .docimport import IMAGE_TYPES, MAX_AI_BYTES, extract_text
    fid = str((request.get_json(silent=True) or {}).get("id") or "")
    row = get_db().execute("SELECT * FROM uploads WHERE id = ?", (fid,)).fetchone()
    if row is None:
        return jsonify(error="not_found", message="फ़ाइल नहीं मिली।"), 404
    path = os.path.join(current_app.config["UPLOAD_FOLDER"], row["stored_name"])
    ext = os.path.splitext(row["filename"])[1].lower()
    text, _ = extract_text(path)
    data = media = None
    if os.path.getsize(path) <= MAX_AI_BYTES and (ext == ".pdf" or ext in IMAGE_TYPES):
        with open(path, "rb") as f:
            data = f.read()
        media = "application/pdf" if ext == ".pdf" else IMAGE_TYPES[ext]
    if data is None and not text:
        return jsonify(error="no_text", message="इस फ़ाइल से पढ़ने लायक कुछ नहीं मिला।"), 422
    try:
        found = ai.read_proposal(row["filename"], [k for k, _, _ in FIELDS], text, data, media)
    except ai.AIError as e:
        return jsonify(error=e.code, message=e.message), e.status
    fields = {}
    for k, v in found.items():
        kind = FIELD_KIND.get(k)
        v = _typed(kind, str(v)) if kind and kind != "text" else str(v).strip()[:200]
        if kind and v:
            fields[k] = {"v": v, "src": row["filename"] + " (AI)", "alt": []}
    return jsonify(fields=fields)
