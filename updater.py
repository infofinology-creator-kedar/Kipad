"""Self-update from GitHub for the office installation.

The office PC runs a copy unpacked from a ZIP. When a newer commit is pushed to the
update branch, this downloads it and copies the code over the install folder.
It never touches the office data (instance/), the Python environment (.venv/) or logs.

Settings (environment variables):
  DM_AUTO_UPDATE=0        turn automatic updates off
  DM_UPDATE_REPO          owner/repo on GitHub   (default infofinology-creator-kedar/Kipad)
  DM_UPDATE_BRANCH        branch to follow       (default claude/zen-davinci-53014u)
"""
import io
import os
import re
import socket
import ssl
import subprocess
import sys
import time
import urllib.request
import zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
REPO = os.environ.get("DM_UPDATE_REPO", "infofinology-creator-kedar/Kipad")
BRANCH = os.environ.get("DM_UPDATE_BRANCH", "claude/zen-davinci-53014u")
VERSION_FILE = ".dm-version"
# Never overwritten by an update: office data, the Python environment, logs, the version marker.
KEEP = {"instance", ".venv", ".git", "shortcut-log.txt", "update-log.txt", VERSION_FILE}
SHA_RE = re.compile(r"^[0-9a-f]{40}$")
UA = {"User-Agent": "dm-section-updater"}


def log(message):
    print(message)
    try:
        with open(os.path.join(ROOT, "update-log.txt"), "a", encoding="utf-8") as f:
            f.write(time.strftime("%Y-%m-%d %H:%M:%S ") + message + "\n")
    except OSError:
        pass


def enabled():
    if os.environ.get("DM_AUTO_UPDATE", "1") == "0":
        return False
    # A developer's git checkout updates with git, not with this.
    return not os.path.exists(os.path.join(ROOT, ".git"))


def current_version():
    try:
        with open(os.path.join(ROOT, VERSION_FILE), encoding="utf-8") as f:
            return f.read().strip()
    except OSError:
        return ""


def _short(e):
    """A short Hindi reason for a network failure."""
    r = getattr(e, "reason", e)
    text = str(r)
    if isinstance(e, urllib.error.HTTPError):
        return {403: "GitHub ने मना किया (403, थोड़ी देर बाद)", 404: "GitHub पर branch नहीं मिली (404)",
                407: "प्रॉक्सी लॉगिन माँग रहा है (407)", 429: "बहुत ज़्यादा जाँच (429)"}.get(e.code, f"HTTP {e.code}")
    if isinstance(r, ssl.SSLError) or "CERTIFICATE_VERIFY_FAILED" in text:
        return "SSL प्रमाणपत्र की जाँच विफल (एंटीवायरस/प्रॉक्सी HTTPS जाँच?)"
    if isinstance(r, (socket.timeout, TimeoutError)) or "timed out" in text:
        return "समय सीमा समाप्त (इंटरनेट धीमा या बंद)"
    if isinstance(r, socket.gaierror) or "getaddrinfo" in text or "Name or service" in text:
        return "सर्वर का पता नहीं मिला (DNS / इंटरनेट बंद)"
    if "refused" in text.lower() or "10061" in text:
        return "कनेक्शन अस्वीकार (फ़ायरवॉल / प्रॉक्सी)"
    return text[:140] or e.__class__.__name__


def _contexts():
    """TLS settings to try: the operating system's own certificate check first (works behind
    antivirus or office HTTPS inspection on Windows), then Python's default, then certifi."""
    out = []
    try:
        import truststore
        out.append(("system", truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)))
    except Exception:
        pass
    out.append(("default", None))
    try:
        import certifi
        out.append(("certifi", ssl.create_default_context(cafile=certifi.where())))
    except Exception:
        pass
    return out


def _fetch(url, headers, timeout):
    """GET url, trying the system proxy settings and a direct connection with each TLS setting."""
    errors = []
    for direct in (False, True):
        for name, ctx in _contexts():
            handlers = [urllib.request.HTTPSHandler(context=ctx)] if ctx else []
            if direct:
                handlers.append(urllib.request.ProxyHandler({}))
            try:
                with urllib.request.build_opener(*handlers).open(urllib.request.Request(url, headers=headers), timeout=timeout) as r:
                    return r.read()
            except urllib.error.HTTPError as e:
                raise RuntimeError(_short(e))  # the server answered; another route will not help
            except Exception as e:
                errors.append(_short(e))
    uniq = list(dict.fromkeys(errors))
    raise RuntimeError("; ".join(uniq[:2]))


_archive = {}  # sha -> zip bytes fetched while checking, reused by apply()


def latest_version(timeout=8):
    """Newest commit id of the branch. Asks api.github.com; if that is blocked or fails, reads the id
    from the branch archive on codeload.github.com (GitHub stores it as the zip comment)."""
    errs = []
    try:
        sha = _fetch(f"https://api.github.com/repos/{REPO}/commits/{BRANCH}",
                     {**UA, "Accept": "application/vnd.github.sha"}, timeout).decode("ascii", "replace").strip()
        if SHA_RE.match(sha):
            return sha
        errs.append("api.github.com: अप्रत्याशित जवाब")
    except Exception as e:
        errs.append(f"api.github.com: {e}")
    try:
        data = _fetch(f"https://codeload.github.com/{REPO}/zip/refs/heads/{BRANCH}", UA, max(timeout, 30))
        sha = zipfile.ZipFile(io.BytesIO(data)).comment.decode("ascii", "replace").strip()
        if SHA_RE.match(sha):
            _archive.clear()
            _archive[sha] = data
            return sha
        errs.append("codeload.github.com: अप्रत्याशित जवाब")
    except Exception as e:
        errs.append(f"codeload.github.com: {e}")
    raise RuntimeError(" | ".join(errs))


def available():
    """The newer commit's id, or None (up to date, offline, or turned off)."""
    if not enabled():
        return None
    try:
        sha = latest_version()
    except Exception as e:
        log(f"Update check skipped: {e}")
        return None
    return sha if sha != current_version() else None


def _download(sha, timeout=60):
    if sha in _archive:
        return _archive[sha]
    return _fetch(f"https://codeload.github.com/{REPO}/zip/{sha}", UA, timeout)


def _safe_parts(name):
    parts = [p for p in name.replace("\\", "/").split("/") if p]
    if len(parts) < 2 or any(p in ("..", ".") or ":" in p for p in parts):
        return None
    return parts[1:]  # drop GitHub's top folder "Kipad-<sha>"


def apply(sha, data=None):
    """Copy the code of commit `sha` over the install folder. Returns True if requirements.txt changed."""
    data = data if data is not None else _download(sha)
    old_reqs = _read(os.path.join(ROOT, "requirements.txt"))
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        names = [n for n in z.namelist() if not n.endswith("/")]
        if not any(n.endswith("/launcher.py") for n in names):
            raise RuntimeError("downloaded archive does not look like this app")
        written = 0
        for name in names:
            parts = _safe_parts(name)
            if not parts or parts[0] in KEEP:
                continue
            dest = os.path.join(ROOT, *parts)
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            content = z.read(name)
            if name.endswith(".bat"):  # Windows batch files need CRLF line endings
                content = content.replace(b"\r\n", b"\n").replace(b"\n", b"\r\n")
            if _read(dest) == content:
                continue
            tmp = dest + ".dm-new"
            with open(tmp, "wb") as f:
                f.write(content)
            os.replace(tmp, dest)
            written += 1
    with open(os.path.join(ROOT, VERSION_FILE), "w", encoding="utf-8") as f:
        f.write(sha)
    log(f"Updated to {sha[:7]} ({written} files changed)")
    return _read(os.path.join(ROOT, "requirements.txt")) != old_reqs


def install_requirements():
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    out = subprocess.run([sys.executable, "-m", "pip", "install", "--disable-pip-version-check", "-q",
                          "-r", os.path.join(ROOT, "requirements.txt")],
                         capture_output=True, text=True, errors="replace", creationflags=flags)
    if out.returncode != 0:
        log("pip install failed: " + (out.stderr or out.stdout)[-800:])
        return False
    log("Requirements installed")
    return True


def _read(path):
    try:
        with open(path, "rb") as f:
            return f.read()
    except OSError:
        return None
