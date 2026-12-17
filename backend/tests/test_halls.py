"""Hall owner directory, hall CRUD, multipart image upload, and public search/filter tests."""

from tests.test_helpers import HallBookTestCase, make_test_image_bytes


class TestHallsAndImages(HallBookTestCase):
    def test_admin_can_delete_hall_without_history(self):
        admin_token = self.login_admin()
        _, hall_id = self.create_owner_and_hall(admin_token)

        deleted = self.client.delete(
            f"/api/admin/halls/{hall_id}",
            headers=self.auth_header(admin_token),
        )
        self.assertEqual(deleted.status_code, 200, deleted.get_json())

        halls = self.client.get(
            "/api/admin/halls",
            headers=self.auth_header(admin_token),
        ).get_json()["data"]["halls"]
        self.assertFalse(any(hall["id"] == hall_id for hall in halls))

    def test_hall_creation_image_upload_and_public_filtering(self):
        admin_token = self.login_admin()
        _, hall_id = self.create_owner_and_hall(admin_token, "Trichy Palace", "Trichy", 600)
        _, hall2_id = self.create_owner_and_hall(admin_token, "Madurai Heritage", "Madurai", 300)

        # Upload real PNG image
        upload = self.client.post(
            f"/api/admin/halls/{hall_id}/images",
            headers=self.auth_header(admin_token),
            data={"images": (make_test_image_bytes("PNG"), "venue.png")},
            content_type="multipart/form-data",
        )
        self.assertEqual(upload.status_code, 201, upload.get_json())
        hall_data = upload.get_json()["data"]["hall"]
        self.assertEqual(len(hall_data["image_records"]), 1)
        img_url = hall_data["image_records"][0]["url"]
        img_path = "/" + hall_data["image_records"][0]["image_path"]

        # Verify Flask serves the uploaded image file
        served = self.client.get(img_path)
        self.assertEqual(served.status_code, 200)
        served.close()

        # Public listing & filters
        public_all = self.client.get("/api/halls").get_json()["data"]["halls"]
        self.assertEqual(len(public_all), 2)

        trichy_only = self.client.get("/api/halls?city=Trichy&capacity=500").get_json()["data"]["halls"]
        self.assertEqual(len(trichy_only), 1)
        self.assertEqual(trichy_only[0]["hall_name"], "Trichy Palace")

        # Details & related halls
        detail = self.client.get(f"/api/halls/{hall_id}")
        self.assertEqual(detail.status_code, 200)
        self.assertTrue(img_url.endswith(".png"))

        related = self.client.get(f"/api/halls/{hall_id}/related").get_json()["data"]["halls"]
        self.assertEqual(len(related), 1)
        self.assertEqual(related[0]["id"], hall2_id)

        # Deactivating hides hall from public listing
        self.client.patch(
            f"/api/admin/halls/{hall2_id}/status",
            headers=self.auth_header(admin_token),
            json={"is_active": False},
        )
        after_deactivate = self.client.get("/api/halls").get_json()["data"]["halls"]
        self.assertEqual(len(after_deactivate), 1)

    def test_invalid_image_upload_rejected(self):
        admin_token = self.login_admin()
        _, hall_id = self.create_owner_and_hall(admin_token)
        bad = self.client.post(
            f"/api/admin/halls/{hall_id}/images",
            headers=self.auth_header(admin_token),
            data={"images": (b"not-an-image-script", "malware.exe")},
            content_type="multipart/form-data",
        )
        self.assertEqual(bad.status_code, 400)
