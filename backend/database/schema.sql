-- HallBook SQLite Schema
-- Monetary columns (rental_price, rental_amount) store integer minor units (paise = INR * 100)
-- to avoid floating-point rounding discrepancies.

CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    phone TEXT NOT NULL,
    address TEXT NOT NULL,
    city TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hall_owners (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_name TEXT NOT NULL,
    business_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    whatsapp_number TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    business_address TEXT NOT NULL,
    city TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS halls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    hall_name TEXT NOT NULL,
    description TEXT NOT NULL,
    address TEXT NOT NULL,
    city TEXT NOT NULL,
    seating_capacity INTEGER NOT NULL CHECK (seating_capacity > 0),
    dining_capacity INTEGER NOT NULL CHECK (dining_capacity > 0),
    ac_type TEXT NOT NULL CHECK (ac_type IN ('AC', 'Non-AC')),
    parking_capacity INTEGER NOT NULL DEFAULT 0 CHECK (parking_capacity >= 0),
    number_of_rooms INTEGER NOT NULL DEFAULT 0 CHECK (number_of_rooms >= 0),
    rental_price INTEGER NOT NULL CHECK (rental_price >= 0),
    facilities TEXT NOT NULL DEFAULT '[]',
    suitable_events TEXT NOT NULL DEFAULT '[]',
    cover_image TEXT NOT NULL DEFAULT '',
    is_featured INTEGER NOT NULL DEFAULT 0 CHECK (is_featured IN (0, 1)),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (owner_id) REFERENCES hall_owners (id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS hall_images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    hall_id INTEGER NOT NULL,
    image_path TEXT NOT NULL,
    alt_text TEXT NOT NULL DEFAULT '',
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (hall_id) REFERENCES halls (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS enquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    enquiry_reference TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL,
    hall_id INTEGER NOT NULL,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    event_type TEXT NOT NULL,
    preferred_start_date TEXT NOT NULL,
    preferred_end_date TEXT NOT NULL,
    guest_count INTEGER NOT NULL CHECK (guest_count > 0),
    additional_requirements TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'contacted', 'confirmed', 'rejected', 'cancelled')),
    admin_response TEXT NOT NULL DEFAULT '',
    rejection_reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT,
    FOREIGN KEY (hall_id) REFERENCES halls (id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_reference TEXT NOT NULL UNIQUE,
    enquiry_id INTEGER UNIQUE,
    user_id INTEGER,
    hall_id INTEGER NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_email TEXT NOT NULL DEFAULT '',
    event_type TEXT NOT NULL,
    start_datetime TEXT NOT NULL,
    end_datetime TEXT NOT NULL,
    guest_count INTEGER NOT NULL CHECK (guest_count > 0),
    rental_amount INTEGER NOT NULL DEFAULT 0 CHECK (rental_amount >= 0),
    booking_source TEXT NOT NULL CHECK (booking_source IN ('enquiry', 'manual')),
    status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'completed', 'cancelled')),
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (enquiry_id) REFERENCES enquiries (id) ON DELETE RESTRICT,
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
    FOREIGN KEY (hall_id) REFERENCES halls (id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS blocked_dates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    hall_id INTEGER NOT NULL,
    start_datetime TEXT NOT NULL,
    end_datetime TEXT NOT NULL,
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (hall_id) REFERENCES halls (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS contact_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message_type TEXT NOT NULL CHECK (message_type IN ('general', 'hall_listing')),
    name TEXT NOT NULL,
    business_name TEXT NOT NULL DEFAULT '',
    hall_name TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'unread' CHECK (status IN ('unread', 'read', 'resolved')),
    admin_response TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS revoked_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    jti TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    revoked_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_halls_city ON halls (city);
CREATE INDEX IF NOT EXISTS idx_halls_active_featured ON halls (is_active, is_featured);
CREATE INDEX IF NOT EXISTS idx_halls_owner_id ON halls (owner_id);
CREATE INDEX IF NOT EXISTS idx_hall_images_hall_id ON hall_images (hall_id);
CREATE INDEX IF NOT EXISTS idx_enquiries_user_id ON enquiries (user_id);
CREATE INDEX IF NOT EXISTS idx_enquiries_hall_id ON enquiries (hall_id);
CREATE INDEX IF NOT EXISTS idx_enquiries_status ON enquiries (status);
CREATE INDEX IF NOT EXISTS idx_bookings_hall_period ON bookings (hall_id, status, start_datetime, end_datetime);
CREATE INDEX IF NOT EXISTS idx_blocked_dates_hall_period ON blocked_dates (hall_id, start_datetime, end_datetime);
CREATE INDEX IF NOT EXISTS idx_contact_messages_type_status ON contact_messages (message_type, status);
CREATE INDEX IF NOT EXISTS idx_revoked_tokens_jti ON revoked_tokens (jti);
