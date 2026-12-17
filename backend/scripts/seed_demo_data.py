"""Idempotent demonstration data seeder for HallBook.

Usage:
  cd backend
  python -m scripts.seed_demo_data
"""

import json
import shutil
from datetime import datetime, timedelta
from pathlib import Path

from werkzeug.security import generate_password_hash

from config import BASE_DIR, IST
from database import connect_db, immediate_transaction, now_ist


def _local_day(offset: int) -> str:
    return (datetime.now(IST) + timedelta(days=offset)).strftime("%Y-%m-%d")


def _copy_demo_images(upload_dir: Path) -> list[str]:
    """Copy local frontend venue images into backend/uploads/halls/ for Flask serving."""
    frontend_images = BASE_DIR.parent / "frontend" / "assets" / "images"
    upload_dir.mkdir(parents=True, exist_ok=True)
    source_names = ["hero.jpg"] + [f"venue-{i}.jpg" for i in range(1, 10)]
    stored_paths = []
    for name in source_names:
        src = frontend_images / name
        dest_name = f"demo-{name}"
        dest = upload_dir / dest_name
        if src.is_file() and not dest.exists():
            shutil.copy2(src, dest)
        if dest.exists():
            stored_paths.append(f"uploads/halls/{dest_name}")
    return stored_paths


def seed_demo_data(db_path: Path, upload_dir: Path) -> dict:
    """Insert demo owners, halls, images, customers, enquiries, bookings, blocks, and messages idempotently."""
    conn = connect_db(db_path)
    demo_images = _copy_demo_images(upload_dir)
    now = now_ist()

    owners_seed = [
        ("Sundaram Natarajan", "Cauvery Heritage Venues", "9000010101", "9000010101", "cauvery.venues@hallbook.test", "24 Rockfort Boulevard, Thillai Nagar, Trichy", "Trichy"),
        ("Kavitha Subramanian", "Coromandel Mandapams", "9000010102", "9000010102", "coromandel@hallbook.test", "18 Cathedral Garden Road, Mylapore, Chennai", "Chennai"),
        ("Meenakshi Sundaram", "Vaigai Royal Hospitality", "9000010103", "9000010103", "vaigai.royal@hallbook.test", "71 Anna Nagar Main Road, Madurai", "Madurai"),
        ("Karthikeyan Velusamy", "Kovai Celebrations Group", "9000010104", "9000010104", "kovai.celebrations@hallbook.test", "42 Race Course Road, Coimbatore", "Coimbatore"),
        ("Rajagopalan Iyer", "Chola Heritage Estates", "9000010105", "9000010105", "chola.estates@hallbook.test", "9 Medical College Road, Thanjavur", "Thanjavur"),
        ("Selvakumar Moorthy", "Yercaud Foothills Venues", "9000010106", "9000010106", "yercaud.venues@hallbook.test", "55 Fairlands Main Road, Salem", "Salem"),
    ]

    customers_seed = [
        ("Ananya Menon", "user@hallbook.test", "9000000200", "6 Jasmine Road, Mylapore", "Chennai"),
        ("Praveen Kumar", "user2@hallbook.test", "9000000201", "14 Bharathidasan Salai", "Trichy"),
        ("Divya Lakshmi", "user3@hallbook.test", "9000000202", "22 Bypass Road, KK Nagar", "Madurai"),
        ("Ishaan Nair", "user4@hallbook.test", "9000000203", "31 Avinashi Road, Peelamedu", "Coimbatore"),
        ("Harini Raghavan", "user5@hallbook.test", "9000000204", "8 Palace Road", "Thanjavur"),
        ("Sathish Babu", "user6@hallbook.test", "9000000205", "19 Five Roads", "Salem"),
    ]

    halls_seed = [
        (0, "Cauvery Grand Mahal", "Trichy", "18 Thillai Nagar, Trichy", 750, 360, "AC", 120, 14, 9200000, 1, 1,
         ["Bridal suite", "Centralized AC", "Mandapam stage", "Generator backup", "Catering kitchen", "Wheelchair ramp"],
         ["Marriage", "Reception", "Engagement", "Family function"],
         "A stately marriage hall in the heart of Thillai Nagar featuring granite pillared corridors, a spacious carpeted mandapam, and a separate first-floor dining hall."),
        (1, "The Ivory Pavilion", "Chennai", "19 Mylapore, Chennai", 600, 300, "AC", 90, 12, 11500000, 1, 1,
         ["Bridal suite", "Valet parking", "Sound system", "Stage decor lighting", "Generator backup", "Lift access"],
         ["Marriage", "Reception", "Engagement", "Corporate meeting"],
         "An airy ivory-toned pavilion near Mylapore with tall arched windows, lush verandas, and an acoustic main hall."),
        (2, "Vaigai Palace Mandapam", "Madurai", "20 Anna Nagar, Madurai", 850, 420, "AC", 140, 18, 9800000, 1, 1,
         ["Bridal & groom suites", "Dining hall", "Power backup", "Sound system", "VIP lounge", "Accessible entrance"],
         ["Marriage", "Reception", "Engagement", "Family function"],
         "Inspired by Madurai's classic temple architecture, Vaigai Palace offers a grand column-free celebration floor and 18 guest suites."),
        (3, "Kovai Garden Estate", "Coimbatore", "21 Race Course Road, Coimbatore", 500, 260, "Non-AC", 100, 10, 7400000, 1, 1,
         ["Landscaped lawn", "Covered dining terrace", "Stage", "Catering kitchen", "Parking attendant"],
         ["Marriage", "Reception", "Birthday", "Baby shower", "Family function"],
         "Set beneath mature rain trees along Race Course Road, pairing an open-air ceremony pavilion with a breezy covered dining terrace."),
        (4, "Brihadeeswarar Heritage Hall", "Thanjavur", "22 Medical College Road, Thanjavur", 550, 280, "AC", 85, 12, 7800000, 1, 1,
         ["Traditional mandapam", "Bridal suite", "Dining hall", "Generator backup", "Green room"],
         ["Marriage", "Engagement", "Baby shower", "Family function"],
         "A warm heritage venue blending Thanjavur brass accents with modern cooling and an expansive banana-leaf dining hall."),
        (5, "Shevaroy Crest Convention Hall", "Salem", "23 Fairlands, Salem", 650, 320, "AC", 110, 14, 8200000, 1, 1,
         ["Centralized AC", "Projector & AV", "Stage", "Bridal suite", "Catering kitchen", "CCTV security"],
         ["Marriage", "Reception", "Corporate meeting", "Birthday"],
         "A contemporary convention and wedding venue in Fairlands offering flexible stage partitions and ample vehicle parking."),
        (0, "Srirangam Lotus Courtyard", "Trichy", "24 Srirangam, Trichy", 400, 200, "Non-AC", 60, 8, 5600000, 0, 1,
         ["Open courtyard", "Temple-style stage", "Dining wing", "Changing rooms", "Catering kitchen"],
         ["Marriage", "Engagement", "Baby shower", "Family function"],
         "Located minutes from Srirangam, featuring terracotta verandas, shaded seating, and an adjacent traditional dining wing."),
        (1, "Coromandel Bay Banquet", "Chennai", "25 ECR Neelankarai, Chennai", 450, 240, "AC", 80, 9, 10500000, 0, 1,
         ["Sea-breeze lawn", "AC banquet hall", "Bridal suite", "Sound system", "Valet parking"],
         ["Reception", "Engagement", "Birthday", "Corporate meeting"],
         "A coastal-style banquet hall along East Coast Road suited for sunset engagements and evening receptions."),
        (2, "Meenakshi Emerald Mahal", "Madurai", "26 KK Nagar, Madurai", 350, 180, "AC", 45, 6, 5400000, 0, 1,
         ["AC main hall", "Dining floor", "Bridal room", "Generator backup", "Stage"],
         ["Marriage", "Engagement", "Birthday", "Baby shower"],
         "A refined neighbourhood mahal in KK Nagar offering bright neutral interiors and convenient access for family gatherings."),
        (3, "Nilgiri Breeze Auditorium", "Coimbatore", "27 RS Puram, Coimbatore", 950, 480, "AC", 180, 22, 12800000, 0, 1,
         ["Grand stage", "Centralized AC", "Valet parking", "22 guest rooms", "Catering kitchen", "Lift access"],
         ["Marriage", "Reception", "Corporate meeting", "Family function"],
         "One of RS Puram's largest wedding venues, built for multi-day ceremonies and large receptions with 22 overnight guest suites."),
        (4, "Kaveri Pearl Mandapam", "Thanjavur", "28 Membalam, Thanjavur", 300, 150, "Non-AC", 35, 5, 4200000, 0, 1,
         ["Stage", "Dining area", "Dressing rooms", "Power backup", "Catering space"],
         ["Engagement", "Birthday", "Baby shower", "Family function"],
         "An accessible, budget-friendly community hall near Membalam designed for engagements and milestone family celebrations."),
        (5, "Yercaud View Banquet House", "Salem", "29 Alagapuram, Salem", 250, 130, "AC", 0, 4, 4600000, 0, 1,
         ["AC banquet floor", "Stage lighting", "Sound system", "Bridal suite", "Dining lounge"],
         ["Engagement", "Birthday", "Baby shower", "Corporate meeting", "Other"],
         "A compact city banquet venue with contemporary lighting and an upper dining lounge tailored for receptions and corporate dinners."),
        (1, "Adyar Heritage Pavilion", "Chennai", "30 Adyar, Chennai", 520, 250, "AC", 70, 10, 9600000, 0, 0,
         ["Garden lawn", "AC hall", "Bridal suite", "Generator backup"],
         ["Marriage", "Reception", "Engagement"],
         "A heritage bungalow-style hall currently undergoing seasonal renovation before reopening for upcoming wedding seasons."),
    ]

    try:
        with immediate_transaction(conn):
            # 1. Seed owners idempotently
            owner_ids = []
            for owner in owners_seed:
                existing = conn.execute(
                    "SELECT id FROM hall_owners WHERE business_name = ? AND phone = ?",
                    (owner[1], owner[2]),
                ).fetchone()
                if existing:
                    owner_ids.append(existing["id"])
                else:
                    cur = conn.execute(
                        """
                        INSERT INTO hall_owners (
                            owner_name, business_name, phone, whatsapp_number, email, business_address, city, created_at, updated_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (*owner, now, now),
                    )
                    owner_ids.append(cur.lastrowid)

            # 2. Seed demo customers idempotently
            user_hash = generate_password_hash("User123")
            user_ids = []
            for full_name, email, phone, address, city in customers_seed:
                existing = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
                if existing:
                    user_ids.append(existing["id"])
                else:
                    cur = conn.execute(
                        """
                        INSERT INTO users (full_name, email, phone, address, city, password_hash, is_active, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
                        """,
                        (full_name, email, phone, address, city, user_hash, now, now),
                    )
                    user_ids.append(cur.lastrowid)

            # 3. Seed halls & gallery images idempotently
            hall_ids = []
            for idx, row in enumerate(halls_seed):
                (
                    owner_idx, hall_name, city, address, seating, dining, ac_type,
                    parking, rooms, price_paise, is_featured, is_active,
                    facilities, suitable_events, description,
                ) = row
                existing = conn.execute("SELECT id FROM halls WHERE hall_name = ?", (hall_name,)).fetchone()
                if existing:
                    hall_ids.append(existing["id"])
                    continue

                cover_path = demo_images[idx % len(demo_images)] if demo_images else ""
                cur = conn.execute(
                    """
                    INSERT INTO halls (
                        owner_id, hall_name, description, address, city,
                        seating_capacity, dining_capacity, ac_type, parking_capacity,
                        number_of_rooms, rental_price, facilities, suitable_events,
                        cover_image, is_featured, is_active, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        owner_ids[owner_idx],
                        hall_name,
                        description,
                        address,
                        city,
                        seating,
                        dining,
                        ac_type,
                        parking,
                        rooms,
                        price_paise,
                        json.dumps(facilities),
                        json.dumps(suitable_events),
                        cover_path,
                        is_featured,
                        is_active,
                        now,
                        now,
                    ),
                )
                hall_id = cur.lastrowid
                hall_ids.append(hall_id)

                if demo_images:
                    gallery = [
                        demo_images[idx % len(demo_images)],
                        demo_images[(idx + 2) % len(demo_images)],
                        demo_images[(idx + 5) % len(demo_images)],
                    ]
                    for order, img_path in enumerate(dict.fromkeys(gallery)):
                        conn.execute(
                            """
                            INSERT INTO hall_images (hall_id, image_path, alt_text, display_order, created_at)
                            VALUES (?, ?, ?, ?, ?)
                            """,
                            (hall_id, img_path, f"{hall_name} photo {order + 1}", order, now),
                        )

            # 4. Seed sample enquiries & confirmed enquiry bookings idempotently
            enquiry_specs = [
                (0, 0, 12, "pending", "Marriage", ""),
                (1, 1, 15, "contacted", "Reception", "Shared owner contact details. Awaiting decor schedule confirmation."),
                (2, 2, 18, "confirmed", "Marriage", "Confirmed with Vaigai Royal Hospitality on phone. Full day mandapam reserved."),
                (3, 3, 21, "pending", "Engagement", ""),
                (4, 4, 24, "confirmed", "Marriage", "Owner confirmed availability for morning muhurtham and afternoon dining."),
                (5, 5, 27, "contacted", "Corporate meeting", "Hall manager will share AV setup details shortly."),
                (6, 0, 30, "pending", "Baby shower", ""),
                (7, 1, 33, "rejected", "Reception", "Hall already committed for an offline family wedding on that weekend."),
                (8, 2, 36, "cancelled", "Birthday", "Customer cancelled due to date change."),
                (9, 3, 39, "confirmed", "Marriage", "Confirmed with Kovai Celebrations Group including 20 guest suites."),
                (10, 4, 42, "contacted", "Engagement", "Confirmed parking arrangement; awaiting final guest count."),
                (11, 5, 45, "pending", "Birthday", ""),
                (0, 1, 49, "confirmed", "Reception", "Confirmed evening reception slot with Cauvery Heritage Venues."),
                (1, 0, 54, "cancelled", "Engagement", "Customer selected an alternate date."),
                (2, 3, 60, "pending", "Family function", ""),
            ]

            for idx, (h_idx, u_idx, offset, status, ev_type, resp) in enumerate(enquiry_specs):
                ref = f"ENQ-2026-{1001 + idx:04d}"
                if conn.execute("SELECT 1 FROM enquiries WHERE enquiry_reference = ?", (ref,)).fetchone():
                    continue
                day = _local_day(offset)
                full_day = status == "confirmed" and h_idx in (2, 4, 9)
                start_dt = f"{day}T{'06:00' if full_day else '08:00' if idx % 2 == 0 else '16:00'}"
                end_dt = f"{day}T{'22:00' if full_day else '13:30' if idx % 2 == 0 else '21:30'}"
                cust = customers_seed[u_idx]
                hall_row = conn.execute("SELECT seating_capacity, rental_price FROM halls WHERE id = ?", (hall_ids[h_idx],)).fetchone()
                guests = min(hall_row["seating_capacity"], 120 + 25 * (idx % 7))
                rej = resp if status == "rejected" else ""

                cur = conn.execute(
                    """
                    INSERT INTO enquiries (
                        enquiry_reference, user_id, hall_id, customer_name, customer_email, customer_phone,
                        event_type, preferred_start_date, preferred_end_date, guest_count,
                        additional_requirements, message, status, admin_response, rejection_reason,
                        created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        ref, user_ids[u_idx], hall_ids[h_idx], cust[0], cust[1], cust[2],
                        ev_type, start_dt, end_dt, guests,
                        "Traditional stage floral backdrop." if idx % 3 == 0 else "",
                        "Requesting venue availability and hall owner coordination for our family celebration.",
                        status, resp, rej, now, now,
                    ),
                )
                enq_id = cur.lastrowid
                if status == "confirmed":
                    bk_ref = f"BK-2026-{2001 + idx:04d}"
                    conn.execute(
                        """
                        INSERT INTO bookings (
                            booking_reference, enquiry_id, user_id, hall_id,
                            customer_name, customer_phone, customer_email, event_type,
                            start_datetime, end_datetime, guest_count, rental_amount,
                            booking_source, status, notes, created_at, updated_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'enquiry', 'confirmed', ?, ?, ?)
                        """,
                        (
                            bk_ref, enq_id, user_ids[u_idx], hall_ids[h_idx],
                            cust[0], cust[2], cust[1], ev_type,
                            start_dt, end_dt, guests, hall_row["rental_price"],
                            resp, now, now,
                        ),
                    )

            # 5. Seed manual offline bookings idempotently
            manual_specs = [
                ("BK-2026-9001", 0, "Raghavendra Rao", "9000030301", "Marriage", 6, "06:00", "21:00", 550, "Offline booking reported by Sundaram Natarajan."),
                ("BK-2026-9002", 1, "Lakshmi Narayanan", "9000030302", "Reception", 10, "17:00", "22:30", 420, "Walk-in confirmation recorded by administrator."),
                ("BK-2026-9003", 3, "Senthil Nathan", "9000030303", "Engagement", 14, "09:00", "14:00", 280, "Confirmed directly with Kovai Celebrations Group."),
            ]
            for bk_ref, h_idx, cname, cphone, ev_type, offset, st, et, guests, notes in manual_specs:
                if conn.execute("SELECT 1 FROM bookings WHERE booking_reference = ?", (bk_ref,)).fetchone():
                    continue
                day = _local_day(offset)
                hall_row = conn.execute("SELECT rental_price FROM halls WHERE id = ?", (hall_ids[h_idx],)).fetchone()
                conn.execute(
                    """
                    INSERT INTO bookings (
                        booking_reference, enquiry_id, user_id, hall_id,
                        customer_name, customer_phone, customer_email, event_type,
                        start_datetime, end_datetime, guest_count, rental_amount,
                        booking_source, status, notes, created_at, updated_at
                    ) VALUES (?, NULL, NULL, ?, ?, ?, '', ?, ?, ?, ?, ?, 'manual', 'confirmed', ?, ?, ?)
                    """,
                    (
                        bk_ref, hall_ids[h_idx], cname, cphone, ev_type,
                        f"{day}T{st}", f"{day}T{et}", guests, hall_row["rental_price"],
                        notes, now, now,
                    ),
                )

            # 6. Seed blocked dates idempotently
            block_specs = [
                (0, 3, "00:00", 4, "00:00", "Mandapam polishing and lighting upgrade"),
                (1, 5, "08:00", 5, "16:00", "AC chiller servicing"),
                (2, 9, "00:00", 10, "00:00", "Owner reserved for private family function"),
                (5, 11, "00:00", 12, "00:00", "Scheduled venue maintenance"),
                (9, 16, "09:00", 16, "18:00", "Audio-visual equipment inspection"),
            ]
            for h_idx, d1, t1, d2, t2, reason in block_specs:
                s_dt = f"{_local_day(d1)}T{t1}"
                e_dt = f"{_local_day(d2)}T{t2}"
                if conn.execute(
                    "SELECT 1 FROM blocked_dates WHERE hall_id = ? AND start_datetime = ? AND end_datetime = ?",
                    (hall_ids[h_idx], s_dt, e_dt),
                ).fetchone():
                    continue
                conn.execute(
                    """
                    INSERT INTO blocked_dates (hall_id, start_datetime, end_datetime, reason, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (hall_ids[h_idx], s_dt, e_dt, reason, now, now),
                )

            # 7. Seed contact messages idempotently
            msg_specs = [
                ("hall_listing", "Balakrishnan P", "Thanjavur Royal Mandapams", "Punnai Nallur Grand Mahal", "Thanjavur",
                 "royal.thanjavur@hallbook.test", "9000040401", "List Your Hall Request: Punnai Nallur Grand Mahal",
                 "We have a 600-seat AC wedding hall with 10 guest rooms near Mariamman Koil and would like to list it on HallBook.", "unread"),
                ("hall_listing", "Muthukumar S", "Kongu Mahal Enterprises", "Perundurai Orchid Palace", "Coimbatore",
                 "kongu.mahal@hallbook.test", "9000040402", "List Your Hall Request: Perundurai Orchid Palace",
                 "Interested in publishing our renovated marriage hall and banquet lawn for the upcoming wedding season.", "read"),
                ("general", "Priyadharshini K", "", "", "Chennai",
                 "priya.k@hallbook.test", "9000040403", "Question about multi-day muhurtham enquiries",
                 "Can I submit a single enquiry covering both evening reception and next-day morning wedding ceremony?", "unread"),
            ]
            for mtype, name, bname, hname, loc, email, phone, subj, body, status in msg_specs:
                if conn.execute("SELECT 1 FROM contact_messages WHERE email = ? AND subject = ?", (email, subj)).fetchone():
                    continue
                conn.execute(
                    """
                    INSERT INTO contact_messages (
                        message_type, name, business_name, hall_name, location, email, phone,
                        subject, message, status, admin_response, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)
                    """,
                    (mtype, name, bname, hname, loc, email, phone, subj, body, status, now, now),
                )

        summary = {
            "owners": conn.execute("SELECT COUNT(*) FROM hall_owners").fetchone()[0],
            "halls": conn.execute("SELECT COUNT(*) FROM halls").fetchone()[0],
            "customers": conn.execute("SELECT COUNT(*) FROM users").fetchone()[0],
            "enquiries": conn.execute("SELECT COUNT(*) FROM enquiries").fetchone()[0],
            "bookings": conn.execute("SELECT COUNT(*) FROM bookings").fetchone()[0],
            "blocked_dates": conn.execute("SELECT COUNT(*) FROM blocked_dates").fetchone()[0],
            "contact_messages": conn.execute("SELECT COUNT(*) FROM contact_messages").fetchone()[0],
        }
        return summary
    finally:
        conn.close()


def main() -> None:
    from app import create_app

    app = create_app()
    summary = seed_demo_data(Path(app.config["DATABASE_PATH"]), Path(app.config["HALL_UPLOAD_DIR"]))
    print("HallBook demo data ready:", summary)


if __name__ == "__main__":
    main()
