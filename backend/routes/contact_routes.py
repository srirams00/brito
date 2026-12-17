"""Public contact / List Your Hall endpoints and administrator message inbox routes."""

from flask import Blueprint, request

from database import get_db, now_ist, transaction
from utils.decorators import admin_required
from utils.responses import ApiError, success_response
from utils.validators import optional_str, require_str, validate_email, validate_phone

contact_bp = Blueprint("contact", __name__)


def _serialize_message(row) -> dict:
    return {
        "id": row["id"],
        "message_type": row["message_type"],
        "type": "list-hall" if row["message_type"] == "hall_listing" else "general",
        "name": row["name"],
        "ownerName": row["name"],
        "business_name": row["business_name"],
        "businessName": row["business_name"],
        "hall_name": row["hall_name"],
        "hallName": row["hall_name"],
        "location": row["location"],
        "email": row["email"],
        "phone": row["phone"],
        "subject": row["subject"],
        "message": row["message"],
        "status": row["status"],
        "admin_response": row["admin_response"],
        "created_at": row["created_at"],
        "createdAt": row["created_at"],
        "updated_at": row["updated_at"],
    }


@contact_bp.post("/api/contact")
def submit_general_contact():
    db = get_db()
    data = request.get_json(silent=True) or {}
    name = require_str(data.get("name") or data.get("owner_name") or data.get("ownerName"), "Full name", 2, 120)
    email = validate_email(data.get("email"))
    phone = validate_phone(data.get("phone"), "Mobile number")
    subject = require_str(data.get("subject"), "Subject", 3, 150)
    message = require_str(data.get("message"), "Message", 5, 3000)
    location = optional_str(data.get("location"), 120)

    now = now_ist()
    with transaction(db):
        cursor = db.execute(
            """
            INSERT INTO contact_messages (
                message_type, name, business_name, hall_name, location,
                email, phone, subject, message, status, admin_response, created_at, updated_at
            )
            VALUES ('general', ?, '', '', ?, ?, ?, ?, ?, 'unread', '', ?, ?)
            """,
            (name, location, email, phone, subject, message, now, now),
        )
        row = db.execute("SELECT * FROM contact_messages WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return success_response(
        "Your message has been recorded for administrator review.",
        {"contact_message": _serialize_message(row)},
        201,
    )


@contact_bp.post("/api/contact/list-your-hall")
def submit_hall_listing_request():
    db = get_db()
    data = request.get_json(silent=True) or {}
    name = require_str(data.get("name") or data.get("owner_name") or data.get("ownerName"), "Owner name", 2, 120)
    business_name = require_str(data.get("business_name") or data.get("businessName"), "Business name", 2, 150)
    hall_name = require_str(data.get("hall_name") or data.get("hallName"), "Marriage hall name", 2, 150)
    location = require_str(data.get("location"), "Location / City", 2, 120)
    phone = validate_phone(data.get("phone"), "Phone number")
    email = validate_email(data.get("email"))
    message = require_str(data.get("message"), "Message", 5, 3000)
    subject = f"List Your Hall Request: {hall_name}"

    now = now_ist()
    with transaction(db):
        cursor = db.execute(
            """
            INSERT INTO contact_messages (
                message_type, name, business_name, hall_name, location,
                email, phone, subject, message, status, admin_response, created_at, updated_at
            )
            VALUES ('hall_listing', ?, ?, ?, ?, ?, ?, ?, ?, 'unread', '', ?, ?)
            """,
            (name, business_name, hall_name, location, email, phone, subject, message, now, now),
        )
        row = db.execute("SELECT * FROM contact_messages WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return success_response(
        "Hall listing request submitted. The administrator will manually verify your details before publishing.",
        {"contact_message": _serialize_message(row)},
        201,
    )


@contact_bp.get("/api/admin/contact-messages")
@admin_required
def admin_list_messages():
    db = get_db()
    args = request.args
    search = (args.get("search") or "").strip()
    msg_type = (args.get("message_type") or args.get("type") or "").strip()
    status = (args.get("status") or "").strip().lower()

    where = ["1=1"]
    params: list = []
    if msg_type in ("general", "hall_listing"):
        where.append("message_type = ?")
        params.append(msg_type)
    elif msg_type == "list-hall":
        where.append("message_type = 'hall_listing'")
    if status in ("unread", "read", "resolved"):
        where.append("status = ?")
        params.append(status)
    if search:
        like = f"%{search}%"
        where.append("(name LIKE ? OR business_name LIKE ? OR hall_name LIKE ? OR location LIKE ? OR subject LIKE ? OR email LIKE ?)")
        params.extend([like, like, like, like, like, like])

    rows = db.execute(
        f"SELECT * FROM contact_messages WHERE {' AND '.join(where)} ORDER BY created_at DESC, id DESC",
        params,
    ).fetchall()
    return success_response(
        "Contact messages fetched.",
        {"messages": [_serialize_message(r) for r in rows]},
    )


@contact_bp.get("/api/admin/contact-messages/<int:message_id>")
@admin_required
def admin_get_message(message_id: int):
    row = get_db().execute("SELECT * FROM contact_messages WHERE id = ?", (message_id,)).fetchone()
    if not row:
        raise ApiError("Contact message not found.", 404)
    return success_response("Contact message fetched.", {"contact_message": _serialize_message(row)})


@contact_bp.patch("/api/admin/contact-messages/<int:message_id>/status")
@admin_required
def admin_update_message_status(message_id: int):
    db = get_db()
    row = db.execute("SELECT id FROM contact_messages WHERE id = ?", (message_id,)).fetchone()
    if not row:
        raise ApiError("Contact message not found.", 404)
    data = request.get_json(silent=True) or {}
    status = str(data.get("status") or "").strip().lower()
    if status not in ("unread", "read", "resolved"):
        raise ApiError("Status must be unread, read, or resolved.", 400)
    with transaction(db):
        db.execute(
            "UPDATE contact_messages SET status = ?, updated_at = ? WHERE id = ?",
            (status, now_ist(), message_id),
        )
        updated = db.execute("SELECT * FROM contact_messages WHERE id = ?", (message_id,)).fetchone()
    return success_response("Message status updated.", {"contact_message": _serialize_message(updated)})


@contact_bp.patch("/api/admin/contact-messages/<int:message_id>/response")
@admin_required
def admin_update_message_response(message_id: int):
    db = get_db()
    row = db.execute("SELECT id FROM contact_messages WHERE id = ?", (message_id,)).fetchone()
    if not row:
        raise ApiError("Contact message not found.", 404)
    data = request.get_json(silent=True) or {}
    note = require_str(data.get("admin_response") or data.get("response"), "Administrator response", 1, 1500)
    with transaction(db):
        db.execute(
            "UPDATE contact_messages SET admin_response = ?, status = 'resolved', updated_at = ? WHERE id = ?",
            (note, now_ist(), message_id),
        )
        updated = db.execute("SELECT * FROM contact_messages WHERE id = ?", (message_id,)).fetchone()
    return success_response("Administrator response saved.", {"contact_message": _serialize_message(updated)})
