"""HallBook REST API Flask application entry point."""

import sqlite3
from pathlib import Path
from flask import Flask, jsonify, send_from_directory
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from werkzeug.exceptions import HTTPException, RequestEntityTooLarge

from config import Config
from database import close_db, get_db, init_db
from routes import register_blueprints
from services.auth_service import is_token_revoked
from utils.responses import ApiError, error_response


def create_app(test_config: dict | None = None) -> Flask:
    """Create and configure the HallBook Flask REST API application."""
    app = Flask(__name__)
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)

    # Support local file:// frontend ("Origin: null") alongside explicit local origins.
    CORS(
        app,
        resources={
            r"/api/*": {
                "origins": app.config["CORS_ORIGINS"],
                "methods": ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
                "allow_headers": ["Content-Type", "Authorization"],
                "supports_credentials": False,
            },
            r"/uploads/*": {
                "origins": app.config["CORS_ORIGINS"],
                "methods": ["GET", "OPTIONS"],
            },
        },
    )

    jwt = JWTManager(app)

    @jwt.token_in_blocklist_loader
    def check_if_token_revoked(_jwt_header, jwt_payload: dict) -> bool:
        jti = jwt_payload.get("jti")
        return bool(jti and is_token_revoked(get_db(), jti))

    @jwt.expired_token_loader
    def expired_token_callback(_jwt_header, _jwt_payload):
        return error_response("Your session has expired. Please log in again.", 401)

    @jwt.invalid_token_loader
    def invalid_token_callback(_reason: str):
        return error_response("Invalid authentication token. Please log in again.", 401)

    @jwt.unauthorized_loader
    def missing_token_callback(_reason: str):
        return error_response("Authentication required. Please log in.", 401)

    @jwt.revoked_token_loader
    def revoked_token_callback(_jwt_header, _jwt_payload):
        return error_response("Your session has been logged out. Please log in again.", 401)

    init_db(app)
    app.teardown_appcontext(close_db)
    register_blueprints(app)

    @app.get("/api/health")
    def health_check():
        db = get_db()
        db.execute("SELECT 1").fetchone()
        return jsonify(
            {
                "success": True,
                "message": "HallBook backend is running",
                "database": "connected",
                "application": app.config["APP_NAME"],
            }
        ), 200

    @app.get("/uploads/halls/<path:filename>")
    def serve_hall_image(filename: str):
        upload_dir = Path(app.config["HALL_UPLOAD_DIR"]).resolve()
        return send_from_directory(upload_dir, filename)

    @app.errorhandler(ApiError)
    def handle_api_error(err: ApiError):
        return error_response(err.message, err.status_code, err.errors)

    @app.errorhandler(RequestEntityTooLarge)
    def handle_file_too_large(_err):
        return error_response("Uploaded file exceeds the allowed size limit.", 413)

    @app.errorhandler(sqlite3.IntegrityError)
    def handle_integrity_error(_err):
        return error_response("A database constraint prevented this operation.", 409)

    @app.errorhandler(HTTPException)
    def handle_http_exception(err: HTTPException):
        return error_response(err.description or "Request failed.", err.code or 400)

    @app.errorhandler(Exception)
    def handle_unexpected_error(_err):
        return error_response("An unexpected server error occurred.", 500)

    return app


def print_startup_banner(app: Flask) -> None:
    """Display safe, non-sensitive startup diagnostics for local verification."""
    info = app.extensions.get("hallbook_startup", {})
    host = app.config["HOST"]
    port = app.config["PORT"]
    lines = [
        "=" * 64,
        "HallBook backend starting...",
        f"SQLite database path   : {info.get('db_path', app.config['DATABASE_PATH'])}",
        f"Database connection    : {'connected' if info.get('db_connected') else 'disconnected'} (foreign_keys={'ON' if info.get('foreign_keys') else 'OFF'})",
        f"Database initialization: {info.get('db_init_status', 'ready')}",
        f"Administrator account  : {info.get('admin_status', 'ready')}",
        f"Total existing halls   : {info.get('total_halls', 0)}",
        f"Backend API URL        : http://{host}:{port}/api",
        "=" * 64,
    ]
    print("\n".join(lines), flush=True)


if __name__ == "__main__":
    application = create_app()
    print_startup_banner(application)
    application.run(
        host=application.config["HOST"],
        port=application.config["PORT"],
        debug=application.config["DEBUG"],
    )
