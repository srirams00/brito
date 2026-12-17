"""Flask Blueprint registration for HallBook API."""

from routes.auth_routes import auth_bp
from routes.hall_routes import hall_bp
from routes.owner_routes import owner_bp
from routes.enquiry_routes import enquiry_bp
from routes.booking_routes import booking_bp
from routes.availability_routes import availability_bp
from routes.customer_routes import customer_bp
from routes.contact_routes import contact_bp
from routes.dashboard_routes import dashboard_bp
from routes.report_routes import report_bp


def register_blueprints(app) -> None:
    """Register all API blueprints with the Flask application."""
    for bp in (
        auth_bp,
        hall_bp,
        owner_bp,
        enquiry_bp,
        booking_bp,
        availability_bp,
        customer_bp,
        contact_bp,
        dashboard_bp,
        report_bp,
    ):
        app.register_blueprint(bp)
