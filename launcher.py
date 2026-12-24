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


def ask_yes_no(message):
    if IS_WIN:
        try:
            import ctypes
            return ctypes.windll.user32.MessageBoxW(None, message, "DM Section", 0x4 | 0x20) == 6  # MB_YESNO, IDYES
        except Exception:
            return False
    return False


def pid_file():
    folder = os.environ.get("DM_INSTANCE_PATH") or os.path.join(ROOT, "instance")
    return os.path.join(folder, "server.pid")


def stop_server():
    """Stop the server this app started (serve.py writes its process id to instance/server.pid)."""
    try:
        with open(pid_file()) as f:
            pid = int(f.read().strip())
    except (OSError, ValueError):
        return False
    import signal
    try:
        os.kill(pid, signal.SIGTERM)  # TerminateProcess on Windows; also closes its console window
    except OSError:
        return False
    for _ in range(40):
        time.sleep(0.25)
        if not port_open():
            return True
    return False


def update_if_available(running, force=False):
    """Apply a newer version from GitHub. Returns whether the server is still running."""
    import updater
    sha = updater.available()
    if not sha:
        if force:
            print("Yeh sabse naya version hai." if updater.enabled() else "Updates band hain (DM_AUTO_UPDATE=0 ya git folder).")
        return running
    if running:
        if not force and not ask_yes_no("DM Section का नया अपडेट आया है।\n\nअभी लगाएँ? ऐप कुछ सेकंड के लिए बंद होकर फिर खुलेगा।\n"
                                        "(आपका सारा डेटा सुरक्षित रहता है।)"):
            return running
        if not stop_server():
            updater.log("Could not stop the running server; update postponed")
            notify("चल रहा सर्वर बंद नहीं हो पाया। टास्कबार से “DM Section Server” खिड़की बंद करके शॉर्टकट दोबारा खोलें।")
            return True
        running = False
    try:
        if updater.apply(sha):
            updater.install_requirements()
    except Exception as e:
        updater.log(f"Update failed: {e}")
    return running


def restart_after(pid):
    """Used by the in-app update button: wait for the old server to exit, then start the new code."""
    for _ in range(120):  # up to 60 seconds
        time.sleep(0.5)
        if not port_open():
            break
    else:
        return 1
    start_server()
    return 0


def ensure_requirements():
    """After a manual ZIP copy, packages named in requirements.txt may be missing: install them once."""
    import importlib.util
    missing = [m for m in ("flask", "waitress", "anthropic", "truststore", "pypdf", "docx", "openpyxl") if importlib.util.find_spec(m) is None]
    if missing:
        import updater
        updater.log("Missing packages " + ", ".join(missing) + "; installing requirements")
        updater.install_requirements()


def launch(force_update=False):
    if port_open() and not our_app_running():
        notify(f"पोर्ट {PORT} पर कोई दूसरा प्रोग्राम चल रहा है।\n"
               f"DM_PORT सेटिंग में दूसरा पोर्ट (जैसे 5050) रखें, या वह प्रोग्राम बंद करें।")
        return 1
    ensure_requirements()
    update_if_available(port_open(), force=force_update)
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


def log(message):
    """Print a step, and keep it in shortcut-log.txt so it can be sent for help."""
    print(message)
    try:
        with open(os.path.join(ROOT, "shortcut-log.txt"), "a", encoding="utf-8") as f:
            f.write(time.strftime("%Y-%m-%d %H:%M:%S ") + message + "\n")
    except OSError:
        pass


def windows_desktop():
    """The real Desktop folder, including one moved into OneDrive."""
    try:
        import ctypes
        buf = ctypes.create_unicode_buffer(1024)
        # CSIDL_DESKTOPDIRECTORY = 0x10; follows OneDrive / group-policy redirection.
        if ctypes.windll.shell32.SHGetFolderPathW(None, 0x10, None, 0, buf) == 0 and os.path.isdir(buf.value):
            return buf.value
    except Exception as e:
        log(f"  SHGetFolderPathW failed: {e}")
    home = os.environ.get("USERPROFILE") or os.path.expanduser("~")
    for d in (os.path.join(home, "OneDrive", "Desktop"), os.path.join(home, "Desktop")):
        if os.path.isdir(d):
            return d
    d = os.path.join(home, "Desktop")
    os.makedirs(d, exist_ok=True)
    return d


def is_ascii(path):
    return all(ord(c) < 128 for c in path)


def ascii_work_dir():
    """WScript.Shell cannot save a .lnk whose path has characters outside the ANSI code page
    (e.g. Devanagari), so the shortcut is made in a plain-ASCII folder and then moved by Python."""
    for d in (ROOT, os.environ.get("PUBLIC"), r"C:\Users\Public", os.environ.get("TEMP")):
        if d and is_ascii(d) and os.path.isdir(d) and os.access(d, os.W_OK):
            return d
    return None


def powershell_exe():
    p = os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
    return p if os.path.exists(p) else "powershell"


def make_lnk(lnk_path, target, arguments, workdir, icon):
    ps = (
        "$ErrorActionPreference='Stop';"
        "$s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:DM_L);"
        "$s.TargetPath=$env:DM_T;$s.Arguments=$env:DM_A;$s.WorkingDirectory=$env:DM_W;"
        "$s.IconLocation=$env:DM_I;$s.Description='DFO Office DM Section Management';$s.Save()"
    )
    env = dict(os.environ, DM_L=lnk_path, DM_T=target, DM_A=arguments, DM_W=workdir, DM_I=icon)
    out = subprocess.run([powershell_exe(), "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", ps],
                         env=env, capture_output=True, text=True, errors="replace", timeout=90)
    # PowerShell can exit 0 even when Save() failed, so check that the file really exists.
    if out.returncode != 0 or not os.path.exists(lnk_path):
        raise RuntimeError((out.stderr or out.stdout or "PowerShell did not create the shortcut").strip()[:600])


def create_windows_shortcut():
    pythonw = os.path.join(os.path.dirname(sys.executable), "pythonw.exe")
    target = pythonw if os.path.exists(pythonw) else sys.executable
    launcher = os.path.join(ROOT, "launcher.py")
    desktop = windows_desktop()
    log(f"Desktop folder: {desktop}")
    log(f"App folder: {ROOT}")
    if not is_ascii(ROOT):
        log("  Note: the app folder name has non-English letters; C:\\DM-Section works most reliably.")

    final = os.path.join(desktop, SHORTCUT_NAME + ".lnk")
    plain = os.path.join(desktop, "DM Section.lnk")
    work = ascii_work_dir()
    try:
        if work is None:
            raise RuntimeError("no plain-ASCII folder to build the shortcut in")
        tmp = os.path.join(work, "dm-section-shortcut.lnk")
        if os.path.exists(tmp):
            os.remove(tmp)
        make_lnk(tmp, target, f'"{launcher}"', ROOT, icon_path("ico") + ",0")
        for old in (final, plain):
            if os.path.exists(old):
                os.remove(old)
        try:
            shutil.move(tmp, final)
            return final
        except OSError:
            shutil.move(tmp, plain)
            return plain
    except Exception as e:
        log(f"  .lnk shortcut failed: {e}")

    # Fallback without PowerShell/COM (blocked on some government PCs): a small .cmd file.
    path = os.path.join(desktop, "DM Section.cmd")
    with open(path, "w", encoding="utf-8", newline="\r\n") as f:
        f.write("@echo off\nchcp 65001 >nul\n")
        f.write(f'start "" "{target}" "{launcher}"\n')
    log("  Made a .cmd shortcut instead (works the same, plain icon).")
    return path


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
    log("--- Creating desktop shortcut ---")
    try:
        if IS_WIN:
            path = create_windows_shortcut()
        elif IS_MAC:
            path = create_mac_shortcut()
        else:
            path = create_linux_shortcut()
    except Exception as e:
        log(f"FAILED: {e}")
        print("Shortcut nahi ban paya. Folder mein bani shortcut-log.txt file bhejein.")
        return 1
    if not os.path.exists(path):
        log(f"FAILED: {path} was not created")
        return 1
    log(f"Desktop shortcut ready: {path}")
    print("Ab desktop par use double-click karein.")
    return 0


if __name__ == "__main__":
    if "--create-shortcut" in sys.argv:
        sys.exit(create_shortcut())
    if "--restart-after" in sys.argv:
        sys.exit(restart_after(int(sys.argv[sys.argv.index("--restart-after") + 1])))
    sys.exit(launch(force_update="--update" in sys.argv))
