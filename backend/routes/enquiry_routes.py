"""Customer and administrator enquiry routes."""

import uuid
from flask import Blueprint, g, request

from database import get_db, now_ist, transaction
from services.booking_service import confirm_enquiry_to_booking
from utils.decorators import admin_required, customer_required
from utils.responses import ApiError, success_response
from utils.validators import (
    optional_str,
    require_str,
    validate_email,
    validate_event_type,
    validate_int,
    validate_period,
    validate_phone,
)

enquiry_bp = Blueprint("enquiries", __name__)


def _serialize_enquiry(row, include_owner: bool = False) -> dict:
    item = {
        "id": row["id"],
        "reference": row["enquiry_reference"],
        "enquiry_reference": row["enquiry_reference"],
        "user_id": row["user_id"],
        "hall_id": row["hall_id"],
        "hall_name": row["hall_name"] if "hall_name" in row.keys() else "",
        "hallName": row["hall_name"] if "hall_name" in row.keys() else "",
        "customer_name": row["customer_name"],
        "name": row["customer_name"],
        "customer_email": row["customer_email"],
        "email": row["customer_email"],
        "customer_phone": row["customer_phone"],
        "phone": row["customer_phone"],
        "event_type": row["event_type"],
        "eventType": row["event_type"],
        "preferred_start_date": row["preferred_start_date"],
        "start": row["preferred_start_date"],
        "preferred_end_date": row["preferred_end_date"],
        "end": row["preferred_end_date"],
        "guest_count": row["guest_count"],
        "guests": row["guest_count"],
        "additional_requirements": row["additional_requirements"],
        "requirements": row["additional_requirements"],
        "message": row["message"],
        "status": row["status"],
        "admin_response": row["admin_response"],
        "adminResponse": row["admin_response"],
        "rejection_reason": row["rejection_reason"],
        "created_at": row["created_at"],
        "createdAt": row["created_at"],
        "updated_at": row["updated_at"],
    }
    if include_owner and "owner_name" in row.keys():
        item["owner_name"] = row["owner_name"]
        item["owner_phone"] = row["owner_phone"]
        item["business_name"] = row["business_name"]
    return item


def _new_enquiry_reference() -> str:
    year = now_ist()[:4]
    return f"ENQ-{year}-{uuid.uuid4().hex[:6].upper()}"


# ----------------- Customer Enquiry Endpoints -----------------

@enquiry_bp.post("/api/enquiries")
@customer_required
def submit_enquiry():
    db = get_db()
    data = request.get_json(silent=True) or {}
    hall_id = validate_int(data.get("hall_id") or data.get("hallId"), "Marriage hall", 1)
    hall = db.execute("SELECT * FROM halls WHERE id = ?", (hall_id,)).fetchone()
    if not hall or not hall["is_active"]:
        raise ApiError("Selected marriage hall is unavailable or inactive.", 404 if not hall else 400)

    customer_name = require_str(
        data.get("customer_name") or data.get("name") or g.current_actor["account"]["full_name"],
        "Customer name",
        2,
        120,
    )
    customer_email = validate_email(data.get("customer_email") or data.get("email") or g.current_actor["account"]["email"])
    customer_phone = validate_phone(
        data.get("customer_phone") or data.get("phone") or g.current_actor["account"]["phone"],
        "Mobile number",
    )
    event_type = validate_event_type(data.get("event_type") or data.get("eventType"))
    start_dt, end_dt = validate_period(
        data.get("preferred_start_date") or data.get("start"),
        data.get("preferred_end_date") or data.get("end"),
        require_future=True,
    )
    guest_count = validate_int(data.get("guest_count") or data.get("guests"), "Expected guests", 1)
    if guest_count > hall["seating_capacity"]:
        raise ApiError(
            f"Expected guest count ({guest_count}) exceeds hall seating capacity of {hall['seating_capacity']}.",
            400,
        )
    requirements = optional_str(data.get("additional_requirements") or data.get("requirements"), 2000)
    message = require_str(data.get("message"), "Enquiry message", 5, 2000)

    now = now_ist()
    ref = _new_enquiry_reference()
    with transaction(db):
        cursor = db.execute(
            """
            INSERT INTO enquiries (
                enquiry_reference, user_id, hall_id, customer_name, customer_email, customer_phone,
                event_type, preferred_start_date, preferred_end_date, guest_count,
                additional_requirements, message, status, admin_response, rejection_reason,
                created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', '', ?, ?)
            """,
            (
                ref,
                g.current_actor["id"],
                hall_id,
                customer_name,
                customer_email,
                customer_phone,
                event_type,
                start_dt,
                end_dt,
                guest_count,
                requirements,
                message,
                now,
                now,
            ),
        )
        row = db.execute(
            """
            SELECT e.*, h.hall_name, o.owner_name, o.phone AS owner_phone, o.business_name
            FROM enquiries e
            JOIN halls h ON h.id = e.hall_id
            JOIN hall_owners o ON o.id = h.owner_id
            WHERE e.id = ?
            """,
            (cursor.lastrowid,),
        ).fetchone()
    return success_response(
        "Enquiry submitted successfully. Final availability and booking confirmation must be arranged with the hall owner.",
        {"enquiry": _serialize_enquiry(row, include_owner=True)},
        201,
    )


@enquiry_bp.get("/api/enquiries/my")
@customer_required
def list_my_enquiries():
    db = get_db()
    rows = db.execute(
        """
        SELECT e.*, h.hall_name, o.owner_name, o.phone AS owner_phone, o.business_name
        FROM enquiries e
        JOIN halls h ON h.id = e.hall_id
        JOIN hall_owners o ON o.id = h.owner_id
        WHERE e.user_id = ?
        ORDER BY e.created_at DESC, e.id DESC
        """,
        (g.current_actor["id"],),
    ).fetchall()
    return success_response(
        "Customer enquiries fetched.",
        {"enquiries": [_serialize_enquiry(r, include_owner=True) for r in rows]},
    )


@enquiry_bp.get("/api/enquiries/<int:enquiry_id>")
@customer_required
def get_my_enquiry(enquiry_id: int):
    db = get_db()
    row = db.execute(
        """
        SELECT e.*, h.hall_name, o.owner_name, o.phone AS owner_phone, o.business_name
        FROM enquiries e
        JOIN halls h ON h.id = e.hall_id
        JOIN hall_owners o ON o.id = h.owner_id
        WHERE e.id = ?
        """,
        (enquiry_id,),
    ).fetchone()
    if not row:
        raise ApiError("Enquiry not found.", 404)
    if row["user_id"] != g.current_actor["id"]:
        raise ApiError("You do not have permission to view this enquiry.", 403)
    return success_response("Enquiry details fetched.", {"enquiry": _serialize_enquiry(row, include_owner=True)})


@enquiry_bp.patch("/api/enquiries/<int:enquiry_id>/cancel")
@customer_required
def cancel_my_enquiry(enquiry_id: int):
    db = get_db()
    row = db.execute("SELECT * FROM enquiries WHERE id = ?", (enquiry_id,)).fetchone()
    if not row:
        raise ApiError("Enquiry not found.", 404)
    if row["user_id"] != g.current_actor["id"]:
        raise ApiError("You do not have permission to cancel this enquiry.", 403)
    if row["status"] not in ("pending", "contacted"):
        raise ApiError(
            "Only pending or contacted enquiries can be cancelled here. Confirmed bookings must be cancelled through the administrator.",
            400,
        )

    with transaction(db):
        db.execute(
            "UPDATE enquiries SET status = 'cancelled', updated_at = ? WHERE id = ?",
            (now_ist(), enquiry_id),
        )
        updated = db.execute(
            """
            SELECT e.*, h.hall_name, o.owner_name, o.phone AS owner_phone, o.business_name
            FROM enquiries e
            JOIN halls h ON h.id = e.hall_id
            JOIN hall_owners o ON o.id = h.owner_id
            WHERE e.id = ?
            """,
            (enquiry_id,),
        ).fetchone()
    return success_response("Enquiry cancelled successfully.", {"enquiry": _serialize_enquiry(updated, True)})


# ----------------- Administrator Enquiry Endpoints -----------------

@enquiry_bp.get("/api/admin/enquiries")
@admin_required
def admin_list_enquiries():
    db = get_db()
    args = request.args
    search = (args.get("search") or "").strip()
    hall_id = args.get("hall_id")
    status = (args.get("status") or "").strip().lower()
    date_filter = (args.get("date") or "").strip()

    where = ["1=1"]
    params: list = []
    if search:
        like = f"%{search}%"
        where.append("(e.enquiry_reference LIKE ? OR e.customer_name LIKE ? OR e.customer_phone LIKE ? OR h.hall_name LIKE ?)")
        params.extend([like, like, like, like])
    if hall_id not in (None, ""):
        where.append("e.hall_id = ?")
        params.append(validate_int(hall_id, "Hall ID", 1))
    if status:
        where.append("e.status = ?")
        params.append(status)
    if date_filter:
        where.append("substr(e.preferred_start_date, 1, 10) <= ? AND substr(e.preferred_end_date, 1, 10) >= ?")
        params.extend([date_filter, date_filter])

    rows = db.execute(
        f"""
        SELECT e.*, h.hall_name, o.owner_name, o.phone AS owner_phone, o.business_name
        FROM enquiries e
        JOIN halls h ON h.id = e.hall_id
        JOIN hall_owners o ON o.id = h.owner_id
        WHERE {' AND '.join(where)}
        ORDER BY e.created_at DESC, e.id DESC
        """,
        params,
    ).fetchall()
    return success_response(
        "Enquiries fetched.",
        {"enquiries": [_serialize_enquiry(r, include_owner=True) for r in rows]},
    )


@enquiry_bp.get("/api/admin/enquiries/<int:enquiry_id>")
@admin_required
def admin_get_enquiry(enquiry_id: int):
    db = get_db()
    row = db.execute(
        """
        SELECT e.*, h.hall_name, o.owner_name, o.phone AS owner_phone, o.business_name
        FROM enquiries e
        JOIN halls h ON h.id = e.hall_id
        JOIN hall_owners o ON o.id = h.owner_id
        WHERE e.id = ?
        """,
        (enquiry_id,),
    ).fetchone()
    if not row:
        raise ApiError("Enquiry not found.", 404)
    return success_response("Enquiry details fetched.", {"enquiry": _serialize_enquiry(row, include_owner=True)})


@enquiry_bp.patch("/api/admin/enquiries/<int:enquiry_id>/contacted")
@admin_required
def admin_mark_contacted(enquiry_id: int):
    db = get_db()
    row = db.execute("SELECT * FROM enquiries WHERE id = ?", (enquiry_id,)).fetchone()
    if not row:
        raise ApiError("Enquiry not found.", 404)
    if row["status"] in ("confirmed", "rejected", "cancelled"):
        raise ApiError(f"Cannot mark a {row['status']} enquiry as contacted.", 400)

    data = request.get_json(silent=True) or {}
    note = optional_str(data.get("admin_response") or data.get("adminResponse"), 1000)
    with transaction(db):
        db.execute(
            """
            UPDATE enquiries
            SET status = 'contacted',
                admin_response = CASE WHEN ? != '' THEN ? ELSE admin_response END,
                updated_at = ?
            WHERE id = ?
            """,
            (note, note, now_ist(), enquiry_id),
        )
        updated = db.execute(
            """
            SELECT e.*, h.hall_name, o.owner_name, o.phone AS owner_phone, o.business_name
            FROM enquiries e JOIN halls h ON h.id = e.hall_id JOIN hall_owners o ON o.id = h.owner_id
            WHERE e.id = ?
            """,
            (enquiry_id,),
        ).fetchone()
    return success_response("Enquiry marked as contacted.", {"enquiry": _serialize_enquiry(updated, True)})


@enquiry_bp.patch("/api/admin/enquiries/<int:enquiry_id>/reject")
@admin_required
def admin_reject_enquiry(enquiry_id: int):
    db = get_db()
    row = db.execute("SELECT * FROM enquiries WHERE id = ?", (enquiry_id,)).fetchone()
    if not row:
        raise ApiError("Enquiry not found.", 404)
    if row["status"] in ("confirmed", "cancelled"):
        raise ApiError(f"Cannot reject a {row['status']} enquiry.", 400)

    data = request.get_json(silent=True) or {}
    reason = require_str(
        data.get("rejection_reason") or data.get("admin_response") or data.get("adminResponse"),
        "Rejection reason",
        3,
        1000,
    )
    with transaction(db):
        db.execute(
            """
            UPDATE enquiries
            SET status = 'rejected', rejection_reason = ?, admin_response = ?, updated_at = ?
            WHERE id = ?
            """,
            (reason, reason, now_ist(), enquiry_id),
        )
        updated = db.execute(
            """
            SELECT e.*, h.hall_name, o.owner_name, o.phone AS owner_phone, o.business_name
            FROM enquiries e JOIN halls h ON h.id = e.hall_id JOIN hall_owners o ON o.id = h.owner_id
            WHERE e.id = ?
            """,
            (enquiry_id,),
        ).fetchone()
    return success_response("Enquiry rejected.", {"enquiry": _serialize_enquiry(updated, True)})


@enquiry_bp.patch("/api/admin/enquiries/<int:enquiry_id>/cancel")
@admin_required
def admin_cancel_enquiry(enquiry_id: int):
    db = get_db()
    row = db.execute("SELECT * FROM enquiries WHERE id = ?", (enquiry_id,)).fetchone()
    if not row:
        raise ApiError("Enquiry not found.", 404)
    data = request.get_json(silent=True) or {}
    note = optional_str(data.get("admin_response") or data.get("adminResponse"), 1000)
    now = now_ist()
    with transaction(db):
        db.execute(
            """
            UPDATE enquiries
            SET status = 'cancelled',
                admin_response = CASE WHEN ? != '' THEN ? ELSE admin_response END,
                updated_at = ?
            WHERE id = ?
            """,
            (note, note, now, enquiry_id),
        )
        db.execute(
            "UPDATE bookings SET status = 'cancelled', updated_at = ? WHERE enquiry_id = ? AND status = 'confirmed'",
            (now, enquiry_id),
        )
        updated = db.execute(
            """
            SELECT e.*, h.hall_name, o.owner_name, o.phone AS owner_phone, o.business_name
            FROM enquiries e JOIN halls h ON h.id = e.hall_id JOIN hall_owners o ON o.id = h.owner_id
            WHERE e.id = ?
            """,
            (enquiry_id,),
        ).fetchone()
    return success_response("Enquiry cancelled.", {"enquiry": _serialize_enquiry(updated, True)})


@enquiry_bp.patch("/api/admin/enquiries/<int:enquiry_id>/response")
@admin_required
def admin_update_response(enquiry_id: int):
    db = get_db()
    row = db.execute("SELECT * FROM enquiries WHERE id = ?", (enquiry_id,)).fetchone()
    if not row:
        raise ApiError("Enquiry not found.", 404)
    data = request.get_json(silent=True) or {}
    note = require_str(data.get("admin_response") or data.get("adminResponse"), "Administrator response", 1, 1000)
    with transaction(db):
        db.execute(
            "UPDATE enquiries SET admin_response = ?, updated_at = ? WHERE id = ?",
            (note, now_ist(), enquiry_id),
        )
        updated = db.execute(
            """
            SELECT e.*, h.hall_name, o.owner_name, o.phone AS owner_phone, o.business_name
            FROM enquiries e JOIN halls h ON h.id = e.hall_id JOIN hall_owners o ON o.id = h.owner_id
            WHERE e.id = ?
            """,
            (enquiry_id,),
        ).fetchone()
    return success_response("Administrator response updated.", {"enquiry": _serialize_enquiry(updated, True)})


@enquiry_bp.post("/api/admin/enquiries/<int:enquiry_id>/confirm")
@admin_required
def admin_confirm_enquiry(enquiry_id: int):
    data = request.get_json(silent=True) or {}
    booking = confirm_enquiry_to_booking(get_db(), enquiry_id, data)
    return success_response(
        "Enquiry confirmed and booking recorded successfully.",
        {"booking": booking},
        201,
    )
