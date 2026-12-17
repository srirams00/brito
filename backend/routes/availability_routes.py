"""Administrator availability calendar and blocked date management routes."""

from flask import Blueprint, request

from database import get_db
from services.availability_service import (
    block_hall_period,
    get_hall_availability,
    unblock_hall_period,
)
from utils.decorators import admin_required
from utils.responses import ApiError, success_response
from utils.validators import require_str, validate_int

availability_bp = Blueprint("availability", __name__, url_prefix="/api/admin/availability")


@availability_bp.get("")
@admin_required
def admin_get_availability():
    db = get_db()
    hall_id_raw = request.args.get("hall_id")
    if hall_id_raw:
        hall_id = validate_int(hall_id_raw, "Hall ID", 1)
    else:
        first_hall = db.execute("SELECT id FROM halls ORDER BY id ASC LIMIT 1").fetchone()
        if not first_hall:
            raise ApiError("No marriage halls exist yet.", 404)
        hall_id = first_hall["id"]
    data = get_hall_availability(db, hall_id, include_admin_details=True)
    return success_response("Administrator availability data fetched.", data)


@availability_bp.post("/block")
@admin_required
def admin_block_dates():
    data = request.get_json(silent=True) or {}
    hall_id = validate_int(data.get("hall_id") or data.get("hallId"), "Hall ID", 1)
    start_str = data.get("start_datetime") or data.get("start")
    end_str = data.get("end_datetime") or data.get("end")
    reason = require_str(data.get("reason"), "Block reason", 2, 500)
    block = block_hall_period(get_db(), hall_id, start_str, end_str, reason)
    return success_response("Hall period blocked successfully.", {"block": block}, 201)


@availability_bp.delete("/block/<int:block_id>")
@admin_required
def admin_unblock_dates(block_id: int):
    unblock_hall_period(get_db(), block_id)
    return success_response("Blocked period removed.", {})
