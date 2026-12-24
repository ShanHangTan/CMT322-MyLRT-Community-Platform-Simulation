# myLRT — Penang LRT Mutiara Line Community Platform

A full-stack web application built for CMT322 (Web Engineering and Technologies, Group 35, Universiti Sains Malaysia). It lets the public view construction updates for the Penang LRT Mutiara Line, lets registered community members report and track issues, and gives administrators tools to manage notices and complaints.

Live site: https://mylrt.onrender.com/

## Features
- **Public Dashboard & Live Map:** Browse and filter published construction announcements and view affected locations on a Penang map.
- **Account & Feedback Portal:** Member registration, login, password reset, role-based access control, and complaint submission with optional photo uploads (`#TK-XXXX` confirmation).
- **Ticket Tracking:** Members can view only their own submitted tickets, status progress, attached photos, and replies from the project team.
- **Admin Monitoring & Publishing:** Administrators can publish/edit construction notices, review and reply to complaints, view summary charts, and export filtered tickets to CSV.

## Tech Stack
- **Frontend:** HTML5, CSS3, Bootstrap 5, Leaflet, Chart.js, Vanilla JavaScript (ES modules)
- **Backend:** Node.js 22, Express 5, `express-session`, `connect-pg-simple`, `bcrypt`, `csrf-sync`, `zod`, `helmet`, `multer`, `express-rate-limit`
- **Database & Storage:** Supabase (PostgreSQL + Storage)
- **Hosting:** Render

## Project Structure
- `src/` — Express app (`config/`, `routes/`, `middleware/`, `controllers/`, `validators/`, `services/`, `repositories/`, `utils/`)
- `public/` — Static HTML pages, CSS, images, and client-side JS
- `database/` — PostgreSQL `schema.sql` and `seed.sql`
- `tests/` — Automated API/security tests (`tracking.test.js`, `feedback.test.js`, `admin-ticket.test.js`) and UAT checklist
- `render.yaml` — Render deployment configuration

## Running Locally
1. Install dependencies (Node.js 22+):
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your Supabase database URL, session secret, and storage keys.
3. Run `database/schema.sql` and `database/seed.sql` in your PostgreSQL database.
4. Start the server:
   ```bash
   npm run dev
   ```
   Then open `http://localhost:3000`.

## Running Tests
The automated tests use an in-memory PostgreSQL database (`@electric-sql/pglite`), so no `.env` or live database is needed:
```bash
npm test
```

## Team (Group 35)
- **Tan Shan Hang** — Cloud Deployment, Backend Foundation & Announcements
- **Shirwa Abdullahi** — Security, Authentication & Feedback Submission Portal
- **Ahmed H.M. Taha** — Resident Ticket Tracking, Responsive UI & QA
- **Zaid Khan** — Database Schema, Admin Analytics & Ticket Management
