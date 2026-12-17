"""“ऐप अपडेट” button: check GitHub for a newer version, apply it and restart the server.

The code copy and version bookkeeping live in updater.py (project root), shared with the
desktop launcher. Restarting works when the app runs under serve.py (the normal office set-up):
a small helper process waits for this server to exit and then starts serve.py again.
"""
import os
import subprocess
import sys
import threading
import time

import hashlib
import io
import zipfile

from flask import Blueprint, current_app, g, jsonify, request

from .auth import login_required

bp = Blueprint("selfupdate", __name__)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

try:
    if ROOT not in sys.path:
        sys.path.insert(0, ROOT)
    import updater
except ImportError:  # pragma: no cover - only when the file is missing
    updater = None

_cache = {"at": 0.0, "latest": None, "error": None}
_lock = threading.Lock()
CHECK_EVERY = 300  # seconds; GitHub allows 60 anonymous checks an hour


def _latest(fresh=False):
    with _lock:
        if fresh or time.time() - _cache["at"] > CHECK_EVERY:
            try:
                _cache.update(latest=updater.latest_version(), error=None)
            except Exception as e:
                _cache.update(error=str(e)[:400])
                updater.log(f"Update check failed: {e}")
            _cache["at"] = time.time()
        return _cache["latest"], _cache["error"]


def _status(fresh=False):
    if updater is None:
        return {"enabled": False, "reason": "updater.py नहीं मिला।"}
    if not updater.enabled():
        why = ("अपने-आप अपडेट बंद है (DM_AUTO_UPDATE=0)।" if os.environ.get("DM_AUTO_UPDATE") == "0"
               else "यह डेवलपर (git) फ़ोल्डर है, यहाँ अपडेट git से होता है।")
        return {"enabled": False, "reason": why, "current": updater.current_version()[:7]}
    current = updater.current_version()
    latest, error = _latest(fresh)
    return {
        "enabled": True,
        "current": current[:7] or "पुराना",
        "latest": (latest or "")[:7],
        "available": bool(latest and latest != current),
        "error": ("GitHub से जाँच नहीं हो पाई। कारण: " + error) if error and not latest else None,
        "canApply": bool(g.user["is_admin"]),
        "canRestart": bool(current_app.config.get("SELF_RESTART")),
        "build": current_app.config.get("BUILD_ID"),
        "zipUrl": f"https://codeload.github.com/{updater.REPO}/zip/refs/heads/{updater.BRANCH}",
    }


@bp.get("/api/update")
@login_required
def status():
    return jsonify(_status())


def _restart_later():
    """Start the helper that brings the server back, then leave once the reply has gone out."""
    flags = 0
    kwargs = {}
    if os.name == "nt":
        flags = subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP
    else:
        kwargs["start_new_session"] = True
    subprocess.Popen([sys.executable, os.path.join(ROOT, "launcher.py"), "--restart-after", str(os.getpid())],
                     cwd=ROOT, creationflags=flags, stdin=subprocess.DEVNULL,
                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **kwargs)
    threading.Timer(1.5, lambda: os._exit(0)).start()


@bp.post("/api/update")
@login_required
def apply():
    if not g.user["is_admin"]:
        return jsonify(error="forbidden", message="ऐप अपडेट सिर्फ़ व्यवस्थापक कर सकते हैं।"), 403
    st = _status(fresh=True)
    if not st.get("enabled"):
        return jsonify(error="disabled", message=st.get("reason")), 400
    if not st.get("available"):
        return jsonify(error="up_to_date" if not st.get("error") else "offline",
                       message=st.get("error") or "ऐप पहले से सबसे नए version पर है।"), 409
    latest, _ = _latest()
    try:
        reqs_changed = updater.apply(latest)
        if reqs_changed and not updater.install_requirements():
            return jsonify(error="pip", message="नया कोड लग गया पर ज़रूरी पैकेज install नहीं हुए। update-log.txt देखें।"), 500
    except Exception as e:
        updater.log(f"Update from the app failed: {e}")
        return jsonify(error="failed", message="अपडेट नहीं लग पाया: " + str(e)[:200]), 500
    updater.log(f"Update applied from the app by {g.user['username']}")
    if current_app.config.get("SELF_RESTART"):
        _restart_later()
        return jsonify(ok=True, restarting=True, version=latest[:7])
    return jsonify(ok=True, restarting=False, version=latest[:7],
                   message="नया कोड लग गया। बदलाव देखने के लिए सर्वर बंद करके दोबारा चालू करें।")


def _is_git_checkout():
    return os.path.exists(os.path.join(ROOT, ".git"))


@bp.post("/api/update/upload")
@login_required
def apply_zip():
    """Update from a ZIP the admin downloaded in the browser (for offices where this server
    cannot reach GitHub but the browser can)."""
    if not g.user["is_admin"]:
        return jsonify(error="forbidden", message="ऐप अपडेट सिर्फ़ व्यवस्थापक कर सकते हैं।"), 403
    if updater is None or _is_git_checkout():
        return jsonify(error="disabled", message="यह डेवलपर (git) फ़ोल्डर है, यहाँ अपडेट git से होता है।"), 400
    f = request.files.get("file")
    if f is None:
        return jsonify(error="no_file", message="ZIP फ़ाइल नहीं मिली।"), 400
    data = f.read()
    try:
        z = zipfile.ZipFile(io.BytesIO(data))
        sha = z.comment.decode("ascii", "replace").strip()  # GitHub archives carry the commit id here
        if not updater.SHA_RE.match(sha):
            marker = [n for n in z.namelist() if n.endswith("/.dm-version")]
            sha = z.read(marker[0]).decode("ascii", "replace").strip() if marker else ""
        if not updater.SHA_RE.match(sha):
            sha = hashlib.sha1(data).hexdigest()
    except zipfile.BadZipFile:
        return jsonify(error="bad_zip", message="यह ZIP फ़ाइल नहीं है।"), 400
    try:
        reqs_changed = updater.apply(sha, data)
        if reqs_changed and not updater.install_requirements():
            return jsonify(error="pip", message="नया कोड लग गया पर ज़रूरी पैकेज install नहीं हुए। update-log.txt देखें।"), 500
    except Exception as e:
        updater.log(f"Update from uploaded ZIP failed: {e}")
        return jsonify(error="failed", message="अपडेट नहीं लग पाया: " + str(e)[:200]), 400
    updater.log(f"Update applied from an uploaded ZIP ({sha[:7]}) by {g.user['username']}")
    with _lock:
        _cache.update(at=0.0)
    if current_app.config.get("SELF_RESTART"):
        _restart_later()
        return jsonify(ok=True, restarting=True, version=sha[:7])
    return jsonify(ok=True, restarting=False, version=sha[:7],
                   message="नया कोड लग गया। बदलाव देखने के लिए सर्वर बंद करके दोबारा चालू करें।")
