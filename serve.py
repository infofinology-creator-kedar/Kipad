"""Production server for the office network: python serve.py  (uses waitress, works on Windows too)."""
import os

from waitress import serve

from dmsection import create_app

if __name__ == "__main__":
    host = os.environ.get("DM_HOST", "0.0.0.0")
    port = int(os.environ.get("DM_PORT", "5000"))
    print(f"DM Section Management: http://{host}:{port}  (Ctrl+C से बंद करें)")
    serve(create_app(), host=host, port=port, threads=8)
