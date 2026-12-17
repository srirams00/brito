"""Authentication, authorization, single-admin, and CORS tests."""

from database import connect_db
from tests.test_helpers import HallBookTestCase


class TestAuthAndSecurity(HallBookTestCase):
    def test_first_time_db_and_single_admin_initialization(self):
        self.assertTrue(self.db_path.exists())
        conn = connect_db(self.db_path)
        try:
            admins = conn.execute("SELECT id, email, password_hash FROM admins").fetchall()
            self.assertEqual(len(admins), 1)
            self.assertEqual(admins[0]["email"], "admin@gmail.com")
            self.assertNotEqual(admins[0]["password_hash"], "Admin123")
        finally:
            conn.close()

    def test_admin_login_and_invalid_credentials(self):
        bad = self.client.post("/api/auth/admin/login", json={"email": "admin@gmail.com", "password": "WrongPassword"})
        self.assertEqual(bad.status_code, 401)
        token = self.login_admin()
        me = self.client.get("/api/auth/me", headers=self.auth_header(token))
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.get_json()["data"]["user"]["role"], "admin")
        self.assertNotIn("password_hash", str(me.get_json()))

    def test_customer_registration_duplicate_prevention_and_authorization(self):
        token, user = self.register_and_login_customer()
        self.assertEqual(user["role"], "customer")

        conn = connect_db(self.db_path)
        try:
            stored_user = conn.execute(
                "SELECT full_name, email FROM users WHERE id = ?",
                (user["id"],),
            ).fetchone()
            self.assertIsNotNone(stored_user)
            self.assertEqual(stored_user["email"], user["email"])
        finally:
            conn.close()

        admin_token = self.login_admin()
        customers = self.client.get(
            "/api/admin/customers",
            headers=self.auth_header(admin_token),
        )
        self.assertEqual(customers.status_code, 200, customers.get_json())
        self.assertTrue(
            any(customer["id"] == user["id"] for customer in customers.get_json()["data"]["customers"])
        )

        dup = self.client.post(
            "/api/auth/register",
            json={
                "full_name": "Another User",
                "email": "cust1@hallbook.test",
                "phone": "9000022222",
                "address": "1 Road",
                "city": "Madurai",
                "password": "Password9",
            },
        )
        self.assertEqual(dup.status_code, 409)

        # Customer must not access administrator endpoints
        forbidden = self.client.get("/api/admin/halls", headers=self.auth_header(token))
        self.assertEqual(forbidden.status_code, 403)

        # Logout revokes JWT token
        out = self.client.post("/api/auth/logout", headers=self.auth_header(token))
        self.assertEqual(out.status_code, 200)
        after_logout = self.client.get("/api/auth/me", headers=self.auth_header(token))
        self.assertEqual(after_logout.status_code, 401)

    def test_admin_can_delete_customer_without_history(self):
        _, user = self.register_and_login_customer()
        admin_token = self.login_admin()

        deleted = self.client.delete(
            f"/api/admin/customers/{user['id']}",
            headers=self.auth_header(admin_token),
        )
        self.assertEqual(deleted.status_code, 200, deleted.get_json())

        conn = connect_db(self.db_path)
        try:
            row = conn.execute("SELECT id FROM users WHERE id = ?", (user["id"],)).fetchone()
            self.assertIsNone(row)
        finally:
            conn.close()

        customers = self.client.get(
            "/api/admin/customers",
            headers=self.auth_header(admin_token),
        ).get_json()["data"]["customers"]
        self.assertFalse(any(customer["id"] == user["id"] for customer in customers))

    def test_deactivated_customer_cannot_login(self):
        cust_token, cust = self.register_and_login_customer()
        admin_token = self.login_admin()
        res = self.client.patch(
            f"/api/admin/customers/{cust['id']}/status",
            headers=self.auth_header(admin_token),
            json={"is_active": False},
        )
        self.assertEqual(res.status_code, 200)
        relogin = self.client.post("/api/auth/login", json={"email": cust["email"], "password": "Pass1234"})
        self.assertEqual(relogin.status_code, 403)
        blocked_me = self.client.get("/api/auth/me", headers=self.auth_header(cust_token))
        self.assertEqual(blocked_me.status_code, 401)

    def test_file_null_origin_cors_and_health(self):
        preflight = self.client.options(
            "/api/halls",
            headers={
                "Origin": "null",
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Headers": "Authorization, Content-Type",
            },
        )
        self.assertIn(preflight.status_code, (200, 204))
        self.assertEqual(preflight.headers.get("Access-Control-Allow-Origin"), "null")

        health = self.client.get("/api/health", headers={"Origin": "null"})
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.get_json()["database"], "connected")
