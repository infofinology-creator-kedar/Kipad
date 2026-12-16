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


def latest_version(timeout=6):
    req = urllib.request.Request(f"https://api.github.com/repos/{REPO}/commits/{BRANCH}",
                                 headers={**UA, "Accept": "application/vnd.github.sha"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        sha = r.read().decode("ascii", "replace").strip()
    if not SHA_RE.match(sha):
        raise RuntimeError("unexpected answer from GitHub")
    return sha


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
    req = urllib.request.Request(f"https://codeload.github.com/{REPO}/zip/{sha}", headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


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
