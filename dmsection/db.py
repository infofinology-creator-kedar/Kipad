"""SQLite connection handling and the command-line helpers (init-db, create-user)."""
import sqlite3
import time
from getpass import getpass

import click
from flask import current_app, g
from werkzeug.security import generate_password_hash


def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(current_app.config["DATABASE"], detect_types=sqlite3.PARSE_DECLTYPES)
        g.db.row_factory = sqlite3.Row
        g.db.execute("PRAGMA foreign_keys = ON")
        g.db.execute("PRAGMA journal_mode = WAL")
    return g.db


def close_db(e=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def init_db():
    db = get_db()
    with current_app.open_resource("schema.sql") as f:
        db.executescript(f.read().decode("utf8"))
    db.commit()


def create_user(username, name, password, is_admin=False):
    db = get_db()
    cur = db.execute(
        "INSERT INTO users (username, name, password_hash, is_admin, created_at) VALUES (?, ?, ?, ?, ?)",
        (username.strip(), name.strip(), generate_password_hash(password), 1 if is_admin else 0, time.time()),
    )
    db.commit()
    return cur.lastrowid


def user_count():
    return get_db().execute("SELECT COUNT(*) FROM users").fetchone()[0]


@click.command("init-db")
def init_db_command():
    """Create the database tables (safe to run again)."""
    init_db()
    click.echo("Database ready: " + current_app.config["DATABASE"])


@click.command("create-user")
@click.argument("username")
@click.option("--name", prompt="पूरा नाम / पद", help="Display name, e.g. 'मुख्य लिपिक'.")
@click.option("--admin", is_flag=True, help="Allow this user to add and remove other users.")
def create_user_command(username, name, admin):
    """Add a login for USERNAME."""
    init_db()
    password = getpass("Password: ")
    if len(password) < 8:
        raise click.ClickException("Password must be at least 8 characters.")
    if password != getpass("Password again: "):
        raise click.ClickException("Passwords do not match.")
    try:
        create_user(username, name, password, admin)
    except sqlite3.IntegrityError:
        raise click.ClickException(f"User '{username}' already exists.")
    click.echo(f"User '{username}' created{' (admin)' if admin else ''}.")


def init_app(app):
    app.teardown_appcontext(close_db)
    app.cli.add_command(init_db_command)
    app.cli.add_command(create_user_command)
    with app.app_context():
        init_db()
