"""Availability service boundary checks, blocked dates, and restart persistence tests."""

from app import create_app
from tests.test_helpers import HallBookTestCase, future_day


class TestAvailabilityAndPersistence(HallBookTestCase):
    def test_half_open_boundaries_blocks_and_restart_persistence(self):
        admin_token = self.login_admin()
        _, hall_id = self.create_owner_and_hall(admin_token)
        day = future_day(50)

        # Create morning booking 08:00 -> 14:00
        b1 = self.client.post(
            "/api/admin/bookings/manual",
            headers=self.auth_header(admin_token),
            json={
                "hall_id": hall_id,
                "customer_name": "Morning Event",
                "customer_phone": "9000081111",
                "event_type": "Engagement",
                "start_datetime": f"{day}T08:00",
                "end_datetime": f"{day}T14:00",
                "guest_count": 150,
            },
        )
        self.assertEqual(b1.status_code, 201)

        # Back-to-back evening booking starting exactly at 14:00 must succeed (half-open interval)
        b2 = self.client.post(
            "/api/admin/bookings/manual",
            headers=self.auth_header(admin_token),
            json={
                "hall_id": hall_id,
                "customer_name": "Evening Event",
                "customer_phone": "9000082222",
                "event_type": "Reception",
                "start_datetime": f"{day}T14:00",
                "end_datetime": f"{day}T21:00",
                "guest_count": 200,
            },
        )
        self.assertEqual(b2.status_code, 201)

        # Blocking over a confirmed booking must fail with 409
        bad_block = self.client.post(
            "/api/admin/availability/block",
            headers=self.auth_header(admin_token),
            json={
                "hall_id": hall_id,
                "start_datetime": f"{day}T10:00",
                "end_datetime": f"{day}T12:00",
                "reason": "Maintenance",
            },
        )
        self.assertEqual(bad_block.status_code, 409)

        # Blocking an open day succeeds and prevents booking that day
        day2 = future_day(52)
        ok_block = self.client.post(
            "/api/admin/availability/block",
            headers=self.auth_header(admin_token),
            json={
                "hall_id": hall_id,
                "start_datetime": f"{day2}T00:00",
                "end_datetime": f"{day2}T23:59",
                "reason": "Hall renovation",
            },
        )
        self.assertEqual(ok_block.status_code, 201)

        blocked_booking = self.client.post(
            "/api/admin/bookings/manual",
            headers=self.auth_header(admin_token),
            json={
                "hall_id": hall_id,
                "customer_name": "Blocked Client",
                "customer_phone": "9000083333",
                "event_type": "Birthday",
                "start_datetime": f"{day2}T09:00",
                "end_datetime": f"{day2}T15:00",
                "guest_count": 100,
            },
        )
        self.assertEqual(blocked_booking.status_code, 409)

        # Public availability must NOT expose customer PII or internal block reason
        pub_avail = self.client.get(f"/api/halls/{hall_id}/availability").get_json()["data"]
        self.assertNotIn("Morning Event", str(pub_avail))
        self.assertNotIn("Hall renovation", str(pub_avail))

        # Re-initializing app against same SQLite DB preserves all data
        restarted_app = create_app(
            {
                "TESTING": True,
                "DATABASE_PATH": self.db_path,
                "HALL_UPLOAD_DIR": self.upload_dir,
            }
        )
        restarted_client = restarted_app.test_client()
        halls_after = restarted_client.get("/api/halls").get_json()["data"]["halls"]
        self.assertEqual(len(halls_after), 1)
