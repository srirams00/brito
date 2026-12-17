"""Authentication routes for customers and the single central administrator."""

from flask import Blueprint, g, request
from flask_jwt_extended import get_jwt, verify_jwt_in_request

from database import get_db
from services import auth_service
from utils.decorators import auth_required
from utils.rate_limiter import login_rate_limiter
from utils.responses import success_response

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@auth_bp.post("/register")
def register():
    data = request.get_json(silent=True) or {}
    user = auth_service.register_customer(get_db(), data)
    return success_response("Customer account created successfully.", {"user": user}, 201)


@auth_bp.post("/login")
def customer_login():
    data = request.get_json(silent=True) or {}
    key = f"cust:{request.remote_addr}:{str(data.get('email') or '').strip().lower()}"
    login_rate_limiter.check(key)
    result = auth_service.login_customer(get_db(), data)
    login_rate_limiter.clear(key)
    return success_response("Customer login successful.", result, 200)


@auth_bp.post("/admin/login")
def admin_login():
    data = request.get_json(silent=True) or {}
    key = f"admin:{request.remote_addr}:{str(data.get('email') or '').strip().lower()}"
    login_rate_limiter.check(key)
    result = auth_service.login_admin(get_db(), data)
    login_rate_limiter.clear(key)
    return success_response("Administrator login successful.", result, 200)


@auth_bp.get("/me")
@auth_required
def me():
    actor = g.current_actor
    if actor["role"] == "admin":
        payload = auth_service.serialize_admin(actor["account"])
    else:
        payload = auth_service.serialize_customer(actor["account"])
    return success_response("Authenticated profile loaded.", {"user": payload}, 200)


@auth_bp.put("/profile")
@auth_required
def update_profile():
    data = request.get_json(silent=True) or {}
    updated = auth_service.update_profile(get_db(), g.current_actor, data)
    return success_response("Profile updated successfully.", {"user": updated}, 200)


@auth_bp.put("/change-password")
@auth_required
def change_password():
    data = request.get_json(silent=True) or {}
    auth_service.change_password(get_db(), g.current_actor, data)
    return success_response("Password changed successfully.", {}, 200)


@auth_bp.post("/logout")
def logout():
    verify_jwt_in_request(optional=True)
    jwt_payload = get_jwt()
    if jwt_payload:
        auth_service.revoke_token(get_db(), jwt_payload)
    return success_response("Logged out successfully.", {}, 200)
