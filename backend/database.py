"""SQLite connection management, transaction helpers, and automatic schema/admin initialization."""

import sqlite3
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

from flask import current_app, g
from werkzeug.security import generate_password_hash

from config import IST


def now_ist() -> str:
    """Return current Asia/Kolkata timestamp formatted cleanly for ISO-8601 storage."""
    return datetime.now(IST).strftime("%Y-%m-%dT%H:%M:%S")


def connect_db(db_path: Path | str) -> sqlite3.Connection:
    """Open a SQLite connection with foreign keys and dictionary-like rows enabled."""
    conn = sqlite3.connect(str(db_path), timeout=15.0, isolation_level=None)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def get_db() -> sqlite3.Connection:
    """Return the request-scoped SQLite connection."""
    if "db" not in g:
        g.db = connect_db(current_app.config["DATABASE_PATH"])
    return g.db


def close_db(_exception=None) -> None:
    """Close the request-scoped SQLite connection on teardown."""
    db = g.pop("db", None)
    if db is not None:
        db.close()


@contextmanager
def immediate_transaction(conn: sqlite3.Connection):
    """Run a write operation inside a SQLite BEGIN IMMEDIATE transaction."""
    conn.execute("BEGIN IMMEDIATE;")
    try:
        yield conn
        conn.execute("COMMIT;")
    except Exception:
        if conn.in_transaction:
            conn.execute("ROLLBACK;")
        raise


@contextmanager
def transaction(conn: sqlite3.Connection):
    """Run a standard SQLite transaction with automatic commit/rollback."""
    conn.execute("BEGIN;")
    try:
        yield conn
        conn.execute("COMMIT;")
    except Exception:
        if conn.in_transaction:
            conn.execute("ROLLBACK;")
        raise


def init_db(app) -> None:
    """Create directories, database tables, indexes, and initial single admin if missing."""
    db_path = Path(app.config["DATABASE_PATH"]).resolve()
    app.config["DATABASE_PATH"] = db_path
    db_existed = db_path.exists()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    Path(app.config["HALL_UPLOAD_DIR"]).resolve().mkdir(parents=True, exist_ok=True)

    schema_sql = Path(app.config["SCHEMA_PATH"]).read_text(encoding="utf-8")
    conn = connect_db(db_path)
    try:
        conn.executescript(schema_sql)
        conn.execute("PRAGMA foreign_keys = ON;")
        fk_enabled = conn.execute("PRAGMA foreign_keys;").fetchone()[0] == 1
        admin_created = ensure_single_admin(conn, app.config)
        conn.execute("SELECT 1").fetchone()
        total_halls = conn.execute("SELECT COUNT(*) FROM halls").fetchone()[0]
        app.extensions["hallbook_startup"] = {
            "db_path": str(db_path),
            "db_connected": True,
            "foreign_keys": fk_enabled,
            "db_init_status": "existing database verified" if db_existed else "created new SQLite database & schema",
            "admin_status": "initialized single administrator account" if admin_created else "existing single administrator preserved",
            "total_halls": int(total_halls),
        }
    finally:
        conn.close()


def ensure_single_admin(conn: sqlite3.Connection, config) -> bool:
    """Initialize the single central administrator account only if none exists yet."""
    row = conn.execute("SELECT id FROM admins WHERE id = 1").fetchone()
    if row is not None:
        return False

    if config.get("ENV") == "production" and (
        config.get("DEFAULT_ADMIN_PASSWORD") == "Admin123"
        or config.get("DEFAULT_ADMIN_EMAIL") == "admin@gmail.com"
    ):
        raise RuntimeError(
            "Explicit HALLBOOK_ADMIN_EMAIL and strong HALLBOOK_ADMIN_PASSWORD are required in production."
        )

    now = now_ist()
    password_hash = generate_password_hash(config["DEFAULT_ADMIN_PASSWORD"])
    with immediate_transaction(conn):
        existing = conn.execute("SELECT id FROM admins LIMIT 1").fetchone()
        if existing is None:
            conn.execute(
                """
                INSERT INTO admins (id, name, email, password_hash, phone, created_at, updated_at)
                VALUES (1, ?, ?, ?, ?, ?, ?)
                """,
                (
                    config["DEFAULT_ADMIN_NAME"],
                    config["DEFAULT_ADMIN_EMAIL"].strip().lower(),
                    password_hash,
                    config["DEFAULT_ADMIN_PHONE"],
                    now,
                    now,
                ),
            )
            return True
    return False
