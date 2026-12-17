"""Administrator customer management routes."""

from flask import Blueprint, request

from database import get_db, now_ist, transaction
from routes.enquiry_routes import _serialize_enquiry
from utils.decorators import admin_required
from utils.responses import ApiError, success_response
from utils.validators import validate_int

customer_bp = Blueprint("customers", __name__, url_prefix="/api/admin/customers")


def _serialize_customer_summary(db, row) -> dict:
    counts = db.execute(
        """
        SELECT COUNT(*) AS total,
               SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed
        FROM enquiries
        WHERE user_id = ?
        """,
        (row["id"],),
    ).fetchone()
    return {
        "id": row["id"],
        "full_name": row["full_name"],
        "name": row["full_name"],
        "email": row["email"],
        "phone": row["phone"],
        "address": row["address"],
        "city": row["city"],
        "is_active": bool(row["is_active"]),
        "total_enquiries": int(counts["total"] or 0),
        "confirmed_enquiries": int(counts["confirmed"] or 0),
        "created_at": row["created_at"],
    }


@customer_bp.get("")
@admin_required
def list_customers():
    db = get_db()
    args = request.args
    search = (args.get("search") or "").strip()

    where = ["1=1"]
    params: list = []
    if search:
        like = f"%{search}%"
        where.append("(full_name LIKE ? OR email LIKE ? OR phone LIKE ? OR city LIKE ?)")
        params.extend([like, like, like, like])

    rows = db.execute(
        f"SELECT * FROM users WHERE {' AND '.join(where)} ORDER BY full_name ASC",
        params,
    ).fetchall()
    customers = [_serialize_customer_summary(db, r) for r in rows]

    page_raw = args.get("page")
    per_page_raw = args.get("per_page")
    if page_raw or per_page_raw:
        page = validate_int(page_raw or 1, "Page", 1)
        per_page = validate_int(per_page_raw or 20, "Per page", 1, 100)
        total = len(customers)
        start_idx = (page - 1) * per_page
        return success_response(
            "Customers fetched.",
            {"customers": customers[start_idx : start_idx + per_page], "total": total, "page": page, "per_page": per_page},
        )
    return success_response("Customers fetched.", {"customers": customers, "total": len(customers)})


@customer_bp.get("/<int:customer_id>")
@admin_required
def get_customer(customer_id: int):
    db = get_db()
    row = db.execute("SELECT * FROM users WHERE id = ?", (customer_id,)).fetchone()
    if not row:
        raise ApiError("Customer not found.", 404)
    return success_response("Customer details fetched.", {"customer": _serialize_customer_summary(db, row)})


@customer_bp.get("/<int:customer_id>/enquiries")
@admin_required
def get_customer_enquiries(customer_id: int):
    db = get_db()
    exists = db.execute("SELECT id FROM users WHERE id = ?", (customer_id,)).fetchone()
    if not exists:
        raise ApiError("Customer not found.", 404)
    rows = db.execute(
        """
        SELECT e.*, h.hall_name, o.owner_name, o.phone AS owner_phone, o.business_name
        FROM enquiries e
        JOIN halls h ON h.id = e.hall_id
        JOIN hall_owners o ON o.id = h.owner_id
        WHERE e.user_id = ?
        ORDER BY e.created_at DESC
        """,
        (customer_id,),
    ).fetchall()
    return success_response(
        "Customer enquiries fetched.",
        {"enquiries": [_serialize_enquiry(r, include_owner=True) for r in rows]},
    )


@customer_bp.patch("/<int:customer_id>/status")
@admin_required
def toggle_customer_status(customer_id: int):
    db = get_db()
    row = db.execute("SELECT * FROM users WHERE id = ?", (customer_id,)).fetchone()
    if not row:
        raise ApiError("Customer not found.", 404)
    data = request.get_json(silent=True) or {}
    if "is_active" in data:
        next_active = 1 if str(data["is_active"]).lower() in ("true", "1", "yes") else 0
    else:
        next_active = 0 if row["is_active"] else 1

    with transaction(db):
        db.execute(
            "UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?",
            (next_active, now_ist(), customer_id),
        )
        updated = db.execute("SELECT * FROM users WHERE id = ?", (customer_id,)).fetchone()
    return success_response("Customer account status updated.", {"customer": _serialize_customer_summary(db, updated)})


@customer_bp.delete("/<int:customer_id>")
@admin_required
def delete_customer(customer_id: int):
    db = get_db()
    customer = db.execute("SELECT id FROM users WHERE id = ?", (customer_id,)).fetchone()
    if not customer:
        raise ApiError("Customer not found.", 404)

    has_enquiries = db.execute(
        "SELECT 1 FROM enquiries WHERE user_id = ? LIMIT 1",
        (customer_id,),
    ).fetchone()
    has_bookings = db.execute(
        "SELECT 1 FROM bookings WHERE user_id = ? LIMIT 1",
        (customer_id,),
    ).fetchone()
    if has_enquiries or has_bookings:
        raise ApiError(
            "This customer has associated enquiries or bookings. Deactivate the account instead of deleting.",
            409,
        )

    with transaction(db):
        db.execute("DELETE FROM users WHERE id = ?", (customer_id,))
    return success_response("Customer deleted successfully.", {})
