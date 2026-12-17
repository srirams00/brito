"""Customer enquiry submission, ownership checks, and transactional confirmation tests."""

from tests.test_helpers import HallBookTestCase, future_day


class TestEnquiries(HallBookTestCase):
    def test_enquiry_submission_ownership_and_confirmation_flow(self):
        admin_token = self.login_admin()
        _, hall_id = self.create_owner_and_hall(admin_token, capacity=400)
        cust1_token, cust1 = self.register_and_login_customer("c1@hallbook.test")
        cust2_token, _ = self.register_and_login_customer("c2@hallbook.test")

        day = future_day(40)
        # Capacity violation rejected
        too_big = self.client.post(
            "/api/enquiries",
            headers=self.auth_header(cust1_token),
            json={
                "hall_id": hall_id,
                "event_type": "Marriage",
                "preferred_start_date": f"{day}T08:00",
                "preferred_end_date": f"{day}T18:00",
                "guest_count": 900,
                "message": "Too many guests for this hall.",
            },
        )
        self.assertEqual(too_big.status_code, 400)

        # Valid enquiry submission
        res = self.client.post(
            "/api/enquiries",
            headers=self.auth_header(cust1_token),
            json={
                "hall_id": hall_id,
                "event_type": "Marriage",
                "preferred_start_date": f"{day}T08:00",
                "preferred_end_date": f"{day}T18:00",
                "guest_count": 250,
                "message": "Interested in booking for our family wedding.",
            },
        )
        self.assertEqual(res.status_code, 201, res.get_json())
        enq_id = res.get_json()["data"]["enquiry"]["id"]
        self.assertEqual(res.get_json()["data"]["enquiry"]["status"], "pending")

        delete_customer = self.client.delete(
            f"/api/admin/customers/{cust1['id']}",
            headers=self.auth_header(admin_token),
        )
        self.assertEqual(delete_customer.status_code, 409)

        # Submitting an enquiry does NOT block the availability calendar
        avail = self.client.get(f"/api/halls/{hall_id}/availability").get_json()["data"]
        self.assertEqual(len(avail["bookings"]), 0)

        # Customer 2 cannot view or cancel Customer 1's enquiry
        other_view = self.client.get(f"/api/enquiries/{enq_id}", headers=self.auth_header(cust2_token))
        self.assertEqual(other_view.status_code, 403)

        # Admin marks contacted, then confirms enquiry -> creates 1 booking
        contacted = self.client.patch(
            f"/api/admin/enquiries/{enq_id}/contacted",
            headers=self.auth_header(admin_token),
            json={"admin_response": "Spoke with owner."},
        )
        self.assertEqual(contacted.status_code, 200)

        confirm = self.client.post(
            f"/api/admin/enquiries/{enq_id}/confirm",
            headers=self.auth_header(admin_token),
            json={
                "start_datetime": f"{day}T08:00",
                "end_datetime": f"{day}T18:00",
                "admin_response": "Owner confirmed full day.",
            },
        )
        self.assertEqual(confirm.status_code, 201, confirm.get_json())

        # Duplicate confirmation on the same enquiry must fail with 409
        dup_confirm = self.client.post(
            f"/api/admin/enquiries/{enq_id}/confirm",
            headers=self.auth_header(admin_token),
            json={"start_datetime": f"{day}T08:00", "end_datetime": f"{day}T18:00"},
        )
        self.assertEqual(dup_confirm.status_code, 409)

        # Calendar now reflects confirmed booking
        avail_after = self.client.get(f"/api/halls/{hall_id}/availability").get_json()["data"]
        self.assertEqual(len(avail_after["bookings"]), 1)

        # Customer cannot delete hall that now has enquiry/booking history
        del_hall = self.client.delete(f"/api/admin/halls/{hall_id}", headers=self.auth_header(admin_token))
        self.assertEqual(del_hall.status_code, 409)
