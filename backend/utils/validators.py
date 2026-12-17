"""Reusable input validation and monetary minor-unit conversion helpers."""

import re
from datetime import datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from config import IST
from utils.responses import ApiError

EVENT_TYPES = (
    "Marriage",
    "Reception",
    "Engagement",
    "Birthday",
    "Baby shower",
    "Corporate meeting",
    "Family function",
    "Other",
)

EMAIL_REGEX = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def require_str(value, field_name: str, min_len: int = 1, max_len: int = 500) -> str:
    text = str(value or "").strip()
    if not text:
        raise ApiError(f"{field_name} is required.", 400, {field_name: "Required"})
    if len(text) < min_len:
        raise ApiError(
            f"{field_name} must be at least {min_len} characters.",
            400,
            {field_name: f"Minimum {min_len} characters"},
        )
    if len(text) > max_len:
        raise ApiError(f"{field_name} exceeds maximum length of {max_len}.", 400)
    return text


def optional_str(value, max_len: int = 2000) -> str:
    text = str(value or "").strip()
    if len(text) > max_len:
        raise ApiError(f"Field exceeds maximum length of {max_len}.", 400)
    return text


def validate_email(value, field_name: str = "Email") -> str:
    email = require_str(value, field_name, min_len=5, max_len=150).lower()
    if not EMAIL_REGEX.match(email):
        raise ApiError("Enter a valid email address.", 400, {"email": "Invalid email format"})
    return email


def validate_optional_email(value) -> str:
    raw = str(value or "").strip()
    if not raw:
        return ""
    return validate_email(raw)


def normalize_phone(value) -> str:
    cleaned = re.sub(r"[\s-]", "", str(value or "").strip())
    if cleaned.startswith("+91"):
        cleaned = cleaned[3:]
    elif cleaned.startswith("91") and len(cleaned) == 12:
        cleaned = cleaned[2:]
    return cleaned


def validate_phone(value, field_name: str = "Phone number") -> str:
    cleaned = normalize_phone(value)
    if not re.fullmatch(r"\d{10}", cleaned):
        raise ApiError(f"{field_name} must be a valid 10-digit mobile number.", 400)
    return cleaned


def validate_optional_phone(value, field_name: str = "Phone number") -> str:
    raw = str(value or "").strip()
    if not raw:
        return ""
    return validate_phone(raw, field_name)


def validate_int(value, field_name: str, minimum: int = 0, maximum: int | None = None) -> int:
    if value is None or str(value).strip() == "":
        raise ApiError(f"{field_name} is required.", 400)
    try:
        num = int(str(value).strip())
    except (ValueError, TypeError) as exc:
        raise ApiError(f"{field_name} must be a whole number.", 400) from exc
    if num < minimum:
        raise ApiError(f"{field_name} must be at least {minimum}.", 400)
    if maximum is not None and num > maximum:
        raise ApiError(f"{field_name} cannot exceed {maximum}.", 400)
    return num


def to_paise(value, field_name: str = "Rental price", allow_zero: bool = False) -> int:
    """Convert INR decimal/integer input to exact integer paise (minor units)."""
    if value is None or str(value).strip() == "":
        raise ApiError(f"{field_name} is required.", 400)
    try:
        dec = Decimal(str(value).strip())
    except InvalidOperation as exc:
        raise ApiError(f"Enter a valid {field_name.lower()}.", 400) from exc
    if not dec.is_finite():
        raise ApiError(f"Enter a valid {field_name.lower()}.", 400)
    if allow_zero:
        if dec < 0:
            raise ApiError(f"{field_name} cannot be negative.", 400)
    else:
        if dec <= 0:
            raise ApiError(f"{field_name} must be greater than zero.", 400)
    return int((dec * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def from_paise(paise: int) -> float:
    """Convert integer paise back to exact INR value for JSON serialization."""
    dec = (Decimal(int(paise or 0)) / Decimal("100")).quantize(Decimal("0.01"))
    return float(dec) if dec % 1 != 0 else int(dec)


def validate_password(password: str) -> str:
    pwd = str(password or "")
    if len(pwd) < 8:
        raise ApiError("Password must be at least 8 characters long.", 400)
    if not re.search(r"[A-Za-z]", pwd) or not re.search(r"\d", pwd):
        raise ApiError("Password must include both letters and numbers.", 400)
    return pwd


def validate_ac_type(value) -> str:
    if isinstance(value, bool):
        return "AC" if value else "Non-AC"
    text = str(value or "").strip().lower()
    if text in ("ac", "true", "yes", "1"):
        return "AC"
    if text in ("non-ac", "non ac", "false", "no", "0"):
        return "Non-AC"
    raise ApiError("AC type must be 'AC' or 'Non-AC'.", 400)


def validate_event_type(value) -> str:
    text = str(value or "").strip()
    for allowed in EVENT_TYPES:
        if allowed.lower() == text.lower():
            return allowed
    raise ApiError("Select a valid event type.", 400)


def validate_facilities(value) -> list[str]:
    if isinstance(value, list):
        items = [str(item).strip() for item in value if str(item).strip()]
    elif isinstance(value, str):
        items = [part.strip() for part in value.split(",") if part.strip()]
    else:
        items = []
    # Preserve order while deduplicating
    return list(dict.fromkeys(items))


def validate_suitable_events(value) -> list[str]:
    if not value:
        return ["Marriage", "Reception", "Engagement"]
    raw_items = value if isinstance(value, list) else str(value).split(",")
    valid = []
    for item in raw_items:
        candidate = str(item).strip()
        for allowed in EVENT_TYPES:
            if allowed.lower() == candidate.lower() and allowed not in valid:
                valid.append(allowed)
    return valid or ["Marriage", "Reception", "Engagement"]


def parse_iso_datetime(value: str, field_name: str = "Datetime") -> datetime:
    """Parse YYYY-MM-DDTHH:MM or YYYY-MM-DDTHH:MM:SS in Asia/Kolkata."""
    raw = str(value or "").strip()
    for fmt in ("%Y-%m-%dT%H:%M", "%Y-%m-%dT%H:%M:%S"):
        try:
            dt = datetime.strptime(raw, fmt)
            return dt.replace(tzinfo=IST)
        except ValueError:
            continue
    raise ApiError(f"{field_name} must be a valid ISO datetime (YYYY-MM-DDTHH:MM).", 400)


def normalize_iso_datetime(value: str, field_name: str = "Datetime") -> str:
    dt = parse_iso_datetime(value, field_name)
    return dt.strftime("%Y-%m-%dT%H:%M")


def validate_period(start_str: str, end_str: str, require_future: bool = True) -> tuple[str, str]:
    start_dt = parse_iso_datetime(start_str, "Start datetime")
    end_dt = parse_iso_datetime(end_str, "End datetime")
    if end_dt <= start_dt:
        raise ApiError("End date and time must be after start date and time.", 400)
    if require_future and start_dt <= datetime.now(IST):
        raise ApiError("Start date and time must be in the future.", 400)
    return start_dt.strftime("%Y-%m-%dT%H:%M"), end_dt.strftime("%Y-%m-%dT%H:%M")
