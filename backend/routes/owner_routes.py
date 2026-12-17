"""Administrator-only Hall Owner Directory management routes (business contacts only)."""

from flask import Blueprint, request

from database import get_db, now_ist, transaction
from routes.hall_routes import _base_hall_select, serialize_hall
from utils.decorators import admin_required
from utils.responses import ApiError, success_response
from utils.validators import (
    require_str,
    validate_optional_email,
    validate_optional_phone,
    validate_phone,
)

owner_bp = Blueprint("owners", __name__, url_prefix="/api/admin/owners")


def _serialize_owner(db, row) -> dict:
    halls = db.execute(
        "SELECT id, hall_name, city, is_active FROM halls WHERE owner_id = ? ORDER BY hall_name ASC",
        (row["id"],),
    ).fetchall()
    return {
        "id": row["id"],
        "owner_name": row["owner_name"],
        "name": row["owner_name"],
        "business_name": row["business_name"],
        "businessName": row["business_name"],
        "phone": row["phone"],
        "whatsapp_number": row["whatsapp_number"],
        "whatsapp": row["whatsapp_number"],
        "email": row["email"],
        "business_address": row["business_address"],
        "address": row["business_address"],
        "city": row["city"],
        "halls": [
            {
                "id": h["id"],
                "name": h["hall_name"],
                "city": h["city"],
                "is_active": bool(h["is_active"]),
            }
            for h in halls
        ],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def _validate_owner_payload(data: dict) -> dict:
    owner_name = require_str(data.get("owner_name") or data.get("name"), "Owner name", 2, 120)
    business_name = require_str(data.get("business_name") or data.get("businessName"), "Business name", 2, 150)
    phone = validate_phone(data.get("phone"), "Phone number")
    whatsapp_raw = data.get("whatsapp_number") or data.get("whatsapp")
    whatsapp_number = validate_optional_phone(whatsapp_raw, "WhatsApp number") or phone
    email = validate_optional_email(data.get("email"))
    city = require_str(data.get("city"), "City", 2, 100)
    business_address = require_str(
        data.get("business_address") or data.get("address"),
        "Business address",
        4,
        300,
    )
    return {
        "owner_name": owner_name,
        "business_name": business_name,
        "phone": phone,
        "whatsapp_number": whatsapp_number,
        "email": email,
        "city": city,
        "business_address": business_address,
    }


@owner_bp.get("")
@admin_required
def list_owners():
    db = get_db()
    rows = db.execute("SELECT * FROM hall_owners ORDER BY business_name ASC").fetchall()
    return success_response(
        "Hall owners fetched.",
        {"owners": [_serialize_owner(db, r) for r in rows]},
    )


@owner_bp.post("")
@admin_required
def create_owner():
    db = get_db()
    data = request.get_json(silent=True) or {}
    fields = _validate_owner_payload(data)
    now = now_ist()
    with transaction(db):
        cursor = db.execute(
            """
            INSERT INTO hall_owners (
                owner_name, business_name, phone, whatsapp_number, email, business_address, city, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                fields["owner_name"],
                fields["business_name"],
                fields["phone"],
                fields["whatsapp_number"],
                fields["email"],
                fields["business_address"],
                fields["city"],
                now,
                now,
            ),
        )
        row = db.execute("SELECT * FROM hall_owners WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return success_response("Hall owner added.", {"owner": _serialize_owner(db, row)}, 201)


@owner_bp.get("/<int:owner_id>")
@admin_required
def get_owner(owner_id: int):
    db = get_db()
    row = db.execute("SELECT * FROM hall_owners WHERE id = ?", (owner_id,)).fetchone()
    if not row:
        raise ApiError("Hall owner record not found.", 404)
    return success_response("Hall owner fetched.", {"owner": _serialize_owner(db, row)})


@owner_bp.put("/<int:owner_id>")
@admin_required
def update_owner(owner_id: int):
    db = get_db()
    existing = db.execute("SELECT * FROM hall_owners WHERE id = ?", (owner_id,)).fetchone()
    if not existing:
        raise ApiError("Hall owner record not found.", 404)
    data = request.get_json(silent=True) or {}
    fields = _validate_owner_payload(data)
    with transaction(db):
        db.execute(
            """
            UPDATE hall_owners
            SET owner_name = ?, business_name = ?, phone = ?, whatsapp_number = ?,
                email = ?, business_address = ?, city = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                fields["owner_name"],
                fields["business_name"],
                fields["phone"],
                fields["whatsapp_number"],
                fields["email"],
                fields["business_address"],
                fields["city"],
                now_ist(),
                owner_id,
            ),
        )
        row = db.execute("SELECT * FROM hall_owners WHERE id = ?", (owner_id,)).fetchone()
    return success_response("Hall owner updated.", {"owner": _serialize_owner(db, row)})


@owner_bp.delete("/<int:owner_id>")
@admin_required
def delete_owner(owner_id: int):
    db = get_db()
    existing = db.execute("SELECT id FROM hall_owners WHERE id = ?", (owner_id,)).fetchone()
    if not existing:
        raise ApiError("Hall owner record not found.", 404)
    linked = db.execute("SELECT 1 FROM halls WHERE owner_id = ? LIMIT 1", (owner_id,)).fetchone()
    if linked:
        raise ApiError(
            "Cannot delete this owner while marriage halls are linked to them. Reassign or delete those halls first.",
            409,
        )
    with transaction(db):
        db.execute("DELETE FROM hall_owners WHERE id = ?", (owner_id,))
    return success_response("Hall owner deleted.", {})


@owner_bp.get("/<int:owner_id>/halls")
@admin_required
def get_owner_halls(owner_id: int):
    db = get_db()
    existing = db.execute("SELECT id FROM hall_owners WHERE id = ?", (owner_id,)).fetchone()
    if not existing:
        raise ApiError("Hall owner record not found.", 404)
    rows = db.execute(f"{_base_hall_select()} WHERE h.owner_id = ? ORDER BY h.hall_name ASC", (owner_id,)).fetchall()
    return success_response(
        "Owner marriage halls fetched.",
        {"halls": [serialize_hall(db, r, include_admin_fields=True) for r in rows]},
    )
