"""Login, logout, first-run setup and user management."""
import functools
import secrets
import sqlite3

from flask import Blueprint, abort, flash, g, jsonify, redirect, render_template, request, session, url_for
from werkzeug.security import check_password_hash, generate_password_hash

from .db import create_user, get_db, user_count

bp = Blueprint("auth", __name__)


def csrf_token():
    if "csrf" not in session:
        session["csrf"] = secrets.token_urlsafe(32)
    return session["csrf"]


def check_csrf():
    sent = request.form.get("csrf") or request.headers.get("X-CSRF-Token")
    if not sent or not secrets.compare_digest(sent, session.get("csrf", "")):
        abort(400, "Form expired. Reload the page and try again.")


@bp.app_context_processor
def inject_csrf():
    return {"csrf_token": csrf_token}


@bp.before_app_request
def load_user():
    uid = session.get("uid")
    g.user = None
    if uid is not None:
        g.user = get_db().execute("SELECT id, username, name, is_admin FROM users WHERE id = ?", (uid,)).fetchone()
        if g.user is None:
            session.clear()


def login_required(view):
    @functools.wraps(view)
    def wrapped(**kw):
        if g.user is None:
            if request.path.startswith("/api/"):
                return jsonify(error="login_required", message="दोबारा लॉगिन करें।"), 401
            return redirect(url_for("auth.login", next=request.path))
        return view(**kw)

    return wrapped


def admin_required(view):
    @functools.wraps(view)
    @login_required
    def wrapped(**kw):
        if not g.user["is_admin"]:
            abort(403)
        return view(**kw)

    return wrapped


def _safe_next(target):
    return target if target and target.startswith("/") and not target.startswith("//") else url_for("index")


@bp.route("/login", methods=("GET", "POST"))
def login():
    if user_count() == 0:
        return redirect(url_for("auth.setup"))
    if request.method == "POST":
        check_csrf()
        row = get_db().execute(
            "SELECT id, password_hash FROM users WHERE username = ?", (request.form.get("username", "").strip(),)
        ).fetchone()
        if row and check_password_hash(row["password_hash"], request.form.get("password", "")):
            session.clear()
            session.permanent = True
            session["uid"] = row["id"]
            return redirect(_safe_next(request.args.get("next")))
        flash("यूज़र-नेम या पासवर्ड गलत है।")
    return render_template("login.html")


@bp.route("/setup", methods=("GET", "POST"))
def setup():
    """First run only: create the first (admin) user."""
    if user_count() > 0:
        return redirect(url_for("auth.login"))
    if request.method == "POST":
        check_csrf()
        f = request.form
        if not f.get("username", "").strip() or not f.get("name", "").strip():
            flash("यूज़र-नेम और नाम भरें।")
        elif len(f.get("password", "")) < 8:
            flash("पासवर्ड कम से कम 8 अक्षर का रखें।")
        elif f.get("password") != f.get("password2"):
            flash("दोनों पासवर्ड एक जैसे नहीं हैं।")
        else:
            uid = create_user(f["username"], f["name"], f["password"], is_admin=True)
            session.clear()
            session.permanent = True
            session["uid"] = uid
            return redirect(url_for("index"))
    return render_template("setup.html")


@bp.route("/logout", methods=("POST",))
def logout():
    check_csrf()
    session.clear()
    return redirect(url_for("auth.login"))


@bp.route("/users", methods=("GET", "POST"))
@admin_required
def users():
    db = get_db()
    if request.method == "POST":
        check_csrf()
        f = request.form
        action = f.get("action")
        if action == "add":
            if not f.get("username", "").strip() or not f.get("name", "").strip():
                flash("यूज़र-नेम और नाम भरें।")
            elif len(f.get("password", "")) < 8:
                flash("पासवर्ड कम से कम 8 अक्षर का रखें।")
            else:
                try:
                    create_user(f["username"], f["name"], f["password"], is_admin=f.get("is_admin") == "1")
                    flash("उपयोगकर्ता जोड़ा गया: " + f["username"].strip())
                except sqlite3.IntegrityError:
                    flash("यह यूज़र-नेम पहले से है।")
        elif action == "reset":
            if len(f.get("password", "")) < 8:
                flash("नया पासवर्ड कम से कम 8 अक्षर का रखें।")
            else:
                db.execute("UPDATE users SET password_hash = ? WHERE id = ?",
                           (generate_password_hash(f["password"]), f.get("id", type=int)))
                db.commit()
                flash("पासवर्ड बदल दिया गया।")
        elif action == "delete":
            uid = f.get("id", type=int)
            if uid == g.user["id"]:
                flash("आप अपना ही खाता नहीं हटा सकते।")
            else:
                db.execute("UPDATE items SET updated_by = NULL WHERE updated_by = ?", (uid,))
                db.execute("UPDATE uploads SET uploaded_by = NULL WHERE uploaded_by = ?", (uid,))
                db.execute("DELETE FROM users WHERE id = ?", (uid,))
                db.commit()
                flash("उपयोगकर्ता हटाया गया।")
        return redirect(url_for("auth.users"))
    rows = db.execute("SELECT id, username, name, is_admin, created_at FROM users ORDER BY name").fetchall()
    return render_template("users.html", users=rows)


@bp.route("/password", methods=("GET", "POST"))
@login_required
def password():
    if request.method == "POST":
        check_csrf()
        f = request.form
        row = get_db().execute("SELECT password_hash FROM users WHERE id = ?", (g.user["id"],)).fetchone()
        if not check_password_hash(row["password_hash"], f.get("old", "")):
            flash("पुराना पासवर्ड गलत है।")
        elif len(f.get("new", "")) < 8:
            flash("नया पासवर्ड कम से कम 8 अक्षर का रखें।")
        elif f.get("new") != f.get("new2"):
            flash("दोनों नए पासवर्ड एक जैसे नहीं हैं।")
        else:
            get_db().execute("UPDATE users SET password_hash = ? WHERE id = ?",
                             (generate_password_hash(f["new"]), g.user["id"]))
            get_db().commit()
            flash("पासवर्ड बदल गया।")
            return redirect(url_for("index"))
    return render_template("password.html")
