"""Administrator booking management routes (enquiry confirmations & manual offline bookings)."""

from flask import Blueprint, request

from database import get_db
from services.booking_service import (
    create_manual_booking,
    serialize_booking,
    transition_booking_status,
    update_booking,
)
from utils.decorators import admin_required
from utils.responses import ApiError, success_response
from utils.validators import validate_int

booking_bp = Blueprint("bookings", __name__, url_prefix="/api/admin/bookings")


@booking_bp.get("")
@admin_required
def list_bookings():
    db = get_db()
    args = request.args
    hall_id = args.get("hall_id")
    status = (args.get("status") or "").strip().lower()
    source = (args.get("source") or "").strip().lower()
    search = (args.get("search") or "").strip()

    where = ["1=1"]
    params: list = []
    if hall_id not in (None, ""):
        where.append("b.hall_id = ?")
        params.append(validate_int(hall_id, "Hall ID", 1))
    if status:
        where.append("b.status = ?")
        params.append(status)
    if source in ("enquiry", "manual"):
        where.append("b.booking_source = ?")
        params.append(source)
    if search:
        like = f"%{search}%"
        where.append("(b.booking_reference LIKE ? OR b.customer_name LIKE ? OR b.customer_phone LIKE ? OR h.hall_name LIKE ?)")
        params.extend([like, like, like, like])

    rows = db.execute(
        f"""
        SELECT b.*, h.hall_name
        FROM bookings b
        JOIN halls h ON h.id = b.hall_id
        WHERE {' AND '.join(where)}
        ORDER BY b.start_datetime ASC
        """,
        params,
    ).fetchall()
    return success_response("Bookings fetched.", {"bookings": [serialize_booking(r) for r in rows]})


@booking_bp.post("/manual")
@admin_required
def add_manual_booking():
    data = request.get_json(silent=True) or {}
    booking = create_manual_booking(get_db(), data)
    return success_response("Offline booking recorded successfully.", {"booking": booking}, 201)


@booking_bp.get("/<int:booking_id>")
@admin_required
def get_booking(booking_id: int):
    row = get_db().execute(
        "SELECT b.*, h.hall_name FROM bookings b JOIN halls h ON h.id = b.hall_id WHERE b.id = ?",
        (booking_id,),
    ).fetchone()
    if not row:
        raise ApiError("Booking not found.", 404)
    return success_response("Booking details fetched.", {"booking": serialize_booking(row)})


@booking_bp.put("/<int:booking_id>")
@admin_required
def edit_booking(booking_id: int):
    data = request.get_json(silent=True) or {}
    booking = update_booking(get_db(), booking_id, data)
    return success_response("Booking updated successfully.", {"booking": booking})


@booking_bp.patch("/<int:booking_id>/cancel")
@admin_required
def cancel_booking(booking_id: int):
    booking = transition_booking_status(get_db(), booking_id, "cancelled")
    return success_response("Booking cancelled and availability released.", {"booking": booking})


@booking_bp.patch("/<int:booking_id>/complete")
@admin_required
def complete_booking(booking_id: int):
    booking = transition_booking_status(get_db(), booking_id, "completed")
    return success_response("Booking marked as completed.", {"booking": booking})
