"""Central configuration for the HallBook Flask backend."""

import os
import secrets
from datetime import timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

try:
    IST = ZoneInfo("Asia/Kolkata")
except ZoneInfoNotFoundError:
    # Windows Python without tzdata falls back to the fixed UTC+05:30 offset for Asia/Kolkata.
    IST = timezone(timedelta(hours=5, minutes=30), name="Asia/Kolkata")


def _load_or_create_jwt_secret(env_mode: str, db_dir: Path) -> str:
    """Return configured JWT secret or persist a local generated secret across restarts."""
    env_secret = os.environ.get("HALLBOOK_JWT_SECRET") or os.environ.get("JWT_SECRET_KEY")
    if env_secret:
        return env_secret
    if env_mode == "production":
        raise RuntimeError(
            "HALLBOOK_JWT_SECRET must be explicitly set when HALLBOOK_ENV=production."
        )
    db_dir.mkdir(parents=True, exist_ok=True)
    secret_file = db_dir / ".jwt_secret"
    if secret_file.exists():
        stored = secret_file.read_text(encoding="utf-8").strip()
        if len(stored) >= 32:
            return stored
    generated = secrets.token_hex(32)
    secret_file.write_text(generated, encoding="utf-8")
    return generated


class Config:
    """Application settings with portable relative paths."""

    APP_NAME = "HallBook"
    TIMEZONE = "Asia/Kolkata"
    ENV = os.environ.get("HALLBOOK_ENV", "development").strip().lower()
    HOST = os.environ.get("HALLBOOK_HOST", "127.0.0.1")
    PORT = int(os.environ.get("HALLBOOK_PORT", "5000"))
    DEBUG = os.environ.get("HALLBOOK_DEBUG", "false").strip().lower() == "true"

    DATABASE_DIR = (BASE_DIR / "database").resolve()
    DATABASE_PATH = Path(
        os.environ.get("HALLBOOK_DB_PATH", str(DATABASE_DIR / "hallbook.db"))
    ).resolve()
    SCHEMA_PATH = (DATABASE_DIR / "schema.sql").resolve()

    UPLOAD_ROOT = (BASE_DIR / "uploads").resolve()
    HALL_UPLOAD_DIR = Path(
        os.environ.get("HALLBOOK_UPLOAD_DIR", str(UPLOAD_ROOT / "halls"))
    ).resolve()
    MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB per image
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024  # 16 MB request cap
    ALLOWED_IMAGE_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}

    JWT_SECRET_KEY = _load_or_create_jwt_secret(ENV, DATABASE_DIR)
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=12)
    JWT_TOKEN_LOCATION = ["headers"]
    JWT_HEADER_NAME = "Authorization"
    JWT_HEADER_TYPE = "Bearer"

    # Local file:// pages send "Origin: null". Explicit support is enabled only for
    # local academic demonstration and should not be used in public production.
    CORS_ORIGINS = (
        ["null", "http://127.0.0.1:5000", "http://localhost:5000"]
        if ENV != "production"
        else [
            origin.strip()
            for origin in os.environ.get("HALLBOOK_CORS_ORIGINS", "").split(",")
            if origin.strip()
        ]
    )

    DEFAULT_ADMIN_NAME = os.environ.get("HALLBOOK_ADMIN_NAME", "System Administrator")
    DEFAULT_ADMIN_EMAIL = os.environ.get("HALLBOOK_ADMIN_EMAIL", "admin@gmail.com")
    DEFAULT_ADMIN_PASSWORD = os.environ.get("HALLBOOK_ADMIN_PASSWORD", "Admin123")
    DEFAULT_ADMIN_PHONE = os.environ.get("HALLBOOK_ADMIN_PHONE", "9000000001")
