"""Safe multipart hall image upload, validation, storage, and cleanup service."""

import io
import uuid
from pathlib import Path
from PIL import Image, UnidentifiedImageError
from flask import current_app, request
from werkzeug.utils import secure_filename

from utils.responses import ApiError

MIME_FORMAT_MAP = {
    "JPEG": "jpg",
    "PNG": "png",
    "WEBP": "webp",
}


def build_image_url(image_path: str) -> str:
    """Resolve stored relative path or external URL into a displayable URL for file:// frontend."""
    raw = str(image_path or "").strip()
    if not raw:
        return ""
    if raw.startswith("http://") or raw.startswith("https://"):
        return raw
    base = request.host_url.rstrip("/") if request else "http://127.0.0.1:5000"
    cleaned = raw.lstrip("/")
    return f"{base}/{cleaned}"


def validate_and_save_hall_image(file_storage) -> str:
    """Validate extension, size, and actual image bytes, then store under uploads/halls/."""
    if not file_storage or not file_storage.filename:
        raise ApiError("No image file was provided.", 400)

    safe_name = secure_filename(file_storage.filename)
    if "." not in safe_name:
        raise ApiError("Image file must have a valid extension (.jpg, .jpeg, .png, .webp).", 400)

    ext = safe_name.rsplit(".", 1)[1].lower()
    allowed = current_app.config["ALLOWED_IMAGE_EXTENSIONS"]
    if ext not in allowed:
        raise ApiError("Unsupported image format. Allowed formats: JPG, JPEG, PNG, WEBP.", 400)

    raw_bytes = file_storage.read()
    max_bytes = current_app.config["MAX_IMAGE_BYTES"]
    if len(raw_bytes) == 0:
        raise ApiError("Uploaded image file is empty.", 400)
    if len(raw_bytes) > max_bytes:
        raise ApiError("Image exceeds the 5 MB upload size limit.", 413)

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img.verify()
        with Image.open(io.BytesIO(raw_bytes)) as img2:
            img_format = (img2.format or "").upper()
    except (UnidentifiedImageError, OSError, SyntaxError) as exc:
        raise ApiError("Uploaded file is not a valid image.", 400) from exc

    canonical_ext = MIME_FORMAT_MAP.get(img_format)
    if not canonical_ext:
        raise ApiError("Unsupported image content. Allowed formats: JPG, JPEG, PNG, WEBP.", 400)

    upload_dir = Path(current_app.config["HALL_UPLOAD_DIR"])
    upload_dir.mkdir(parents=True, exist_ok=True)
    unique_filename = f"{uuid.uuid4().hex}.{canonical_ext}"
    destination = (upload_dir / unique_filename).resolve()
    if upload_dir.resolve() not in destination.parents:
        raise ApiError("Invalid upload destination.", 400)

    destination.write_bytes(raw_bytes)
    return f"uploads/halls/{unique_filename}"


def delete_stored_image_file(image_path: str) -> None:
    """Remove a stored file inside uploads/halls/ if it exists on disk."""
    raw = str(image_path or "").strip().lstrip("/")
    if not raw.startswith("uploads/halls/"):
        return
    filename = raw.split("uploads/halls/", 1)[1]
    if not filename or "/" in filename or "\\" in filename:
        return
    target = Path(current_app.config["HALL_UPLOAD_DIR"]) / filename
    if target.is_file():
        target.unlink()
