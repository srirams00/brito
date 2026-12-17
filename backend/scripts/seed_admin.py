"""Initialize or safely recover the single central administrator account.

Usage:
  python -m scripts.seed_admin
  python -m scripts.seed_admin --reset-password
"""

import argparse
import getpass

from werkzeug.security import generate_password_hash

from config import Config
from database import connect_db, ensure_single_admin, immediate_transaction, now_ist


def main() -> None:
    parser = argparse.ArgumentParser(description="Initialize or reset the single HallBook administrator.")
    parser.add_argument(
        "--reset-password",
        action="store_true",
        help="Interactively reset the existing administrator password for local recovery.",
    )
    args = parser.parse_args()

    from app import create_app

    app = create_app()
    conn = connect_db(app.config["DATABASE_PATH"])
    try:
        ensure_single_admin(conn, app.config)
        if args.reset_password:
            new_pw = getpass.getpass("Enter new administrator password (min 8 chars, letters + digits): ")
            confirm_pw = getpass.getpass("Confirm new administrator password: ")
            if new_pw != confirm_pw or len(new_pw) < 8:
                raise SystemExit("Passwords did not match or were shorter than 8 characters.")
            with immediate_transaction(conn):
                conn.execute(
                    "UPDATE admins SET password_hash = ?, updated_at = ? WHERE id = 1",
                    (generate_password_hash(new_pw), now_ist()),
                )
            print("Administrator password updated successfully.")
        else:
            admin = conn.execute("SELECT id, name, email FROM admins WHERE id = 1").fetchone()
            print(f"Single administrator ready: {admin['name']} <{admin['email']}>")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
