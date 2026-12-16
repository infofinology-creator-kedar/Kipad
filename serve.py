"""Production server for the office network: python serve.py  (uses waitress, works on Windows too)."""
import os

from waitress import serve

from dmsection import create_app

if __name__ == "__main__":
    host = os.environ.get("DM_HOST", "0.0.0.0")
    port = int(os.environ.get("DM_PORT", "5000"))
    if os.name == "nt":
        try:
            import ctypes
            ctypes.windll.kernel32.SetConsoleTitleW("DM Section Server - close this window to stop the app")
        except Exception:
            pass
    print(f"DM Section Management is running: http://localhost:{port}")
    print(f"From office WiFi use this computer's IP address, e.g. http://192.168.1.20:{port}")
    print("Close this window (or press Ctrl+C) to stop the app.")
    serve(create_app(), host=host, port=port, threads=8)
