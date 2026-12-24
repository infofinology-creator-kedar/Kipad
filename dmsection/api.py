"""JSON API used by the web app: records, attachments and AI helpers."""
import json
import mimetypes
import os
import re
import time
import uuid

from flask import Blueprint, abort, current_app, g, jsonify, request, send_from_directory

from . import ai
from .auth import login_required
from .db import get_db

bp = Blueprint("api", __name__)

# Every kind of record the app stores.
KINDS = {
    "task", "letter", "note", "inward", "file", "rti", "court", "fc", "insp", "leave", "meet",
    "contacts", "bill", "estab", "campa", "por", "audit",
    "fcp",  # FCA (Forest Conservation Act) project with conditions, money, timeline and map layers
    "fra",  # FRA (Forest Rights Act) claim: IFR / CR / CFR / Section 3(2) development work
    # Working Plan: the plan (with working circles and revision steps), compartments, coupes, deviations
    "wpplan", "wpcomp", "wpcoupe", "wpdev",
    "wdoc", "wsheet",  # Word documents and spreadsheets made in the app
    "ntpc",  # NTPC Talaipali forest land handover, one record per plot / compartment
    "apo",  # CAMPA APO work progress, one record per APO work
    "apo2",  # works of a draft APO (2027-28 onwards) entered in the app
}
ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
MAX_ITEM_BYTES = 1_500_000  # FCA projects carry simplified map geometry
ALLOWED_UPLOADS = {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".heic", ".heif", ".doc", ".docx", ".xls", ".xlsx",
                   ".kml", ".kmz", ".geojson", ".json"}


def _err(code, message, status):
    return jsonify(error=code, message=message), status


@bp.before_app_request
def require_app_header():
    # Cross-site forms cannot set custom headers, so this blocks CSRF on every state-changing
    # /api/ call, whichever blueprint serves it.
    if (request.path.startswith("/api/") and request.method not in ("GET", "HEAD", "OPTIONS")
            and request.headers.get("X-Requested-With") != "dm-app"):
        return _err("csrf", "अनुरोध अस्वीकार।", 400)


def _row_to_item(row):
    item = json.loads(row["data"]) if not row["deleted"] else {}
    item.update(id=row["id"], kind=row["kind"], updatedAt=row["updated_at"])
    if row["deleted"]:
        item["deleted"] = True
    return item


@bp.get("/api/bootstrap")
@login_required
def bootstrap():
    rows = get_db().execute("SELECT * FROM items WHERE deleted = 0").fetchall()
    now = get_db().execute("SELECT COALESCE(MAX(updated_at), 0) FROM items").fetchone()[0]
    return jsonify(
        user={"name": g.user["name"], "username": g.user["username"], "isAdmin": bool(g.user["is_admin"])},
        ai=ai.enabled(),
        items=[_row_to_item(r) for r in rows],
        cursor=now,
        build=current_app.config.get("BUILD_ID"),
    )


@bp.get("/api/items")
@login_required
def changes():
    since = request.args.get("since", type=float, default=0.0)
    rows = get_db().execute("SELECT * FROM items WHERE updated_at > ? ORDER BY updated_at", (since,)).fetchall()
    cursor = rows[-1]["updated_at"] if rows else since
    return jsonify(items=[_row_to_item(r) for r in rows], cursor=cursor, build=current_app.config.get("BUILD_ID"))


def _next_stamp(db):
    # Strictly increasing timestamps keep the change feed (updated_at > since) lossless.
    last = db.execute("SELECT COALESCE(MAX(updated_at), 0) FROM items").fetchone()[0]
    return max(time.time(), last + 0.000001)


@bp.put("/api/items/<item_id>")
@login_required
def save_item(item_id):
    if not ID_RE.match(item_id):
        return _err("bad_id", "गलत पहचान।", 400)
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return _err("bad_json", "डेटा सही नहीं है।", 400)
    kind = body.get("kind")
    if kind not in KINDS:
        return _err("bad_kind", "अज्ञात रजिस्टर।", 400)
    body = {k: v for k, v in body.items() if k not in ("id", "kind", "updatedAt", "deleted")}
    data = json.dumps(body, ensure_ascii=False)
    if len(data.encode("utf8")) > MAX_ITEM_BYTES:
        return _err("too_large", "प्रविष्टि बहुत बड़ी है।", 413)
    db = get_db()
    db.execute("BEGIN IMMEDIATE")
    existing = db.execute("SELECT kind FROM items WHERE id = ?", (item_id,)).fetchone()
    if existing and existing["kind"] != kind:
        db.rollback()
        return _err("conflict", "यह पहचान किसी और रजिस्टर में है।", 409)
    stamp = _next_stamp(db)
    db.execute(
        """INSERT INTO items (id, kind, data, deleted, created_at, updated_at, updated_by)
           VALUES (?, ?, ?, 0, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET data = excluded.data, deleted = 0,
               updated_at = excluded.updated_at, updated_by = excluded.updated_by""",
        (item_id, kind, data, stamp, stamp, g.user["id"]),
    )
    db.commit()
    return jsonify(item=_row_to_item(db.execute("SELECT * FROM items WHERE id = ?", (item_id,)).fetchone()))


@bp.delete("/api/items/<item_id>")
@login_required
def delete_item(item_id):
    db = get_db()
    db.execute("BEGIN IMMEDIATE")
    if not db.execute("SELECT 1 FROM items WHERE id = ?", (item_id,)).fetchone():
        db.rollback()
        return _err("not_found", "प्रविष्टि नहीं मिली।", 404)
    stamp = _next_stamp(db)
    db.execute("UPDATE items SET deleted = 1, data = '{}', updated_at = ?, updated_by = ? WHERE id = ?",
               (stamp, g.user["id"], item_id))
    db.commit()
    return jsonify(ok=True)


@bp.post("/api/import")
@login_required
def import_backup():
    """Restore a JSON backup made with the app's backup button (admins only). Existing ids are overwritten."""
    if not g.user["is_admin"]:
        return _err("forbidden", "बैकअप वापस लाना सिर्फ़ व्यवस्थापक कर सकते हैं।", 403)
    body = request.get_json(silent=True)
    rows = body.get("items") if isinstance(body, dict) else None
    if not isinstance(rows, list):
        return _err("bad_json", "यह बैकअप फ़ाइल सही नहीं है।", 400)
    db = get_db()
    db.execute("BEGIN IMMEDIATE")
    done = skipped = 0
    for it in rows:
        if not isinstance(it, dict) or it.get("kind") not in KINDS or not ID_RE.match(str(it.get("id", ""))):
            skipped += 1
            continue
        data = json.dumps({k: v for k, v in it.items() if k not in ("id", "kind", "updatedAt", "deleted")}, ensure_ascii=False)
        if len(data.encode("utf8")) > MAX_ITEM_BYTES:
            skipped += 1
            continue
        stamp = _next_stamp(db)
        db.execute(
            """INSERT INTO items (id, kind, data, deleted, created_at, updated_at, updated_by)
               VALUES (?, ?, ?, 0, ?, ?, ?)
               ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, data = excluded.data, deleted = 0,
                   updated_at = excluded.updated_at, updated_by = excluded.updated_by""",
            (it["id"], it["kind"], data, stamp, stamp, g.user["id"]),
        )
        done += 1
    db.commit()
    return jsonify(imported=done, skipped=skipped)


@bp.post("/api/upload")
@login_required
def upload():
    f = request.files.get("file")
    if f is None or not f.filename:
        return _err("no_file", "फ़ाइल नहीं मिली।", 400)
    name = os.path.basename(f.filename.replace("\\", "/"))[:200]
    ext = os.path.splitext(name)[1].lower()
    if ext not in ALLOWED_UPLOADS:
        return _err("bad_type", "सिर्फ़ PDF, फ़ोटो, Word या Excel फ़ाइल जोड़ें।", 400)
    file_id = uuid.uuid4().hex
    stored = file_id + ext
    folder = current_app.config["UPLOAD_FOLDER"]
    path = os.path.join(folder, stored)
    f.save(path)
    size = os.path.getsize(path)
    mimetype = mimetypes.guess_type(name)[0] or "application/octet-stream"
    db = get_db()
    db.execute(
        "INSERT INTO uploads (id, filename, stored_name, mimetype, size, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (file_id, name, stored, mimetype, size, g.user["id"], time.time()),
    )
    db.commit()
    return jsonify(id=file_id, url=f"/files/{file_id}", name=name, size=size)


@bp.get("/files/<file_id>")
@login_required
def get_file(file_id):
    row = get_db().execute("SELECT * FROM uploads WHERE id = ?", (file_id,)).fetchone()
    if row is None:
        abort(404)
    return send_from_directory(current_app.config["UPLOAD_FOLDER"], row["stored_name"],
                               mimetype=row["mimetype"], download_name=row["filename"])


@bp.post("/api/ai")
@login_required
def ai_helper():
    body = request.get_json(silent=True) or {}
    task = body.get("task")
    text = str(body.get("text") or "").strip()
    if not text:
        return _err("empty", "पहले टेक्स्ट लिखें।", 400)
    if len(text) > 60_000:
        return _err("too_large", "टेक्स्ट बहुत लंबा है, छोटे हिस्सों में भेजें।", 413)
    try:
        if task == "letter":
            return jsonify(data=ai.draft_letter(text, str(body.get("office") or ""), str(body.get("type") or "पत्र")))
        if task == "note":
            return jsonify(data=ai.draft_note(text))
        return jsonify(text=ai.text_task(task, text))
    except ai.AIError as e:
        return _err(e.code, e.message, e.status)
