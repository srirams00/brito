"""SQLite-backed dashboard routes for Central Administrator and Customer workspaces."""

from datetime import datetime
from flask import Blueprint, g

from config import IST
from database import get_db, now_ist
from routes.enquiry_routes import _serialize_enquiry
from routes.hall_routes import _base_hall_select, serialize_hall
from services.booking_service import serialize_booking
from utils.decorators import admin_required, customer_required
from utils.responses import success_response

dashboard_bp = Blueprint("dashboards", __name__)


def _monthly_enquiry_series(db, months: int = 12) -> list[dict]:
    now = datetime.now(IST)
    series = []
    by_key = {}
    for offset in range(months - 1, -1, -1):
        year = now.year
        month = now.month - offset
        while month <= 0:
            month += 12
            year -= 1
        key = f"{year:04d}-{month:02d}"
        label = datetime(year, month, 1).strftime("%b %y")
        entry = {"month": key, "label": label, "count": 0, "confirmed": 0}
        series.append(entry)
        by_key[key] = entry

    rows = db.execute(
        """
        SELECT substr(created_at, 1, 7) AS ym,
               COUNT(*) AS total,
               SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed
        FROM enquiries
        GROUP BY ym
        """
    ).fetchall()
    for r in rows:
        if r["ym"] in by_key:
            by_key[r["ym"]]["count"] = int(r["total"] or 0)
            by_key[r["ym"]]["confirmed"] = int(r["confirmed"] or 0)
    return series


@dashboard_bp.get("/api/admin/dashboard")
@admin_required
def admin_dashboard():
    db = get_db()
    now_str = now_ist()[:16]

    hall_counts = db.execute(
        """
        SELECT COUNT(*) AS total,
               SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active,
               SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END) AS inactive
        FROM halls
        """
    ).fetchone()
    owner_count = db.execute("SELECT COUNT(*) AS cnt FROM hall_owners").fetchone()["cnt"]
    customer_count = db.execute("SELECT COUNT(*) AS cnt FROM users").fetchone()["cnt"]
    unread_messages = db.execute(
        "SELECT COUNT(*) AS cnt FROM contact_messages WHERE status = 'unread'"
    ).fetchone()["cnt"]

    enquiry_counts_row = db.execute(
        """
        SELECT COUNT(*) AS total,
               SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
               SUM(CASE WHEN status = 'contacted' THEN 1 ELSE 0 END) AS contacted,
               SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed,
               SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected,
               SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled
        FROM enquiries
        """
    ).fetchone()

    upcoming_rows = db.execute(
        """
        SELECT b.*, h.hall_name
        FROM bookings b
        JOIN halls h ON h.id = b.hall_id
        WHERE b.status = 'confirmed' AND b.end_datetime >= ?
        ORDER BY b.start_datetime ASC
        LIMIT 8
        """,
        (now_str,),
    ).fetchall()

    recent_enquiry_rows = db.execute(
        """
        SELECT e.*, h.hall_name, o.owner_name, o.phone AS owner_phone, o.business_name
        FROM enquiries e
        JOIN halls h ON h.id = e.hall_id
        JOIN hall_owners o ON o.id = h.owner_id
        ORDER BY e.created_at DESC, e.id DESC
        LIMIT 6
        """
    ).fetchall()

    recent_hall_rows = db.execute(
        f"{_base_hall_select()} ORDER BY h.created_at DESC, h.id DESC LIMIT 5"
    ).fetchall()

    return success_response(
        "Administrator dashboard loaded.",
        {
            "stats": {
                "total_halls": int(hall_counts["total"] or 0),
                "active_halls": int(hall_counts["active"] or 0),
                "inactive_halls": int(hall_counts["inactive"] or 0),
                "total_owners": int(owner_count or 0),
                "total_customers": int(customer_count or 0),
                "unread_messages": int(unread_messages or 0),
                "total_enquiries": int(enquiry_counts_row["total"] or 0),
                "pending_enquiries": int(enquiry_counts_row["pending"] or 0),
                "contacted_enquiries": int(enquiry_counts_row["contacted"] or 0),
                "confirmed_enquiries": int(enquiry_counts_row["confirmed"] or 0),
                "rejected_enquiries": int(enquiry_counts_row["rejected"] or 0),
                "cancelled_enquiries": int(enquiry_counts_row["cancelled"] or 0),
                "upcoming_bookings": len(upcoming_rows),
            },
            "upcoming_bookings": [serialize_booking(r) for r in upcoming_rows],
            "recent_enquiries": [_serialize_enquiry(r, include_owner=True) for r in recent_enquiry_rows],
            "recent_halls": [serialize_hall(db, r, include_admin_fields=True) for r in recent_hall_rows],
            "monthly_enquiries": _monthly_enquiry_series(db, 12),
        },
    )


@dashboard_bp.get("/api/user/dashboard")
@customer_required
def customer_dashboard():
    db = get_db()
    user_id = g.current_actor["id"]
    now_str = now_ist()[:16]

    counts = db.execute(
        """
        SELECT COUNT(*) AS total,
               SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
               SUM(CASE WHEN status = 'contacted' THEN 1 ELSE 0 END) AS contacted,
               SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed,
               SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected,
               SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled
        FROM enquiries
        WHERE user_id = ?
        """,
        (user_id,),
    ).fetchone()

    recent_rows = db.execute(
        """
        SELECT e.*, h.hall_name, o.owner_name, o.phone AS owner_phone, o.business_name
        FROM enquiries e
        JOIN halls h ON h.id = e.hall_id
        JOIN hall_owners o ON o.id = h.owner_id
        WHERE e.user_id = ?
        ORDER BY e.created_at DESC, e.id DESC
        LIMIT 8
        """,
        (user_id,),
    ).fetchall()

    upcoming_rows = db.execute(
        """
        SELECT b.*, h.hall_name
        FROM bookings b
        JOIN halls h ON h.id = b.hall_id
        WHERE b.user_id = ? AND b.status = 'confirmed' AND b.end_datetime >= ?
        ORDER BY b.start_datetime ASC
        LIMIT 5
        """,
        (user_id, now_str),
    ).fetchall()

    return success_response(
        "Customer dashboard loaded.",
        {
            "stats": {
                "total_enquiries": int(counts["total"] or 0),
                "pending_enquiries": int(counts["pending"] or 0),
                "contacted_enquiries": int(counts["contacted"] or 0),
                "confirmed_enquiries": int(counts["confirmed"] or 0),
                "rejected_enquiries": int(counts["rejected"] or 0),
                "cancelled_enquiries": int(counts["cancelled"] or 0),
            },
            "recent_enquiries": [_serialize_enquiry(r, include_owner=True) for r in recent_rows],
            "upcoming_events": [serialize_booking(r) for r in upcoming_rows],
        },
    )
