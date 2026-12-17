"""Authentication, profile, password management, and token revocation service."""

from datetime import datetime, timezone
from flask_jwt_extended import create_access_token
from werkzeug.security import check_password_hash, generate_password_hash

from database import now_ist, transaction
from utils.responses import ApiError
from utils.validators import (
    require_str,
    validate_email,
    validate_password,
    validate_phone,
)


def serialize_admin(row) -> dict:
    return {
        "id": row["id"],
        "role": "admin",
        "name": row["name"],
        "businessName": "HallBook Administration",
        "email": row["email"],
        "phone": row["phone"],
        "city": "Chennai",
        "address": "Central Administration Desk",
    }


def serialize_customer(row) -> dict:
    return {
        "id": row["id"],
        "role": "customer",
        "name": row["full_name"],
        "full_name": row["full_name"],
        "email": row["email"],
        "phone": row["phone"],
        "address": row["address"],
        "city": row["city"],
        "is_active": bool(row["is_active"]),
    }


def register_customer(db, data: dict) -> dict:
    full_name = require_str(data.get("full_name") or data.get("name"), "Full name", 2, 120)
    email = validate_email(data.get("email"))
    phone = validate_phone(data.get("phone"), "Phone number")
    address = require_str(data.get("address"), "Address", 3, 300)
    city = require_str(data.get("city"), "City", 2, 100)
    password = validate_password(data.get("password"))

    if data.get("confirmPassword") is not None and data.get("confirmPassword") != password:
        raise ApiError("Passwords do not match.", 400)
    if data.get("terms") is False:
        raise ApiError("Accept the enquiry terms to register.", 400)

    existing = db.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
    if existing:
        raise ApiError("An account already uses that email address.", 409)

    now = now_ist()
    pwd_hash = generate_password_hash(password)
    with transaction(db):
        cursor = db.execute(
            """
            INSERT INTO users (full_name, email, phone, address, city, password_hash, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (full_name, email, phone, address, city, pwd_hash, now, now),
        )
        user = db.execute("SELECT * FROM users WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return serialize_customer(user)


def login_customer(db, data: dict) -> dict:
    email = validate_email(data.get("email"))
    password = str(data.get("password") or "")
    if not password:
        raise ApiError("Password is required.", 400)

    user = db.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    if not user or not check_password_hash(user["password_hash"], password):
        raise ApiError("Invalid customer email or password.", 401)
    if not user["is_active"]:
        raise ApiError("Your customer account has been deactivated. Contact the administrator.", 403)

    token = create_access_token(
        identity=str(user["id"]),
        additional_claims={"role": "customer", "email": user["email"]},
    )
    return {"access_token": token, "user": serialize_customer(user)}


def login_admin(db, data: dict) -> dict:
    email = validate_email(data.get("email"))
    password = str(data.get("password") or "")
    if not password:
        raise ApiError("Password is required.", 400)

    admin = db.execute("SELECT * FROM admins WHERE email = ?", (email,)).fetchone()
    if not admin or not check_password_hash(admin["password_hash"], password):
        raise ApiError("Invalid administrator email or password.", 401)

    token = create_access_token(
        identity=str(admin["id"]),
        additional_claims={"role": "admin", "email": admin["email"]},
    )
    return {"access_token": token, "user": serialize_admin(admin)}


def update_profile(db, actor: dict, data: dict) -> dict:
    now = now_ist()
    if actor["role"] == "admin":
        name = require_str(data.get("name") or actor["account"]["name"], "Administrator name", 2, 120)
        email = validate_email(data.get("email") or actor["account"]["email"])
        phone = validate_phone(data.get("phone") or actor["account"]["phone"], "Phone number")
        with transaction(db):
            db.execute(
                "UPDATE admins SET name = ?, email = ?, phone = ?, updated_at = ? WHERE id = ?",
                (name, email, phone, now, actor["id"]),
            )
            admin = db.execute("SELECT * FROM admins WHERE id = ?", (actor["id"],)).fetchone()
        return serialize_admin(admin)

    full_name = require_str(data.get("full_name") or data.get("name") or actor["account"]["full_name"], "Full name", 2, 120)
    email = validate_email(data.get("email") or actor["account"]["email"])
    phone = validate_phone(data.get("phone") or actor["account"]["phone"], "Phone number")
    address = require_str(data.get("address") or actor["account"]["address"], "Address", 3, 300)
    city = require_str(data.get("city") or actor["account"]["city"], "City", 2, 100)

    duplicate = db.execute(
        "SELECT id FROM users WHERE email = ? AND id != ?",
        (email, actor["id"]),
    ).fetchone()
    if duplicate:
        raise ApiError("Another account already uses that email address.", 409)

    with transaction(db):
        db.execute(
            """
            UPDATE users
            SET full_name = ?, email = ?, phone = ?, address = ?, city = ?, updated_at = ?
            WHERE id = ?
            """,
            (full_name, email, phone, address, city, now, actor["id"]),
        )
        user = db.execute("SELECT * FROM users WHERE id = ?", (actor["id"],)).fetchone()
    return serialize_customer(user)


def change_password(db, actor: dict, data: dict) -> None:
    current_password = str(data.get("current_password") or "")
    new_password = validate_password(data.get("new_password"))
    if not current_password:
        raise ApiError("Current password is required.", 400)
    if data.get("confirm_password") is not None and data.get("confirm_password") != new_password:
        raise ApiError("New passwords do not match.", 400)

    table = "admins" if actor["role"] == "admin" else "users"
    row = db.execute(f"SELECT password_hash FROM {table} WHERE id = ?", (actor["id"],)).fetchone()
    if not row or not check_password_hash(row["password_hash"], current_password):
        raise ApiError("Current password is incorrect.", 401)

    with transaction(db):
        db.execute(
            f"UPDATE {table} SET password_hash = ?, updated_at = ? WHERE id = ?",
            (generate_password_hash(new_password), now_ist(), actor["id"]),
        )


def revoke_token(db, jwt_payload: dict) -> None:
    jti = jwt_payload.get("jti")
    exp_ts = jwt_payload.get("exp")
    if not jti:
        return
    expires_at = datetime.fromtimestamp(exp_ts, tz=timezone.utc).isoformat() if exp_ts else now_ist()
    with transaction(db):
        db.execute(
            "INSERT OR IGNORE INTO revoked_tokens (jti, expires_at, revoked_at) VALUES (?, ?, ?)",
            (jti, expires_at, now_ist()),
        )


def is_token_revoked(db, jti: str) -> bool:
    row = db.execute("SELECT id FROM revoked_tokens WHERE jti = ?", (jti,)).fetchone()
    return row is not None
