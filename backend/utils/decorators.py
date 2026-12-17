"""Role-based JWT authorization decorators."""

from functools import wraps
from flask import g
from flask_jwt_extended import get_jwt, get_jwt_identity, verify_jwt_in_request

from database import get_db
from utils.responses import ApiError


def _load_current_actor():
    verify_jwt_in_request()
    claims = get_jwt()
    identity = get_jwt_identity()
    role = claims.get("role")
    db = get_db()

    if role == "admin":
        admin = db.execute(
            "SELECT id, name, email, phone FROM admins WHERE id = ?",
            (int(identity),),
        ).fetchone()
        if not admin:
            raise ApiError("Administrator session is no longer valid.", 401)
        g.current_actor = {"id": admin["id"], "role": "admin", "account": dict(admin)}
        return g.current_actor

    if role == "customer":
        user = db.execute(
            """
            SELECT id, full_name, email, phone, address, city, is_active
            FROM users WHERE id = ?
            """,
            (int(identity),),
        ).fetchone()
        if not user or not user["is_active"]:
            raise ApiError("Customer account is inactive or no longer exists.", 401)
        g.current_actor = {"id": user["id"], "role": "customer", "account": dict(user)}
        return g.current_actor

    raise ApiError("Invalid authentication role.", 401)


def auth_required(fn):
    """Allow either authenticated customer or central administrator."""

    @wraps(fn)
    def wrapper(*args, **kwargs):
        _load_current_actor()
        return fn(*args, **kwargs)

    return wrapper


def admin_required(fn):
    """Allow only the single central administrator."""

    @wraps(fn)
    def wrapper(*args, **kwargs):
        actor = _load_current_actor()
        if actor["role"] != "admin":
            raise ApiError("Administrator access required.", 403)
        return fn(*args, **kwargs)

    return wrapper


def customer_required(fn):
    """Allow only authenticated active customers."""

    @wraps(fn)
    def wrapper(*args, **kwargs):
        actor = _load_current_actor()
        if actor["role"] != "customer":
            raise ApiError("Customer account access required.", 403)
        return fn(*args, **kwargs)

    return wrapper
