"""Shared temporary SQLite test case base for HallBook API tests."""

import io
import shutil
import tempfile
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from PIL import Image

from app import create_app
from config import IST


def future_day(days_ahead: int = 30) -> str:
    return (datetime.now(IST) + timedelta(days=days_ahead)).strftime("%Y-%m-%d")


def make_test_image_bytes(fmt: str = "PNG") -> io.BytesIO:
    buf = io.BytesIO()
    img = Image.new("RGB", (120, 80), color=(23, 63, 53))
    img.save(buf, format=fmt)
    buf.seek(0)
    return buf


class HallBookTestCase(unittest.TestCase):
    """Creates an isolated temporary SQLite database and upload directory per test."""

    def setUp(self):
        self.temp_dir = Path(tempfile.mkdtemp(prefix="hallbook_test_"))
        self.db_path = self.temp_dir / "test_hallbook.db"
        self.upload_dir = self.temp_dir / "uploads" / "halls"
        self.app = create_app(
            {
                "TESTING": True,
                "DATABASE_PATH": self.db_path,
                "HALL_UPLOAD_DIR": self.upload_dir,
            }
        )
        self.client = self.app.test_client()

    def tearDown(self):
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    def login_admin(self, email: str = "admin@gmail.com", password: str = "Admin123") -> str:
        res = self.client.post("/api/auth/admin/login", json={"email": email, "password": password})
        self.assertEqual(res.status_code, 200, res.get_json())
        return res.get_json()["data"]["access_token"]

    def register_and_login_customer(self, email: str = "cust1@hallbook.test", password: str = "Pass1234") -> tuple[str, dict]:
        reg = self.client.post(
            "/api/auth/register",
            json={
                "full_name": "Ananya Menon",
                "email": email,
                "phone": "9000011111",
                "address": "12 Jasmine Road",
                "city": "Chennai",
                "password": password,
            },
        )
        self.assertEqual(reg.status_code, 201, reg.get_json())
        login = self.client.post("/api/auth/login", json={"email": email, "password": password})
        self.assertEqual(login.status_code, 200, login.get_json())
        data = login.get_json()["data"]
        return data["access_token"], data["user"]

    def auth_header(self, token: str) -> dict:
        return {"Authorization": f"Bearer {token}"}

    def create_owner_and_hall(self, admin_token: str, hall_name: str = "Cauvery Grand Mahal", city: str = "Trichy", capacity: int = 500) -> tuple[int, int]:
        owner_res = self.client.post(
            "/api/admin/owners",
            headers=self.auth_header(admin_token),
            json={
                "owner_name": "Sundaram Natarajan",
                "business_name": "Cauvery Heritage Venues",
                "phone": "9000010101",
                "whatsapp_number": "9000010101",
                "email": "cauvery@hallbook.test",
                "business_address": "24 Rockfort Road, Trichy",
                "city": city,
            },
        )
        self.assertEqual(owner_res.status_code, 201, owner_res.get_json())
        owner_id = owner_res.get_json()["data"]["owner"]["id"]

        hall_res = self.client.post(
            "/api/admin/halls",
            headers=self.auth_header(admin_token),
            json={
                "owner_id": owner_id,
                "hall_name": hall_name,
                "description": "A spacious curated marriage hall for traditional weddings and receptions.",
                "address": f"18 Main Road, {city}",
                "city": city,
                "seating_capacity": capacity,
                "dining_capacity": 250,
                "ac_type": "AC",
                "parking_capacity": 80,
                "number_of_rooms": 10,
                "rental_price": 75000,
                "facilities": ["Bridal suite", "Stage", "Generator"],
                "suitable_events": ["Marriage", "Reception"],
                "is_featured": True,
                "is_active": True,
            },
        )
        self.assertEqual(hall_res.status_code, 201, hall_res.get_json())
        return owner_id, hall_res.get_json()["data"]["hall"]["id"]
