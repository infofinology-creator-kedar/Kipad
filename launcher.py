"""Desktop launcher for DM Section Management.

Double-clicking the desktop shortcut runs this file. It:
  1. starts the server (serve.py) if it is not already running on this computer,
  2. waits until the app answers,
  3. opens the app in its own browser window (Edge/Chrome app mode when available).

Make the shortcut once with:   python launcher.py --create-shortcut
"""
import os
import platform
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
import webbrowser

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get("DM_PORT", "5000"))
URL = f"http://localhost:{PORT}/"
SHORTCUT_NAME = "DM Section (रायगढ़ वनमण्डल)"
IS_WIN = os.name == "nt"
IS_MAC = platform.system() == "Darwin"


def notify(message):
    """Show a message even when there is no console (pythonw on Windows)."""
    if IS_WIN:
        try:
            import ctypes
            ctypes.windll.user32.MessageBoxW(None, message, "DM Section", 0x40)
            return
        except Exception:
            pass
    print(message)


def port_open():
    with socket.socket() as s:
        s.settimeout(0.5)
        return s.connect_ex(("127.0.0.1", PORT)) == 0


def our_app_running():
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/login", timeout=2) as r:
            return r.headers.get("X-DM-Section") == "1"
    except urllib.error.HTTPError as e:
        return e.headers.get("X-DM-Section") == "1"
    except Exception:
        return False


def server_python():
    exe = sys.executable
    if IS_WIN and os.path.basename(exe).lower() == "pythonw.exe":
        candidate = os.path.join(os.path.dirname(exe), "python.exe")
        if os.path.exists(candidate):
            exe = candidate  # the server gets a (minimised) console window the user can close
    return exe


def start_server():
    cmd = [server_python(), os.path.join(ROOT, "serve.py")]
    env = dict(os.environ, DM_PORT=str(PORT))
    if IS_WIN:
        si = subprocess.STARTUPINFO()
        si.dwFlags |= subprocess.STARTF_USESHOWWINDOW
        si.wShowWindow = 7  # SW_SHOWMINNOACTIVE: start minimised, don't steal focus
        subprocess.Popen(cmd, cwd=ROOT, env=env, startupinfo=si, creationflags=subprocess.CREATE_NEW_CONSOLE)
    else:
        folder = os.environ.get("DM_INSTANCE_PATH") or os.path.join(ROOT, "instance")
        os.makedirs(folder, exist_ok=True)
        log = open(os.path.join(folder, "server.log"), "ab")
        subprocess.Popen(cmd, cwd=ROOT, env=env, stdout=log, stderr=log, stdin=subprocess.DEVNULL, start_new_session=True)


def app_window_browser():
    """Edge or Chrome, so the app opens in its own window without tabs and address bar."""
    if os.environ.get("DM_APP_WINDOW", "1") == "0":
        return None
    candidates = []
    if IS_WIN:
        for base in (os.environ.get("ProgramFiles(x86)"), os.environ.get("ProgramFiles"), os.environ.get("LocalAppData")):
            if base:
                candidates += [os.path.join(base, "Microsoft", "Edge", "Application", "msedge.exe"),
                               os.path.join(base, "Google", "Chrome", "Application", "chrome.exe")]
    elif IS_MAC:
        candidates += ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
                       "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"]
    else:
        candidates += [shutil.which(n) or "" for n in ("google-chrome", "chromium", "chromium-browser", "microsoft-edge")]
    return next((c for c in candidates if c and os.path.exists(c)), None)


def open_app():
    browser = app_window_browser()
    if browser:
        try:
            subprocess.Popen([browser, f"--app={URL}", "--window-size=1280,860"])
            return
        except OSError:
            pass
    webbrowser.open(URL)


def launch():
    if port_open() and not our_app_running():
        notify(f"पोर्ट {PORT} पर कोई दूसरा प्रोग्राम चल रहा है।\n"
               f"DM_PORT सेटिंग में दूसरा पोर्ट (जैसे 5050) रखें, या वह प्रोग्राम बंद करें।")
        return 1
    if not port_open():
        start_server()
        for _ in range(60):  # up to 30 seconds
            time.sleep(0.5)
            if our_app_running():
                break
        else:
            notify("सर्वर शुरू नहीं हो पाया।\n"
                   "फ़ोल्डर में start-dm-section.bat (या python serve.py) चलाकर गलती का संदेश देखें।")
            return 1
    open_app()
    return 0


# ---------------------------------------------------------------- shortcut
def icon_path(ext):
    return os.path.join(ROOT, "dmsection", "static", "icon." + ext)


def create_windows_shortcut():
    pythonw = os.path.join(os.path.dirname(sys.executable), "pythonw.exe")
    target = pythonw if os.path.exists(pythonw) else sys.executable
    ps = (
        "$d=[Environment]::GetFolderPath('Desktop');"
        "$p=Join-Path $d ($env:DM_N + '.lnk');"
        "$s=(New-Object -ComObject WScript.Shell).CreateShortcut($p);"
        "$s.TargetPath=$env:DM_T;$s.Arguments=$env:DM_A;$s.WorkingDirectory=$env:DM_W;"
        "$s.IconLocation=$env:DM_I;$s.Description='DFO Office DM Section Management';$s.Save();"
        "Write-Output $p"
    )
    env = dict(os.environ, DM_N=SHORTCUT_NAME, DM_T=target, DM_A=f'"{os.path.join(ROOT, "launcher.py")}"',
               DM_W=ROOT, DM_I=icon_path("ico") + ",0")
    out = subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps],
                         env=env, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if out.returncode != 0:
        raise RuntimeError(out.stderr.strip() or "PowerShell error")
    return out.stdout.strip()


def desktop_dir():
    try:  # Linux desktops may use a localised folder name
        d = subprocess.run(["xdg-user-dir", "DESKTOP"], capture_output=True, text=True).stdout.strip()
        if d and os.path.isdir(d):
            return d
    except OSError:
        pass
    d = os.path.join(os.path.expanduser("~"), "Desktop")
    os.makedirs(d, exist_ok=True)
    return d


def create_mac_shortcut():
    path = os.path.join(desktop_dir(), SHORTCUT_NAME + ".command")
    with open(path, "w", encoding="utf-8") as f:
        f.write(f'#!/bin/bash\n"{sys.executable}" "{os.path.join(ROOT, "launcher.py")}"\n')
    os.chmod(path, 0o755)
    return path


def create_linux_shortcut():
    path = os.path.join(desktop_dir(), "dm-section.desktop")
    with open(path, "w", encoding="utf-8") as f:
        f.write(
            "[Desktop Entry]\nType=Application\n"
            f"Name={SHORTCUT_NAME}\nComment=DFO Office DM Section Management\n"
            f'Exec="{sys.executable}" "{os.path.join(ROOT, "launcher.py")}"\n'
            f"Path={ROOT}\nIcon={icon_path('png')}\nTerminal=false\nCategories=Office;\n"
        )
    os.chmod(path, 0o755)
    try:  # GNOME asks before running untrusted launchers
        subprocess.run(["gio", "set", path, "metadata::trusted", "true"], capture_output=True)
    except OSError:
        pass
    return path


def create_shortcut():
    try:
        if IS_WIN:
            path = create_windows_shortcut()
        elif IS_MAC:
            path = create_mac_shortcut()
        else:
            path = create_linux_shortcut()
    except Exception as e:
        notify(f"शॉर्टकट नहीं बन पाया: {e}")
        return 1
    print(f"Desktop shortcut ready: {path}")
    print("Ab desktop par use double-click karein.")
    return 0


if __name__ == "__main__":
    sys.exit(create_shortcut() if "--create-shortcut" in sys.argv else launch())
