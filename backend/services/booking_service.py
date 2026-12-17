"""Transactional enquiry confirmation and manual booking management service."""

import uuid

from database import immediate_transaction, now_ist
from services.availability_service import ensure_hall_bookable
from utils.responses import ApiError
from utils.validators import (
    from_paise,
    optional_str,
    require_str,
    to_paise,
    validate_event_type,
    validate_int,
    validate_optional_email,
    validate_period,
    validate_phone,
)


def _new_booking_reference(prefix: str = "BK") -> str:
    year = now_ist()[:4]
    suffix = uuid.uuid4().hex[:6].upper()
    return f"{prefix}-{year}-{suffix}"


def serialize_booking(row) -> dict:
    return {
        "id": row["id"],
        "reference": row["booking_reference"],
        "booking_reference": row["booking_reference"],
        "enquiry_id": row["enquiry_id"],
        "user_id": row["user_id"],
        "hall_id": row["hall_id"],
        "hall_name": row["hall_name"] if "hall_name" in row.keys() else "",
        "customer_name": row["customer_name"],
        "name": row["customer_name"],
        "customer_phone": row["customer_phone"],
        "phone": row["customer_phone"],
        "customer_email": row["customer_email"],
        "email": row["customer_email"],
        "event_type": row["event_type"],
        "start_datetime": row["start_datetime"],
        "start": row["start_datetime"],
        "end_datetime": row["end_datetime"],
        "end": row["end_datetime"],
        "guest_count": row["guest_count"],
        "guests": row["guest_count"],
        "rental_amount": from_paise(row["rental_amount"]),
        "booking_source": row["booking_source"],
        "source": "Offline / Manual" if row["booking_source"] == "manual" else "Enquiry Confirmation",
        "status": row["status"],
        "notes": row["notes"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def confirm_enquiry_to_booking(db, enquiry_id: int, data: dict) -> dict:
    """Confirm an enquiry and create its confirmed booking inside one BEGIN IMMEDIATE transaction."""
    admin_response = optional_str(data.get("admin_response") or data.get("adminResponse"), 1000)
    notes = optional_str(data.get("notes"), 2000)

    with immediate_transaction(db):
        enquiry = db.execute("SELECT * FROM enquiries WHERE id = ?", (enquiry_id,)).fetchone()
        if not enquiry:
            raise ApiError("Enquiry not found.", 404)
        if enquiry["status"] in ("rejected", "cancelled"):
            raise ApiError(f"Cannot confirm a {enquiry['status']} enquiry.", 400)

        existing_booking = db.execute(
            "SELECT id, booking_reference FROM bookings WHERE enquiry_id = ?",
            (enquiry_id,),
        ).fetchone()
        if existing_booking or enquiry["status"] == "confirmed":
            raise ApiError("A booking has already been confirmed for this enquiry.", 409)

        start_input = data.get("start_datetime") or data.get("start") or enquiry["preferred_start_date"]
        end_input = data.get("end_datetime") or data.get("end") or enquiry["preferred_end_date"]
        start_dt, end_dt = validate_period(start_input, end_input, require_future=False)

        hall = ensure_hall_bookable(
            db,
            enquiry["hall_id"],
            start_dt,
            end_dt,
            guest_count=enquiry["guest_count"],
        )

        rental_paise = (
            to_paise(data.get("rental_amount"), "Rental amount", allow_zero=True)
            if data.get("rental_amount") not in (None, "")
            else hall["rental_price"]
        )

        now = now_ist()
        ref = _new_booking_reference("BK")
        cursor = db.execute(
            """
            INSERT INTO bookings (
                booking_reference, enquiry_id, user_id, hall_id,
                customer_name, customer_phone, customer_email, event_type,
                start_datetime, end_datetime, guest_count, rental_amount,
                booking_source, status, notes, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'enquiry', 'confirmed', ?, ?, ?)
            """,
            (
                ref,
                enquiry["id"],
                enquiry["user_id"],
                enquiry["hall_id"],
                enquiry["customer_name"],
                enquiry["customer_phone"],
                enquiry["customer_email"],
                enquiry["event_type"],
                start_dt,
                end_dt,
                enquiry["guest_count"],
                rental_paise,
                notes or admin_response or enquiry["additional_requirements"],
                now,
                now,
            ),
        )

        db.execute(
            """
            UPDATE enquiries
            SET status = 'confirmed',
                admin_response = CASE WHEN ? != '' THEN ? ELSE admin_response END,
                updated_at = ?
            WHERE id = ?
            """,
            (admin_response, admin_response, now, enquiry["id"]),
        )

        booking = db.execute(
            """
            SELECT b.*, h.hall_name
            FROM bookings b
            JOIN halls h ON h.id = b.hall_id
            WHERE b.id = ?
            """,
            (cursor.lastrowid,),
        ).fetchone()

    return serialize_booking(booking)


def create_manual_booking(db, data: dict) -> dict:
    """Record an offline confirmed booking reported by a hall owner."""
    hall_id = validate_int(data.get("hall_id") or data.get("hallId"), "Hall", 1)
    customer_name = require_str(data.get("customer_name") or data.get("name"), "Customer name", 2, 120)
    customer_phone = validate_phone(data.get("customer_phone") or data.get("phone"), "Customer phone")
    customer_email = validate_optional_email(data.get("customer_email") or data.get("email"))
    event_type = validate_event_type(data.get("event_type") or data.get("eventType"))
    start_dt, end_dt = validate_period(
        data.get("start_datetime") or data.get("start"),
        data.get("end_datetime") or data.get("end"),
        require_future=False,
    )
    guest_count = validate_int(data.get("guest_count") or data.get("guests"), "Guest count", 1)
    notes = optional_str(data.get("notes"), 2000)

    with immediate_transaction(db):
        hall = ensure_hall_bookable(db, hall_id, start_dt, end_dt, guest_count=guest_count)
        rental_paise = (
            to_paise(data.get("rental_amount"), "Rental amount", allow_zero=True)
            if data.get("rental_amount") not in (None, "")
            else hall["rental_price"]
        )
        now = now_ist()
        ref = _new_booking_reference("BK")
        cursor = db.execute(
            """
            INSERT INTO bookings (
                booking_reference, enquiry_id, user_id, hall_id,
                customer_name, customer_phone, customer_email, event_type,
                start_datetime, end_datetime, guest_count, rental_amount,
                booking_source, status, notes, created_at, updated_at
            )
            VALUES (?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', 'confirmed', ?, ?, ?)
            """,
            (
                ref,
                hall_id,
                customer_name,
                customer_phone,
                customer_email,
                event_type,
                start_dt,
                end_dt,
                guest_count,
                rental_paise,
                notes,
                now,
                now,
            ),
        )
        booking = db.execute(
            """
            SELECT b.*, h.hall_name
            FROM bookings b
            JOIN halls h ON h.id = b.hall_id
            WHERE b.id = ?
            """,
            (cursor.lastrowid,),
        ).fetchone()
    return serialize_booking(booking)


def update_booking(db, booking_id: int, data: dict) -> dict:
    """Update an existing confirmed booking after re-validating availability."""
    with immediate_transaction(db):
        existing = db.execute("SELECT * FROM bookings WHERE id = ?", (booking_id,)).fetchone()
        if not existing:
            raise ApiError("Booking not found.", 404)
        if existing["status"] == "cancelled":
            raise ApiError("Cancelled bookings cannot be modified.", 400)

        hall_id = validate_int(data.get("hall_id") or existing["hall_id"], "Hall", 1)
        customer_name = require_str(data.get("customer_name") or data.get("name") or existing["customer_name"], "Customer name", 2, 120)
        customer_phone = validate_phone(data.get("customer_phone") or data.get("phone") or existing["customer_phone"], "Customer phone")
        customer_email = validate_optional_email(
            data["customer_email"] if "customer_email" in data else existing["customer_email"]
        )
        event_type = validate_event_type(data.get("event_type") or existing["event_type"])
        start_dt, end_dt = validate_period(
            data.get("start_datetime") or existing["start_datetime"],
            data.get("end_datetime") or existing["end_datetime"],
            require_future=False,
        )
        guest_count = validate_int(data.get("guest_count") or existing["guest_count"], "Guest count", 1)
        notes = optional_str(data.get("notes") if "notes" in data else existing["notes"], 2000)

        ensure_hall_bookable(
            db,
            hall_id,
            start_dt,
            end_dt,
            guest_count=guest_count,
            exclude_booking_id=booking_id,
        )
        rental_paise = (
            to_paise(data.get("rental_amount"), "Rental amount", allow_zero=True)
            if data.get("rental_amount") not in (None, "")
            else existing["rental_amount"]
        )

        db.execute(
            """
            UPDATE bookings
            SET hall_id = ?, customer_name = ?, customer_phone = ?, customer_email = ?,
                event_type = ?, start_datetime = ?, end_datetime = ?, guest_count = ?,
                rental_amount = ?, notes = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                hall_id,
                customer_name,
                customer_phone,
                customer_email,
                event_type,
                start_dt,
                end_dt,
                guest_count,
                rental_paise,
                notes,
                now_ist(),
                booking_id,
            ),
        )
        booking = db.execute(
            """
            SELECT b.*, h.hall_name
            FROM bookings b
            JOIN halls h ON h.id = b.hall_id
            WHERE b.id = ?
            """,
            (booking_id,),
        ).fetchone()
    return serialize_booking(booking)


def transition_booking_status(db, booking_id: int, next_status: str) -> dict:
    with immediate_transaction(db):
        existing = db.execute("SELECT * FROM bookings WHERE id = ?", (booking_id,)).fetchone()
        if not existing:
            raise ApiError("Booking not found.", 404)
        if next_status == "cancelled" and existing["status"] == "cancelled":
            raise ApiError("Booking is already cancelled.", 400)
        if next_status == "completed" and existing["status"] != "confirmed":
            raise ApiError("Only confirmed bookings can be marked completed.", 400)

        now = now_ist()
        db.execute(
            "UPDATE bookings SET status = ?, updated_at = ? WHERE id = ?",
            (next_status, now, booking_id),
        )
        if next_status == "cancelled" and existing["enquiry_id"] is not None:
            db.execute(
                "UPDATE enquiries SET status = 'cancelled', updated_at = ? WHERE id = ?",
                (now, existing["enquiry_id"]),
            )
        booking = db.execute(
            """
            SELECT b.*, h.hall_name
            FROM bookings b
            JOIN halls h ON h.id = b.hall_id
            WHERE b.id = ?
            """,
            (booking_id,),
        ).fetchone()
    return serialize_booking(booking)
