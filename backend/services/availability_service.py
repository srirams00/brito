"""Reusable availability validation and double-booking prevention service."""

from datetime import datetime, timedelta

from config import IST
from database import immediate_transaction, now_ist
from utils.responses import ApiError
from utils.validators import validate_period


def periods_overlap(start_a: str, end_a: str, start_b: str, end_b: str) -> bool:
    """Half-open interval overlap check: existing_start < requested_end AND existing_end > requested_start."""
    return start_a < end_b and end_a > start_b


def ensure_hall_bookable(
    db,
    hall_id: int,
    start_dt: str,
    end_dt: str,
    guest_count: int | None = None,
    exclude_booking_id: int | None = None,
    check_blocks: bool = True,
) -> dict:
    """Validate hall active status, guest capacity, confirmed/completed bookings, and blocked periods."""
    hall = db.execute("SELECT * FROM halls WHERE id = ?", (hall_id,)).fetchone()
    if not hall:
        raise ApiError("Marriage hall not found.", 404)
    if not hall["is_active"]:
        raise ApiError("This marriage hall is currently inactive.", 400)
    if guest_count is not None and guest_count > hall["seating_capacity"]:
        raise ApiError(
            f"Guest count ({guest_count}) exceeds hall seating capacity of {hall['seating_capacity']}.",
            400,
        )

    booking_conflict = db.execute(
        """
        SELECT id, booking_reference, start_datetime, end_datetime, status
        FROM bookings
        WHERE hall_id = ?
          AND status IN ('confirmed', 'completed')
          AND (? IS NULL OR id != ?)
          AND start_datetime < ?
          AND end_datetime > ?
        LIMIT 1
        """,
        (hall_id, exclude_booking_id, exclude_booking_id, end_dt, start_dt),
    ).fetchone()
    if booking_conflict:
        raise ApiError(
            f"The selected hall is unavailable from {booking_conflict['start_datetime']} to {booking_conflict['end_datetime']} (overlaps booking {booking_conflict['booking_reference']}).",
            409,
        )

    if check_blocks:
        block_conflict = db.execute(
            """
            SELECT id, start_datetime, end_datetime, reason
            FROM blocked_dates
            WHERE hall_id = ?
              AND start_datetime < ?
              AND end_datetime > ?
            LIMIT 1
            """,
            (hall_id, end_dt, start_dt),
        ).fetchone()
        if block_conflict:
            raise ApiError(
                f"The selected hall is blocked from {block_conflict['start_datetime']} to {block_conflict['end_datetime']}.",
                409,
            )

    return dict(hall)


def has_open_time_on_range(db, hall_id: int, start_date: str, end_date: str | None = None) -> bool:
    """Return True if the hall has at least one non-occupied slot within the requested date range."""
    range_start = f"{start_date}T00:00"
    final_day = end_date or start_date
    end_dt_obj = datetime.strptime(final_day, "%Y-%m-%d") + timedelta(days=1)
    range_end = end_dt_obj.strftime("%Y-%m-%dT00:00")

    bookings = db.execute(
        """
        SELECT start_datetime, end_datetime
        FROM bookings
        WHERE hall_id = ? AND status IN ('confirmed', 'completed')
          AND start_datetime < ? AND end_datetime > ?
        """,
        (hall_id, range_end, range_start),
    ).fetchall()
    blocks = db.execute(
        """
        SELECT start_datetime, end_datetime
        FROM blocked_dates
        WHERE hall_id = ? AND start_datetime < ? AND end_datetime > ?
        """,
        (hall_id, range_end, range_start),
    ).fetchall()

    occupied = sorted(
        [(r["start_datetime"], r["end_datetime"]) for r in bookings]
        + [(r["start_datetime"], r["end_datetime"]) for r in blocks],
        key=lambda span: span[0],
    )
    free_from = range_start
    for span_start, span_end in occupied:
        if span_start > free_from:
            return True
        if span_end > free_from:
            free_from = span_end
    return free_from < range_end


def get_hall_availability(db, hall_id: int, include_admin_details: bool = False) -> dict:
    """Return booked periods, blocked periods, and open-date summary without customer PII."""
    hall = db.execute("SELECT id, hall_name, is_active, updated_at FROM halls WHERE id = ?", (hall_id,)).fetchone()
    if not hall:
        raise ApiError("Marriage hall not found.", 404)
    if not hall["is_active"] and not include_admin_details:
        raise ApiError("Marriage hall is currently inactive.", 404)

    bookings = db.execute(
        """
        SELECT id, booking_reference, start_datetime, end_datetime, status, event_type
        FROM bookings
        WHERE hall_id = ? AND status IN ('confirmed', 'completed')
        ORDER BY start_datetime ASC
        """,
        (hall_id,),
    ).fetchall()

    blocks = db.execute(
        """
        SELECT id, start_datetime, end_datetime, reason, updated_at
        FROM blocked_dates
        WHERE hall_id = ?
        ORDER BY start_datetime ASC
        """,
        (hall_id,),
    ).fetchall()

    today_str = datetime.now(IST).strftime("%Y-%m-%d")
    available_dates_sample = []
    for offset in range(0, 30):
        day = (datetime.now(IST) + timedelta(days=offset)).strftime("%Y-%m-%d")
        if has_open_time_on_range(db, hall_id, day):
            available_dates_sample.append(day)

    last_updated_candidates = [hall["updated_at"]] + [b["updated_at"] for b in blocks]
    last_updated = max(last_updated_candidates) if last_updated_candidates else now_ist()

    return {
        "hall_id": hall_id,
        "hall_name": hall["hall_name"],
        "timezone": "Asia/Kolkata",
        "last_updated": last_updated,
        "notice": "Availability is based on information recorded by the administrator and must be confirmed directly with the hall owner.",
        "available_dates_next_30_days": available_dates_sample,
        "bookings": [
            {
                "id": row["id"] if include_admin_details else None,
                "reference": row["booking_reference"] if include_admin_details else None,
                "hall_id": hall_id,
                "start": row["start_datetime"],
                "end": row["end_datetime"],
                "status": row["status"],
            }
            for row in bookings
        ],
        "blocks": [
            {
                "id": row["id"],
                "hall_id": hall_id,
                "start": row["start_datetime"],
                "end": row["end_datetime"],
                "reason": row["reason"] if include_admin_details else "Marked unavailable by administrator",
            }
            for row in blocks
        ],
    }


def block_hall_period(db, hall_id: int, start_str: str, end_str: str, reason: str) -> dict:
    """Create a blocked period inside a BEGIN IMMEDIATE transaction after conflict checks."""
    start_dt, end_dt = validate_period(start_str, end_str, require_future=False)
    now = now_ist()
    with immediate_transaction(db):
        hall = db.execute("SELECT id FROM halls WHERE id = ?", (hall_id,)).fetchone()
        if not hall:
            raise ApiError("Marriage hall not found.", 404)

        booking_conflict = db.execute(
            """
            SELECT booking_reference, start_datetime, end_datetime
            FROM bookings
            WHERE hall_id = ? AND status IN ('confirmed', 'completed')
              AND start_datetime < ? AND end_datetime > ?
            LIMIT 1
            """,
            (hall_id, end_dt, start_dt),
        ).fetchone()
        if booking_conflict:
            raise ApiError(
                f"Cannot block this period because it overlaps confirmed booking {booking_conflict['booking_reference']}.",
                409,
            )

        cursor = db.execute(
            """
            INSERT INTO blocked_dates (hall_id, start_datetime, end_datetime, reason, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (hall_id, start_dt, end_dt, reason, now, now),
        )
        row = db.execute("SELECT * FROM blocked_dates WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return {
        "id": row["id"],
        "hall_id": row["hall_id"],
        "start": row["start_datetime"],
        "end": row["end_datetime"],
        "reason": row["reason"],
    }


def unblock_hall_period(db, block_id: int) -> None:
    with immediate_transaction(db):
        row = db.execute("SELECT id FROM blocked_dates WHERE id = ?", (block_id,)).fetchone()
        if not row:
            raise ApiError("Blocked period not found.", 404)
        db.execute("DELETE FROM blocked_dates WHERE id = ?", (block_id,))
