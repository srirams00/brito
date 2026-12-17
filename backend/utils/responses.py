"""Consistent JSON API response builders and domain exception types."""

from flask import jsonify


class ApiError(Exception):
    """Structured application error mapped cleanly to HTTP responses."""

    def __init__(self, message: str, status_code: int = 400, errors: dict | None = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.errors = errors or {}


def success_response(message: str = "OK", data=None, status_code: int = 200):
    """Return standard success JSON envelope."""
    payload = {
        "success": True,
        "message": message,
        "data": {} if data is None else data,
    }
    return jsonify(payload), status_code


def error_response(message: str, status_code: int = 400, errors: dict | None = None):
    """Return standard error JSON envelope."""
    payload = {
        "success": False,
        "message": message,
        "errors": errors or {},
    }
    return jsonify(payload), status_code
