"""DFO Office DM Section Management – Flask web app.

Run locally:  flask --app dmsection run --host 0.0.0.0 --port 5000
"""
import os
import secrets
from datetime import timedelta

from flask import Flask, render_template

__version__ = "1.0.0"


def _secret_key(instance_path):
    env = os.environ.get("DM_SECRET_KEY")
    if env:
        return env
    path = os.path.join(instance_path, "secret_key")
    if not os.path.exists(path):
        with open(path, "w") as f:
            f.write(secrets.token_hex(32))
        os.chmod(path, 0o600)
    with open(path) as f:
        return f.read().strip()


def _build_id():
    """Version + the GitHub commit installed by the updater (if any)."""
    try:
        with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".dm-version")) as f:
            return f"{__version__}-{f.read().strip()[:7]}"
    except OSError:
        return __version__


def create_app(test_config=None):
    app = Flask(__name__, instance_relative_config=True)
    instance = os.environ.get("DM_INSTANCE_PATH") or app.instance_path
    app.instance_path = instance
    os.makedirs(instance, exist_ok=True)

    app.config.from_mapping(
        DATABASE=os.path.join(instance, "dm.sqlite3"),
        UPLOAD_FOLDER=os.path.join(instance, "uploads"),
        MAX_CONTENT_LENGTH=25 * 1024 * 1024,
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE=os.environ.get("DM_SECURE_COOKIES", "0") == "1",
        PERMANENT_SESSION_LIFETIME=timedelta(days=14),
        OFFICE_NAME=os.environ.get("DM_OFFICE_NAME", "कार्यालय रायगढ़ वनमण्डल, रायगढ़ (छ.ग.)"),
        # serve.py sets this: the “ऐप अपडेट” button may then restart the server by itself.
        SELF_RESTART=os.environ.get("DM_SELF_RESTART") == "1",
        BUILD_ID=_build_id(),
    )
    if test_config:
        app.config.update(test_config)
    if not app.config.get("SECRET_KEY"):
        app.config["SECRET_KEY"] = _secret_key(instance)
    os.makedirs(app.config["UPLOAD_FOLDER"], exist_ok=True)

    from . import api, auth, db, docimport, office, parivesh, selfupdate

    db.init_app(app)
    app.register_blueprint(auth.bp)
    app.register_blueprint(api.bp)
    app.register_blueprint(selfupdate.bp)
    app.register_blueprint(docimport.bp)
    app.register_blueprint(parivesh.bp)
    app.register_blueprint(office.bp)

    build = app.config["BUILD_ID"]

    @app.context_processor
    def office():
        # build changes with every update, so browsers fetch the new app.js / app.css
        return {"office_name": app.config["OFFICE_NAME"], "app_version": build}

    @app.get("/")
    @auth.login_required
    def index():
        return render_template("index.html")

    @app.after_request
    def security_headers(resp):
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        resp.headers.setdefault("Referrer-Policy", "same-origin")
        resp.headers["X-DM-Section"] = "1"  # lets the desktop launcher recognise this app on the port
        return resp

    return app
