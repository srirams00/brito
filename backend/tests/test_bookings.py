"""Manual bookings, cancellation, completion, contact messages, dashboards, and reports tests."""

from tests.test_helpers import HallBookTestCase, future_day


class TestBookingsContactAndReports(HallBookTestCase):
    def test_manual_booking_cancellation_contact_and_reports(self):
        admin_token = self.login_admin()
        _, hall_id = self.create_owner_and_hall(admin_token, "Coimbatore Grand", "Coimbatore", 500)
        day = future_day(45)

        # Manual booking without a registered customer account
        mb = self.client.post(
            "/api/admin/bookings/manual",
            headers=self.auth_header(admin_token),
            json={
                "hall_id": hall_id,
                "customer_name": "Walk-in Client",
                "customer_phone": "9000055555",
                "event_type": "Reception",
                "start_datetime": f"{day}T16:00",
                "end_datetime": f"{day}T22:00",
                "guest_count": 300,
                "notes": "Reported by owner.",
            },
        )
        self.assertEqual(mb.status_code, 201, mb.get_json())
        booking_id = mb.get_json()["data"]["booking"]["id"]

        # Overlapping manual booking must return 409 Conflict
        overlap = self.client.post(
            "/api/admin/bookings/manual",
            headers=self.auth_header(admin_token),
            json={
                "hall_id": hall_id,
                "customer_name": "Overlap Client",
                "customer_phone": "9000066666",
                "event_type": "Marriage",
                "start_datetime": f"{day}T18:00",
                "end_datetime": f"{day}T23:00",
                "guest_count": 200,
            },
        )
        self.assertEqual(overlap.status_code, 409)

        # Cancel booking releases availability
        cancel = self.client.patch(f"/api/admin/bookings/{booking_id}/cancel", headers=self.auth_header(admin_token))
        self.assertEqual(cancel.status_code, 200)
        avail = self.client.get(f"/api/halls/{hall_id}/availability").get_json()["data"]
        self.assertEqual(len(avail["bookings"]), 0)

        # Now the previously conflicting slot succeeds
        rebook = self.client.post(
            "/api/admin/bookings/manual",
            headers=self.auth_header(admin_token),
            json={
                "hall_id": hall_id,
                "customer_name": "Second Client",
                "customer_phone": "9000077777",
                "event_type": "Marriage",
                "start_datetime": f"{day}T18:00",
                "end_datetime": f"{day}T23:00",
                "guest_count": 200,
            },
        )
        self.assertEqual(rebook.status_code, 201)

        # Contact & List Your Hall submissions
        c1 = self.client.post(
            "/api/contact",
            json={
                "name": "Visitor One",
                "email": "v1@hallbook.test",
                "phone": "9000012345",
                "subject": "General question",
                "message": "How do I contact a hall owner?",
            },
        )
        self.assertEqual(c1.status_code, 201)

        c2 = self.client.post(
            "/api/contact/list-your-hall",
            json={
                "owner_name": "Owner Candidate",
                "business_name": "Lotus Mandapams",
                "hall_name": "Lotus Palace",
                "location": "Salem",
                "phone": "9000012346",
                "email": "lotus@hallbook.test",
                "message": "Please list our 500 seat marriage hall.",
            },
        )
        self.assertEqual(c2.status_code, 201)
        # Hall listing request must NOT auto-publish a hall
        self.assertEqual(len(self.client.get("/api/halls").get_json()["data"]["halls"]), 1)

        # Dashboard & Reports
        dash = self.client.get("/api/admin/dashboard", headers=self.auth_header(admin_token))
        self.assertEqual(dash.status_code, 200)
        self.assertEqual(dash.get_json()["data"]["stats"]["unread_messages"], 2)

        rep = self.client.get("/api/admin/reports/overview", headers=self.auth_header(admin_token))
        self.assertEqual(rep.status_code, 200)
        self.assertNotIn("revenue", str(rep.get_json()).lower())
