"""Public hall directory routes and administrator hall & image management routes."""

import json
from flask import Blueprint, request

from database import get_db, now_ist, transaction
from services.availability_service import get_hall_availability, has_open_time_on_range
from services.upload_service import (
    build_image_url,
    delete_stored_image_file,
    validate_and_save_hall_image,
)
from utils.decorators import admin_required
from utils.responses import ApiError, success_response
from utils.validators import (
    from_paise,
    require_str,
    to_paise,
    validate_ac_type,
    validate_facilities,
    validate_int,
    validate_suitable_events,
)

hall_bp = Blueprint("halls", __name__)


def _parse_json_list(raw: str, fallback: list[str] | None = None) -> list[str]:
    try:
        parsed = json.loads(raw or "[]")
        if isinstance(parsed, list):
            return [str(x) for x in parsed]
    except (ValueError, TypeError):
        pass
    return fallback if fallback is not None else []


def _fetch_hall_images(db, hall_id: int) -> list[dict]:
    rows = db.execute(
        """
        SELECT id, hall_id, image_path, alt_text, display_order, created_at
        FROM hall_images
        WHERE hall_id = ?
        ORDER BY display_order ASC, id ASC
        """,
        (hall_id,),
    ).fetchall()
    return [
        {
            "id": r["id"],
            "hall_id": r["hall_id"],
            "image_path": r["image_path"],
            "url": build_image_url(r["image_path"]),
            "alt_text": r["alt_text"],
            "display_order": r["display_order"],
        }
        for r in rows
    ]


def serialize_hall(db, row, include_admin_fields: bool = False) -> dict:
    image_records = _fetch_hall_images(db, row["id"])
    cover_url = build_image_url(row["cover_image"]) if row["cover_image"] else ""
    gallery_urls = [img["url"] for img in image_records]
    if cover_url and cover_url not in gallery_urls:
        gallery_urls.insert(0, cover_url)
    elif not cover_url and gallery_urls:
        cover_url = gallery_urls[0]

    facilities = _parse_json_list(row["facilities"], [])
    suitable_events = _parse_json_list(row["suitable_events"], ["Marriage", "Reception", "Engagement"])
    price_inr = from_paise(row["rental_price"])

    payload = {
        "id": row["id"],
        "owner_id": row["owner_id"],
        "owner_name": row["owner_name"],
        "ownerName": row["owner_name"],
        "business_name": row["business_name"],
        "businessName": row["business_name"],
        "owner_phone": row["owner_phone"],
        "ownerPhone": row["owner_phone"],
        "owner_whatsapp": row["owner_whatsapp"] or row["owner_phone"],
        "ownerWhatsapp": row["owner_whatsapp"] or row["owner_phone"],
        "owner_email": row["owner_email"],
        "ownerEmail": row["owner_email"],
        "hall_name": row["hall_name"],
        "name": row["hall_name"],
        "description": row["description"],
        "address": row["address"],
        "city": row["city"],
        "seating_capacity": row["seating_capacity"],
        "capacity": row["seating_capacity"],
        "dining_capacity": row["dining_capacity"],
        "dining": row["dining_capacity"],
        "ac_type": row["ac_type"],
        "ac": row["ac_type"] == "AC",
        "parking_capacity": row["parking_capacity"],
        "parking": row["parking_capacity"],
        "number_of_rooms": row["number_of_rooms"],
        "rooms": row["number_of_rooms"],
        "rental_price": price_inr,
        "price": price_inr,
        "facilities": facilities,
        "suitable_events": suitable_events,
        "suitableEvents": suitable_events,
        "cover_image": cover_url,
        "images": gallery_urls,
        "image_records": image_records,
        "is_featured": bool(row["is_featured"]),
        "featured": bool(row["is_featured"]),
        "is_active": bool(row["is_active"]),
        "active": bool(row["is_active"]),
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }
    if not include_admin_fields:
        payload.pop("is_active", None)
    return payload


def _base_hall_select() -> str:
    return """
        SELECT h.*,
               o.owner_name,
               o.business_name,
               o.phone AS owner_phone,
               o.whatsapp_number AS owner_whatsapp,
               o.email AS owner_email
        FROM halls h
        JOIN hall_owners o ON o.id = h.owner_id
    """


@hall_bp.get("/api/halls")
def list_public_halls():
    db = get_db()
    args = request.args
    search = (args.get("search") or "").strip()
    city = (args.get("city") or args.get("location") or "").strip()
    min_capacity = args.get("capacity") or args.get("min_capacity")
    min_price = args.get("min_price") or args.get("minPrice")
    max_price = args.get("max_price") or args.get("maxPrice")
    ac_param = args.get("ac") or args.get("ac_type")
    parking_param = args.get("parking")
    start_date = (args.get("start_date") or args.get("date") or "").strip()
    end_date = (args.get("end_date") or "").strip()
    event_type = (args.get("event_type") or args.get("eventType") or "").strip()
    sort = (args.get("sort") or "featured").strip()

    where = ["h.is_active = 1"]
    params: list = []

    if search:
        like = f"%{search}%"
        where.append("(h.hall_name LIKE ? OR h.city LIKE ? OR h.address LIKE ? OR o.business_name LIKE ?)")
        params.extend([like, like, like, like])
    if city:
        where.append("h.city LIKE ?")
        params.append(f"%{city}%")
    if min_capacity not in (None, ""):
        cap_val = validate_int(min_capacity, "Minimum seating capacity", 1)
        where.append("h.seating_capacity >= ?")
        params.append(cap_val)
    if min_price not in (None, ""):
        where.append("h.rental_price >= ?")
        params.append(to_paise(min_price, "Minimum price", allow_zero=True))
    if max_price not in (None, ""):
        where.append("h.rental_price <= ?")
        params.append(to_paise(max_price, "Maximum price", allow_zero=True))
    if ac_param not in (None, ""):
        where.append("h.ac_type = ?")
        params.append(validate_ac_type(ac_param))
    if str(parking_param or "").lower() in ("true", "1", "yes"):
        where.append("h.parking_capacity > 0")

    order_map = {
        "price-asc": "h.rental_price ASC, h.hall_name ASC",
        "price-desc": "h.rental_price DESC, h.hall_name ASC",
        "capacity-desc": "h.seating_capacity DESC, h.hall_name ASC",
        "capacity-asc": "h.seating_capacity ASC, h.hall_name ASC",
        "featured": "h.is_featured DESC, h.hall_name ASC",
    }
    order_clause = order_map.get(sort, order_map["featured"])

    sql = f"{_base_hall_select()} WHERE {' AND '.join(where)} ORDER BY {order_clause}"
    rows = db.execute(sql, params).fetchall()

    halls = []
    for row in rows:
        if event_type:
            events = _parse_json_list(row["suitable_events"], [])
            if not any(ev.lower() == event_type.lower() for ev in events):
                continue
        if start_date:
            if not has_open_time_on_range(db, row["id"], start_date, end_date or start_date):
                continue
        halls.append(serialize_hall(db, row, include_admin_fields=False))

    # Optional pagination when page & per_page are explicitly supplied
    page_raw = args.get("page")
    per_page_raw = args.get("per_page")
    if page_raw or per_page_raw:
        page = validate_int(page_raw or 1, "Page", 1)
        per_page = validate_int(per_page_raw or 12, "Per page", 1, 100)
        total = len(halls)
        start_idx = (page - 1) * per_page
        sliced = halls[start_idx : start_idx + per_page]
        return success_response(
            "Marriage halls fetched successfully.",
            {"halls": sliced, "total": total, "page": page, "per_page": per_page},
        )

    return success_response("Marriage halls fetched successfully.", {"halls": halls, "total": len(halls)})


@hall_bp.get("/api/halls/featured")
def list_featured_halls():
    db = get_db()
    rows = db.execute(
        f"{_base_hall_select()} WHERE h.is_active = 1 AND h.is_featured = 1 ORDER BY h.id ASC"
    ).fetchall()
    if not rows:
        rows = db.execute(
            f"{_base_hall_select()} WHERE h.is_active = 1 ORDER BY h.id ASC LIMIT 6"
        ).fetchall()
    halls = [serialize_hall(db, row, include_admin_fields=False) for row in rows]
    return success_response("Featured marriage halls fetched.", {"halls": halls})


@hall_bp.get("/api/halls/locations")
def list_locations():
    db = get_db()
    rows = db.execute(
        """
        SELECT city, COUNT(*) AS hall_count
        FROM halls
        WHERE is_active = 1
        GROUP BY city
        ORDER BY hall_count DESC, city ASC
        """
    ).fetchall()
    locations = [{"city": r["city"], "count": r["hall_count"]} for r in rows]
    return success_response("Locations fetched.", {"locations": locations})


@hall_bp.get("/api/halls/<int:hall_id>")
def get_public_hall(hall_id: int):
    db = get_db()
    row = db.execute(
        f"{_base_hall_select()} WHERE h.id = ? AND h.is_active = 1",
        (hall_id,),
    ).fetchone()
    if not row:
        raise ApiError("Marriage hall not found or currently inactive.", 404)
    return success_response("Marriage hall details fetched.", {"hall": serialize_hall(db, row, False)})


@hall_bp.get("/api/halls/<int:hall_id>/availability")
def public_hall_availability(hall_id: int):
    data = get_hall_availability(get_db(), hall_id, include_admin_details=False)
    return success_response("Hall availability fetched.", data)


@hall_bp.get("/api/halls/<int:hall_id>/related")
def related_halls(hall_id: int):
    db = get_db()
    current = db.execute(
        "SELECT id, city FROM halls WHERE id = ? AND is_active = 1",
        (hall_id,),
    ).fetchone()
    if not current:
        raise ApiError("Marriage hall not found.", 404)

    rows = db.execute(
        f"""
        {_base_hall_select()}
        WHERE h.is_active = 1 AND h.id != ?
        ORDER BY CASE WHEN LOWER(h.city) = LOWER(?) THEN 0 ELSE 1 END, h.is_featured DESC, h.id ASC
        LIMIT 3
        """,
        (hall_id, current["city"]),
    ).fetchall()
    return success_response(
        "Related halls fetched.",
        {"halls": [serialize_hall(db, r, False) for r in rows]},
    )


# ----------------- Administrator Hall Management Routes -----------------

def _validate_hall_payload(db, data: dict, existing_row=None) -> dict:
    owner_id = validate_int(
        data.get("owner_id") or data.get("ownerRecordId") or (existing_row["owner_id"] if existing_row else None),
        "Hall owner",
        1,
    )
    owner = db.execute("SELECT id FROM hall_owners WHERE id = ?", (owner_id,)).fetchone()
    if not owner:
        raise ApiError("Selected hall owner record does not exist.", 400)

    hall_name = require_str(data.get("hall_name") or data.get("name"), "Hall name", 2, 150)
    description = require_str(data.get("description"), "Description", 5, 3000)
    address = require_str(data.get("address"), "Address", 3, 300)
    city = require_str(data.get("city"), "City", 2, 100)
    seating_capacity = validate_int(data.get("seating_capacity") or data.get("capacity"), "Seating capacity", 1)
    dining_capacity = validate_int(data.get("dining_capacity") or data.get("dining"), "Dining capacity", 1)
    ac_source = data.get("ac_type") if data.get("ac_type") is not None else data.get("ac")
    ac_type = validate_ac_type(ac_source)
    parking_capacity = validate_int(
        data.get("parking_capacity") if data.get("parking_capacity") is not None else data.get("parking", 0),
        "Parking capacity",
        0,
    )
    number_of_rooms = validate_int(
        data.get("number_of_rooms") if data.get("number_of_rooms") is not None else data.get("rooms", 0),
        "Number of rooms",
        0,
    )
    price_val = data.get("rental_price") if data.get("rental_price") is not None else data.get("price")
    rental_price = to_paise(price_val, "Rental price", allow_zero=False)
    facilities = json.dumps(validate_facilities(data.get("facilities")))
    suitable_events = json.dumps(
        validate_suitable_events(data.get("suitable_events") or data.get("suitableEvents"))
    )

    is_featured = 1 if str(data.get("is_featured", data.get("featured", False))).lower() in ("true", "1", "yes") else 0
    is_active = 0 if str(data.get("is_active", data.get("active", True))).lower() in ("false", "0", "no") else 1

    return {
        "owner_id": owner_id,
        "hall_name": hall_name,
        "description": description,
        "address": address,
        "city": city,
        "seating_capacity": seating_capacity,
        "dining_capacity": dining_capacity,
        "ac_type": ac_type,
        "parking_capacity": parking_capacity,
        "number_of_rooms": number_of_rooms,
        "rental_price": rental_price,
        "facilities": facilities,
        "suitable_events": suitable_events,
        "is_featured": is_featured,
        "is_active": is_active,
    }


@hall_bp.get("/api/admin/halls")
@admin_required
def admin_list_halls():
    db = get_db()
    rows = db.execute(f"{_base_hall_select()} ORDER BY h.id DESC").fetchall()
    return success_response(
        "All marriage halls fetched.",
        {"halls": [serialize_hall(db, r, include_admin_fields=True) for r in rows]},
    )


@hall_bp.post("/api/admin/halls")
@admin_required
def admin_create_hall():
    db = get_db()
    data = request.get_json(silent=True) or {}
    fields = _validate_hall_payload(db, data)
    cover_image = str(data.get("cover_image") or "").strip()
    now = now_ist()

    with transaction(db):
        cursor = db.execute(
            """
            INSERT INTO halls (
                owner_id, hall_name, description, address, city,
                seating_capacity, dining_capacity, ac_type, parking_capacity,
                number_of_rooms, rental_price, facilities, suitable_events,
                cover_image, is_featured, is_active, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                fields["owner_id"],
                fields["hall_name"],
                fields["description"],
                fields["address"],
                fields["city"],
                fields["seating_capacity"],
                fields["dining_capacity"],
                fields["ac_type"],
                fields["parking_capacity"],
                fields["number_of_rooms"],
                fields["rental_price"],
                fields["facilities"],
                fields["suitable_events"],
                cover_image,
                fields["is_featured"],
                fields["is_active"],
                now,
                now,
            ),
        )
        hall_id = cursor.lastrowid
        row = db.execute(f"{_base_hall_select()} WHERE h.id = ?", (hall_id,)).fetchone()
    return success_response(
        "Hall created successfully.",
        {"hall": serialize_hall(db, row, include_admin_fields=True)},
        201,
    )


@hall_bp.get("/api/admin/halls/<int:hall_id>")
@admin_required
def admin_get_hall(hall_id: int):
    db = get_db()
    row = db.execute(f"{_base_hall_select()} WHERE h.id = ?", (hall_id,)).fetchone()
    if not row:
        raise ApiError("Marriage hall not found.", 404)
    return success_response("Hall details fetched.", {"hall": serialize_hall(db, row, True)})


@hall_bp.put("/api/admin/halls/<int:hall_id>")
@admin_required
def admin_update_hall(hall_id: int):
    db = get_db()
    existing = db.execute("SELECT * FROM halls WHERE id = ?", (hall_id,)).fetchone()
    if not existing:
        raise ApiError("Marriage hall not found.", 404)
    data = request.get_json(silent=True) or {}
    fields = _validate_hall_payload(db, data, existing)

    with transaction(db):
        db.execute(
            """
            UPDATE halls
            SET owner_id = ?, hall_name = ?, description = ?, address = ?, city = ?,
                seating_capacity = ?, dining_capacity = ?, ac_type = ?, parking_capacity = ?,
                number_of_rooms = ?, rental_price = ?, facilities = ?, suitable_events = ?,
                is_featured = ?, is_active = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                fields["owner_id"],
                fields["hall_name"],
                fields["description"],
                fields["address"],
                fields["city"],
                fields["seating_capacity"],
                fields["dining_capacity"],
                fields["ac_type"],
                fields["parking_capacity"],
                fields["number_of_rooms"],
                fields["rental_price"],
                fields["facilities"],
                fields["suitable_events"],
                fields["is_featured"],
                fields["is_active"],
                now_ist(),
                hall_id,
            ),
        )
        row = db.execute(f"{_base_hall_select()} WHERE h.id = ?", (hall_id,)).fetchone()
    return success_response(
        "Hall updated successfully.",
        {"hall": serialize_hall(db, row, include_admin_fields=True)},
    )


@hall_bp.patch("/api/admin/halls/<int:hall_id>/status")
@admin_required
def admin_toggle_hall_status(hall_id: int):
    db = get_db()
    existing = db.execute("SELECT id, is_active FROM halls WHERE id = ?", (hall_id,)).fetchone()
    if not existing:
        raise ApiError("Marriage hall not found.", 404)
    data = request.get_json(silent=True) or {}
    if "is_active" in data or "active" in data:
        raw = data.get("is_active", data.get("active"))
        next_active = 1 if str(raw).lower() in ("true", "1", "yes") else 0
    else:
        next_active = 0 if existing["is_active"] else 1

    with transaction(db):
        db.execute("UPDATE halls SET is_active = ?, updated_at = ? WHERE id = ?", (next_active, now_ist(), hall_id))
        row = db.execute(f"{_base_hall_select()} WHERE h.id = ?", (hall_id,)).fetchone()
    return success_response(
        "Hall status updated.",
        {"hall": serialize_hall(db, row, include_admin_fields=True)},
    )


@hall_bp.patch("/api/admin/halls/<int:hall_id>/featured")
@admin_required
def admin_toggle_hall_featured(hall_id: int):
    db = get_db()
    existing = db.execute("SELECT id, is_featured FROM halls WHERE id = ?", (hall_id,)).fetchone()
    if not existing:
        raise ApiError("Marriage hall not found.", 404)
    data = request.get_json(silent=True) or {}
    if "is_featured" in data or "featured" in data:
        raw = data.get("is_featured", data.get("featured"))
        next_featured = 1 if str(raw).lower() in ("true", "1", "yes") else 0
    else:
        next_featured = 0 if existing["is_featured"] else 1

    with transaction(db):
        db.execute("UPDATE halls SET is_featured = ?, updated_at = ? WHERE id = ?", (next_featured, now_ist(), hall_id))
        row = db.execute(f"{_base_hall_select()} WHERE h.id = ?", (hall_id,)).fetchone()
    return success_response(
        "Hall featured status updated.",
        {"hall": serialize_hall(db, row, include_admin_fields=True)},
    )


@hall_bp.delete("/api/admin/halls/<int:hall_id>")
@admin_required
def admin_delete_hall(hall_id: int):
    db = get_db()
    hall = db.execute("SELECT id, cover_image FROM halls WHERE id = ?", (hall_id,)).fetchone()
    if not hall:
        raise ApiError("Marriage hall not found.", 404)

    has_enquiries = db.execute("SELECT 1 FROM enquiries WHERE hall_id = ? LIMIT 1", (hall_id,)).fetchone()
    has_bookings = db.execute("SELECT 1 FROM bookings WHERE hall_id = ? LIMIT 1", (hall_id,)).fetchone()
    if has_enquiries or has_bookings:
        raise ApiError(
            "This hall has associated enquiries or bookings. Deactivate it instead of deleting.",
            409,
        )

    images = db.execute("SELECT image_path FROM hall_images WHERE hall_id = ?", (hall_id,)).fetchall()
    with transaction(db):
        db.execute("DELETE FROM halls WHERE id = ?", (hall_id,))
    for img in images:
        delete_stored_image_file(img["image_path"])
    return success_response("Hall deleted successfully.", {})


@hall_bp.post("/api/admin/halls/<int:hall_id>/images")
@admin_required
def admin_upload_hall_images(hall_id: int):
    db = get_db()
    hall = db.execute("SELECT id, hall_name, cover_image FROM halls WHERE id = ?", (hall_id,)).fetchone()
    if not hall:
        raise ApiError("Marriage hall not found.", 404)

    files = request.files.getlist("images") or request.files.getlist("image")
    if not files:
        raise ApiError("Select at least one image file to upload.", 400)

    saved_paths = []
    try:
        for file_obj in files:
            saved_paths.append(validate_and_save_hall_image(file_obj))

        now = now_ist()
        max_order_row = db.execute(
            "SELECT COALESCE(MAX(display_order), -1) AS max_ord FROM hall_images WHERE hall_id = ?",
            (hall_id,),
        ).fetchone()
        next_order = int(max_order_row["max_ord"]) + 1

        with transaction(db):
            for idx, rel_path in enumerate(saved_paths):
                db.execute(
                    """
                    INSERT INTO hall_images (hall_id, image_path, alt_text, display_order, created_at)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (hall_id, rel_path, f"{hall['hall_name']} photo", next_order + idx, now),
                )
            if not hall["cover_image"]:
                db.execute(
                    "UPDATE halls SET cover_image = ?, updated_at = ? WHERE id = ?",
                    (saved_paths[0], now, hall_id),
                )
        row = db.execute(f"{_base_hall_select()} WHERE h.id = ?", (hall_id,)).fetchone()
        return success_response(
            "Hall images uploaded successfully.",
            {"hall": serialize_hall(db, row, include_admin_fields=True)},
            201,
        )
    except Exception:
        for path in saved_paths:
            delete_stored_image_file(path)
        raise


@hall_bp.delete("/api/admin/halls/<int:hall_id>/images/<int:image_id>")
@admin_required
def admin_delete_hall_image(hall_id: int, image_id: int):
    db = get_db()
    hall = db.execute("SELECT id, cover_image FROM halls WHERE id = ?", (hall_id,)).fetchone()
    if not hall:
        raise ApiError("Marriage hall not found.", 404)
    img = db.execute(
        "SELECT id, image_path FROM hall_images WHERE id = ? AND hall_id = ?",
        (image_id, hall_id),
    ).fetchone()
    if not img:
        raise ApiError("Hall image not found.", 404)

    with transaction(db):
        db.execute("DELETE FROM hall_images WHERE id = ?", (image_id,))
        if hall["cover_image"] == img["image_path"]:
            replacement = db.execute(
                "SELECT image_path FROM hall_images WHERE hall_id = ? ORDER BY display_order ASC, id ASC LIMIT 1",
                (hall_id,),
            ).fetchone()
            db.execute(
                "UPDATE halls SET cover_image = ?, updated_at = ? WHERE id = ?",
                (replacement["image_path"] if replacement else "", now_ist(), hall_id),
            )

    delete_stored_image_file(img["image_path"])
    row = db.execute(f"{_base_hall_select()} WHERE h.id = ?", (hall_id,)).fetchone()
    return success_response(
        "Hall image removed.",
        {"hall": serialize_hall(db, row, include_admin_fields=True)},
    )


@hall_bp.patch("/api/admin/halls/<int:hall_id>/cover-image")
@admin_required
def admin_set_cover_image(hall_id: int):
    db = get_db()
    hall = db.execute("SELECT id FROM halls WHERE id = ?", (hall_id,)).fetchone()
    if not hall:
        raise ApiError("Marriage hall not found.", 404)

    data = request.get_json(silent=True) or {}
    image_id = validate_int(data.get("image_id"), "Image ID", 1)
    img = db.execute(
        "SELECT id, image_path FROM hall_images WHERE id = ? AND hall_id = ?",
        (image_id, hall_id),
    ).fetchone()
    if not img:
        raise ApiError("Selected image does not belong to this hall.", 404)

    with transaction(db):
        db.execute(
            "UPDATE halls SET cover_image = ?, updated_at = ? WHERE id = ?",
            (img["image_path"], now_ist(), hall_id),
        )
    row = db.execute(f"{_base_hall_select()} WHERE h.id = ?", (hall_id,)).fetchone()
    return success_response(
        "Cover image updated.",
        {"hall": serialize_hall(db, row, include_admin_fields=True)},
    )
