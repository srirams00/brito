"""SQLite-backed administrator reporting endpoints (non-financial directory & enquiry analytics)."""

from flask import Blueprint, request

from database import get_db, now_ist
from routes.dashboard_routes import _monthly_enquiry_series
from services.booking_service import serialize_booking
from utils.decorators import admin_required
from utils.responses import success_response

report_bp = Blueprint("reports", __name__, url_prefix="/api/admin/reports")


def _date_filter_clause(column: str) -> tuple[str, list]:
    start_date = (request.args.get("start_date") or "").strip()
    end_date = (request.args.get("end_date") or "").strip()
    clauses = []
    params = []
    if start_date:
        clauses.append(f"substr({column}, 1, 10) >= ?")
        params.append(start_date)
    if end_date:
        clauses.append(f"substr({column}, 1, 10) <= ?")
        params.append(end_date)
    return (" AND ".join(clauses) if clauses else "1=1"), params


@report_bp.get("/overview")
@admin_required
def overview_report():
    db = get_db()
    where_enq, params_enq = _date_filter_clause("created_at")

    hall_counts = db.execute(
        """
        SELECT COUNT(*) AS total_halls,
               SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_halls,
               SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END) AS inactive_halls
        FROM halls
        """
    ).fetchone()

    enq_counts = db.execute(
        f"""
        SELECT COUNT(*) AS total_enquiries,
               SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
               SUM(CASE WHEN status = 'contacted' THEN 1 ELSE 0 END) AS contacted,
               SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed,
               SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected,
               SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled
        FROM enquiries
        WHERE {where_enq}
        """,
        params_enq,
    ).fetchone()

    upcoming_count = db.execute(
        "SELECT COUNT(*) AS cnt FROM bookings WHERE status = 'confirmed' AND end_datetime >= ?",
        (now_ist()[:16],),
    ).fetchone()["cnt"]

    return success_response(
        "Overview report generated.",
        {
            "total_halls": int(hall_counts["total_halls"] or 0),
            "active_halls": int(hall_counts["active_halls"] or 0),
            "inactive_halls": int(hall_counts["inactive_halls"] or 0),
            "total_enquiries": int(enq_counts["total_enquiries"] or 0),
            "status_counts": {
                "pending": int(enq_counts["pending"] or 0),
                "contacted": int(enq_counts["contacted"] or 0),
                "confirmed": int(enq_counts["confirmed"] or 0),
                "rejected": int(enq_counts["rejected"] or 0),
                "cancelled": int(enq_counts["cancelled"] or 0),
            },
            "upcoming_events_count": int(upcoming_count or 0),
        },
    )


@report_bp.get("/monthly-enquiries")
@admin_required
def monthly_enquiries_report():
    db = get_db()
    start_date = (request.args.get("start_date") or "").strip()
    end_date = (request.args.get("end_date") or "").strip()
    if start_date or end_date:
        where_enq, params_enq = _date_filter_clause("created_at")
        rows = db.execute(
            f"""
            SELECT substr(created_at, 1, 7) AS month,
                   COUNT(*) AS count,
                   SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed
            FROM enquiries
            WHERE {where_enq}
            GROUP BY month
            ORDER BY month ASC
            """,
            params_enq,
        ).fetchall()
        data = [
            {
                "month": r["month"],
                "label": r["month"],
                "count": int(r["count"] or 0),
                "confirmed": int(r["confirmed"] or 0),
            }
            for r in rows
        ]
    else:
        data = _monthly_enquiry_series(db, 12)
    return success_response("Monthly enquiries report generated.", {"monthly_enquiries": data})


@report_bp.get("/hall-wise")
@admin_required
def hall_wise_report():
    db = get_db()
    where_enq, params_enq = _date_filter_clause("e.created_at")
    rows = db.execute(
        f"""
        SELECT h.id AS hall_id,
               h.hall_name,
               h.city,
               h.is_active,
               COUNT(DISTINCT e.id) AS enquiry_count,
               SUM(CASE WHEN e.status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed_enquiries,
               (SELECT COUNT(*) FROM bookings b WHERE b.hall_id = h.id AND b.status IN ('confirmed', 'completed')) AS booked_events,
               (SELECT COUNT(*) FROM blocked_dates blk WHERE blk.hall_id = h.id) AS blocked_periods
        FROM halls h
        LEFT JOIN enquiries e ON e.hall_id = h.id AND ({where_enq})
        GROUP BY h.id
        ORDER BY enquiry_count DESC, h.hall_name ASC
        """,
        params_enq,
    ).fetchall()
    halls = [
        {
            "hall_id": r["hall_id"],
            "hall_name": r["hall_name"],
            "city": r["city"],
            "active": bool(r["is_active"]),
            "enquiry_count": int(r["enquiry_count"] or 0),
            "confirmed_enquiries": int(r["confirmed_enquiries"] or 0),
            "booked_events": int(r["booked_events"] or 0),
            "blocked_periods": int(r["blocked_periods"] or 0),
        }
        for r in rows
    ]
    return success_response("Hall-wise report generated.", {"halls": halls})


@report_bp.get("/location-wise")
@admin_required
def location_wise_report():
    db = get_db()
    rows = db.execute(
        """
        SELECT city,
               COUNT(*) AS total,
               SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active,
               SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END) AS inactive
        FROM halls
        GROUP BY city
        ORDER BY total DESC, city ASC
        """
    ).fetchall()
    locations = [
        {
            "city": r["city"],
            "total": int(r["total"] or 0),
            "active": int(r["active"] or 0),
            "inactive": int(r["inactive"] or 0),
        }
        for r in rows
    ]
    return success_response("Location-wise report generated.", {"locations": locations})


@report_bp.get("/upcoming-events")
@admin_required
def upcoming_events_report():
    db = get_db()
    now_str = now_ist()[:16]
    where_b, params_b = _date_filter_clause("b.start_datetime")
    rows = db.execute(
        f"""
        SELECT b.*, h.hall_name
        FROM bookings b
        JOIN halls h ON h.id = b.hall_id
        WHERE b.status = 'confirmed' AND b.end_datetime >= ? AND ({where_b})
        ORDER BY b.start_datetime ASC
        """,
        [now_str, *params_b],
    ).fetchall()
    return success_response(
        "Upcoming events report generated.",
        {"upcoming_events": [serialize_booking(r) for r in rows]},
    )
