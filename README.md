# HallBook — Full-Stack Marriage Hall Directory & Enquiry Platform

HallBook is a full-stack web application consisting of an **HTML5 / CSS3 / Vanilla JavaScript** single-document frontend (`frontend/index.html`) and an independent **Python Flask + SQLite** REST API backend (`backend/app.py`).

It operates as a centralized marriage hall directory, availability calendar, and enquiry management platform managed by a **single central administrator**, with **no online payments** and **no hall owner login accounts**.

---

## Architecture & Mandatory Execution Model

- **Frontend (independent, no server or build step)**: Open `frontend/index.html` directly in Google Chrome or File Explorer (`file:///.../frontend/index.html`).
- **Backend (API-only server)**: Run `python app.py` inside `backend/`. It listens on `http://127.0.0.1:5000` (`API base URL: http://127.0.0.1:5000/api`) and handles REST endpoints, SQLite persistence, JWT Bearer authentication, and `/uploads/halls/` image serving. Flask does **not** serve or auto-open the frontend.
- **Local `file://` CORS Note**: Because pages opened from `file://` send `Origin: null`, the local demonstration CORS configuration explicitly allows `"null"` alongside `http://127.0.0.1:5000` and `http://localhost:5000`. All protected routes validate `Authorization: Bearer <JWT>` tokens and roles on the server. `Origin: null` support is intended strictly for local academic demonstrations and is disabled when `HALLBOOK_ENV=production`.
- **Timezone**: All booking, enquiry, and availability intervals use `Asia/Kolkata` half-open intervals (`existing_start < requested_end AND existing_end > requested_start`).

---

## Windows Setup & Running Instructions

### 1. Start the Python Flask Backend

```powershell
cd backend
python -m pip install -r requirements.txt
python -m scripts.seed_demo_data
python app.py
```

- On first startup, `app.py` automatically creates `backend/database/`, `backend/database/hallbook.db`, all tables & indexes (`schema.sql`), `backend/uploads/halls/`, and the single central administrator account.
- Customer registrations are committed to the SQLite `users` table. If a customer appears in the admin customer list but not in your SQLite viewer, use the exact database path printed in the backend startup banner (`HALLBOOK_DB_PATH` can override the default) and refresh/reopen that file in the viewer.
- Running `python -m scripts.seed_demo_data` is optional and **idempotent** (safe to run more than once without creating duplicates). It populates 6 fictional hall owners, 13 marriage halls across Trichy, Chennai, Madurai, Coimbatore, Thanjavur, and Salem, 6 customers, sample enquiries, bookings, blocked dates, and contact messages, and copies local sample photos into `backend/uploads/halls/`.
- Running `python app.py` does **not** reset existing database data on restart.

### 2. Open the Frontend

Double-click `frontend/index.html` in Windows File Explorer, or open its `file://` path directly in Google Chrome / Microsoft Edge.

---

## Demo Login Credentials (Local Academic Demonstration Only)

| Role | Email | Password | Notes |
| --- | --- | --- | --- |
| **Central Administrator** | `admin@gmail.com` | `Admin123` | Auto-created on first DB init (configurable via env vars) |
| **Customer** | `user@hallbook.test` | `User123` | Created by `python -m scripts.seed_demo_data` |

> **Security Note**: Default credentials are strictly for local academic demonstration. In production (`HALLBOOK_ENV=production`), explicit `HALLBOOK_JWT_SECRET`, `HALLBOOK_ADMIN_EMAIL`, and a strong `HALLBOOK_ADMIN_PASSWORD` are required.

To recover/reset the administrator password locally:

```powershell
cd backend
python -m scripts.seed_admin --reset-password
```

---

## College Computer Laboratory Portability

- **Portable Relative Paths**: All backend paths use `pathlib` relative to `backend/` (no hardcoded `D:\` or user profile paths).
- **Transferring Data to Another PC**: Copy `backend/database/hallbook.db` and `backend/uploads/halls/` along with the project folder to preserve all halls, images, enquiries, bookings, and users.
- **Optional Offline Wheelhouse Installation**:
  On a PC with internet matching the lab's Python version and Windows architecture:
  ```powershell
  mkdir wheelhouse
  python -m pip download -r backend\requirements.txt -d wheelhouse
  ```
  On an offline lab PC:
  ```powershell
  cd backend
  python -m pip install --no-index --find-links ..\wheelhouse -r requirements.txt
  ```

---

## Backend Automated Tests

Tests use isolated temporary SQLite databases and upload directories (`unittest`):

```powershell
cd backend
python -m unittest discover -s tests -v
```

---

## REST API Overview (`http://127.0.0.1:5000/api`)

### Health & Uploads
- `GET /api/health` — Backend status and SQLite connectivity check
- `GET /uploads/halls/<filename>` — Serves uploaded hall images safely

### Authentication (`/api/auth`)
- `POST /api/auth/register` — Customer registration
- `POST /api/auth/login` — Customer login (returns JWT Bearer token)
- `POST /api/auth/admin/login` — Single central administrator login
- `GET /api/auth/me` — Current authenticated user/admin profile
- `PUT /api/auth/profile` — Update profile
- `PUT /api/auth/change-password` — Update password
- `POST /api/auth/logout` — Revoke active JWT token

### Public Halls & Availability (`/api/halls`)
- `GET /api/halls` — Active halls with search, city, capacity, price, AC, parking, event type, date, sort & pagination
- `GET /api/halls/featured` — Featured active halls
- `GET /api/halls/locations` — Active cities and hall counts
- `GET /api/halls/{id}` — Full public hall details & sample owner contact
- `GET /api/halls/{id}/availability` — Booked/blocked/open availability (without customer PII)
- `GET /api/halls/{id}/related` — Related active halls

### Customer Enquiries (`/api/enquiries` & `/api/user/dashboard`)
- `POST /api/enquiries` — Submit hall enquiry (does not reserve dates)
- `GET /api/enquiries/my` — Customer's own enquiries
- `GET /api/enquiries/{id}` — Customer enquiry detail (owner-checked)
- `PATCH /api/enquiries/{id}/cancel` — Cancel `pending` or `contacted` enquiry
- `GET /api/user/dashboard` — Customer enquiry counts & upcoming confirmed events

### Contact & List Your Hall (`/api/contact`)
- `POST /api/contact` — General customer contact message
- `POST /api/contact/list-your-hall` — Owner hall listing request (saved for manual admin review)

### Central Administrator Endpoints (JWT `role=admin`)
- **Halls & Images**: `GET/POST /api/admin/halls`, `GET/PUT/DELETE /api/admin/halls/{id}`, `PATCH .../status`, `PATCH .../featured`, `POST /api/admin/halls/{id}/images`, `DELETE .../images/{image_id}`, `PATCH .../cover-image`
- **Hall Owners**: `GET/POST /api/admin/owners`, `GET/PUT/DELETE /api/admin/owners/{id}`, `GET /api/admin/owners/{id}/halls`
- **Enquiries**: `GET /api/admin/enquiries`, `GET /api/admin/enquiries/{id}`, `PATCH .../contacted`, `PATCH .../reject`, `PATCH .../cancel`, `PATCH .../response`, `POST .../confirm` (atomic `BEGIN IMMEDIATE` booking creation)
- **Bookings**: `GET /api/admin/bookings`, `POST /api/admin/bookings/manual`, `GET/PUT /api/admin/bookings/{id}`, `PATCH .../cancel`, `PATCH .../complete`
- **Availability**: `GET /api/admin/availability`, `POST /api/admin/availability/block`, `DELETE /api/admin/availability/block/{id}`
- **Customers**: `GET /api/admin/customers`, `GET /api/admin/customers/{id}`, `GET .../enquiries`, `PATCH .../status`, `DELETE /api/admin/customers/{id}` (only when no enquiries or bookings are linked)
- **Contact Inbox**: `GET /api/admin/contact-messages`, `GET /api/admin/contact-messages/{id}`, `PATCH .../status`, `PATCH .../response`
- **Dashboard & Reports**: `GET /api/admin/dashboard`, `GET /api/admin/reports/overview`, `monthly-enquiries`, `hall-wise`, `location-wise`, `upcoming-events`
