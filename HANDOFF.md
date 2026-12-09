# myLRT: handoff notes for a new chat

Paste this file, or upload it, at the start of the new chat together with `mylrt-frontend.zip` and your teammates' current files.

---

## 1. Project overview

**myLRT**: a community platform simulation for the **Penang LRT Mutiara Line** construction (Malaysia). It is a university web development assignment for a team of students.

**Roles**
- **Public visitor**: views announcements and the live map.
- **Registered community member**: everything a visitor can do, plus submit feedback tickets and track them.
- **Administrator** (project team or government body): publishes announcements, manages tickets and views analytics.

**Stakeholders**: residents, commuters, local businesses, the project team (admin) and government bodies (admin).

**Modules**
1. **Construction Information & Announcement Management**: MY PART. Admins publish road conditions, closures, disruptions and safety warnings; the public views them on the dashboard and the map.
2. **Community Feedback Submission Portal** (teammate): `feedback.html`, `confirmation.html`.
3. **Real-Time Ticket Tracking** (teammate): `tracker.html`, `tracker.js`, `ticket.js`.
4. **Executive Monitoring & Analytics** (teammate): `admin-monitoring.html`/`.css`/`.js`, `admin-ticket.html`/`.js`, using Chart.js.

**Minor features**: registration with client-side validation, role-based navigation, the station timeline and route on the dashboard.

**My files**: `dashboard.html`/`.css`, `announcement.html`/`.css`, `admin-announcement.html`/`.css`, `login.html`, `register.html`, plus the new `map.html` and all shared core JS.

## 2. Tech stack (decided)

- **Front end**: HTML5, CSS3, Bootstrap 5.3.0, Bootstrap Icons 1.11.1, Chart.js, Leaflet 1.9.4 with OpenStreetMap tiles, and vanilla JS ES modules. Pages talk to the server with `fetch`.
- **Backend (BUILT for auth + announcements, see `BACKEND-GUIDE.md`)**: Node.js + Express. The same Express app serves `public/` as static files, so everything is on one origin: no CORS needed, and cookies can be `SameSite`.
- **Database**: Supabase Postgres. A Supabase organisation and project have been created; nothing is inside yet. Images go in Supabase Storage.
- **Hosting**: Render web service, which provides SSL. The free tier sleeps when idle, so the front end has loading states.
- **Auth (decided)**: my own `users` table, **bcrypt** password hashing, and **express-session** with a secure httpOnly cookie, with sessions stored in Postgres (e.g. `connect-pg-simple`). Supabase Auth is NOT used.
  - Public registration always creates `role = 'member'`.
  - Admin accounts are seeded by SQL.
  - Roles are `member` and `admin`; a visitor is anyone not logged in.

## 3. Rubric (standard web development)

- Deployed live, publicly accessible, responsive, and stable without runtime errors.
- Session management: login/logout with role-based access control (RBAC), fully implemented.
- Session tracking (secure cookies or server sessions) used appropriately.
- At least 3 security techniques properly implemented (password hashing, input sanitisation, CSRF/XSS protection, parameterised queries...), showing strong security awareness.
- Clean, documented, modular code; industry practice (MVC or layered architecture, clear folders, reusable components, consistent Git history).
- **Report**: A4, Times New Roman. Sections: Part A, Introduction, System Architecture, Session Management, Security Techniques, Testing/Screenshots, Conclusion. Labelled diagrams and code screenshots, with citations.

## 4. Done so far (front end of my part, in `mylrt-frontend.zip`)

```
public/
├── dashboard.html  announcement.html  map.html  admin-announcement.html  login.html  register.html
├── css/  base.css dashboard.css announcement.css map.css auth.css admin.css admin-announcement.css
└── js/
    ├── core/        config.js api.js mock-backend.js api-error.js navbar.js format.js dom.js geocode.js
    ├── components/  announcement-card.js announcement-map.js location-picker.js map-base.js
    └── pages/       dashboard.js announcement.js map.js admin-announcement.js login.js register.js auth-shared.js
```

- **Data layer**:
  - All pages call `api` from `js/core/api.js`.
  - `config.js` has `useMockBackend: true`, so `mock-backend.js` (localStorage + sessionStorage) is used.
  - Setting it to `false` switches to the real `fetch` client, which is already written: it sends `credentials: 'same-origin'`, an `X-CSRF-Token` header on non-GET requests, and turns failures into `ApiError(status, message, details)`.
  - `// BACKEND:` comments mark the remaining server work.
- **Role-based navbar** (`navbar.js`): a placeholder `<div id="site-navbar" data-variant="public|admin" data-active="..." data-require-role="member|admin">` is filled in by JS. Exports `navbarReady` → `{ user, allowed }`.
- **Merged pages**: `visitor-dashboard.html` and `visitor-announcement.html` were removed and merged into `dashboard.html` and `announcement.html`.
- **Dashboard**: scrollable announcement panel with search and type/period filters; priority and timing badges.
- **Announcement page**:
  - shows the detected address and the construction period
  - mini map: all pins, the current one highlighted; hover only enlarges a pin; clicking opens that announcement
- **Live map** (`map.html`):
  - hover a pin: card with title, date and image
  - click a pin: opens the announcement
  - touch screens: first tap previews, second tap opens
  - sidebar with filters, legend and list
- **Admin page**:
  - Leaflet location picker: click or search, draggable pin; the address is reverse-geocoded with Nominatim (only Penang accepted)
  - remove photo; dates in Malaysia time (+08:00)
  - drafts need only a title; PUBLISHED/ARCHIVED need all fields plus a pin
  - announcements with a future publish time are hidden from the public
- **Login**: real email + password; `?next=` redirect with open-redirect protection.
- **Register**: live validation and a password checklist (8–64 characters, a letter, a number, a symbol).
- **Security already in the front end**:
  - DOM/`textContent` rendering only (XSS-safe)
  - `safeImageUrl` allow-list
  - SRI hashes on CDN files
  - no inline scripts or styles (ready for a CSP)
  - CSRF header; same message for a wrong email or a wrong password
- **Docs**: `FRONTEND-GUIDE.md` (how to run, what changed) and `TEAMMATE-CHANGES.md` (teammates' edits).
- **Tested** with Playwright using local copies of the CDN files and fake map tiles and address lookups (this environment couldn't reach them). No console errors. The real map tiles and Nominatim have not been tested live yet.

### Announcement data shape (JSON, camelCase)

`id, title, noticeType, priority, status, affectedArea, latitude, longitude, description, highlight, advice, imageUrl, publishedAt, startAt, endAt, createdAt, updatedAt`

- `noticeType`: ROAD_CONDITION | ROAD_CLOSURE | SCHEDULED_DISRUPTION | SAFETY_WARNING | PEDESTRIAN_ACCESS | GENERAL_ANNOUNCEMENT
- `priority`: LOW | MEDIUM | HIGH | CRITICAL
- `status`: DRAFT | PUBLISHED | ARCHIVED
- Create/update are sent as multipart form data: the fields above plus `image` (file) and `removeImage` (boolean).

### Planned API (the client already calls these)

```
GET  /api/auth/csrf-token          -> { csrfToken }
GET  /api/auth/me                  -> { user } | 401
POST /api/auth/login               { email, password }            -> { user }
POST /api/auth/register            { fullName, email, password }  -> { user }  (409 + details.field='email' if taken)
POST /api/auth/logout              -> 204
GET  /api/announcements            -> { announcements }   PUBLISHED and published_at <= now(), newest first
GET  /api/announcements/:id        -> { announcement }    404 unless public
GET  /api/admin/announcements      -> { announcements }   admin only, all statuses
POST /api/admin/announcements      multipart              admin only
PUT  /api/admin/announcements/:id  multipart              admin only
```

- Errors use the body `{ error, details? }`.
- Login failures return 401; too many attempts return 429.
- `user` = `{ id, fullName, email, role }`.

## 5. Next steps (in order)

1. **Integrate teammates' files** into `public/`, following `TEAMMATE-CHANGES.md` (shared navbar, `base.css` + `admin.css`, removing old navbar CSS, fixing links).
   - Their pages still use localStorage (`ticket.js` with one sample ticket, `#TK-1042`). They need a ticket API later.
   - Teammate issues seen earlier, which they may fix themselves:
     - `admin-monitoring.js` looks for `#row-status`, which doesn't exist (runtime error)
     - a stray `<<div` in `admin-monitoring.html`
     - `show: inline-flex` typo in `feedback.html`
     - feedback category values (`noise`, `dust`...) don't match the admin labels (`Excessive Noise`...)
     - hard-coded statistics and chart numbers
2. **DONE: Express backend for auth + announcements** (`src/`, see `BACKEND-GUIDE.md`; `useMockBackend` is now false). Original plan below for reference.
   **Express backend, layered structure**:
   ```
   src/ app.js · server.js · config/ · routes/ · controllers/ · services/ · repositories/ (parameterised SQL) · middleware/ (requireAuth, requireRole, csrf, validate, rateLimit, errorHandler) · utils/
   db/ schema.sql · seed.sql
   ```
   Middleware and security:
   - `helmet` with a strict CSP. It must allow: unpkg.com, cdn.jsdelivr.net, fonts.googleapis.com and fonts.gstatic.com; images from tile.openstreetmap.org, Supabase Storage and `data:`; `connect-src` to nominatim.openstreetmap.org.
   - `express-session` with `connect-pg-simple`; cookie `httpOnly`, `secure`, `sameSite: 'lax'`; regenerate the session on login; `app.set('trust proxy', 1)` for Render.
   - CSRF protection (e.g. `csrf-sync`).
   - `bcrypt` (cost 12).
   - `express-rate-limit` on login and register.
   - Validation with `express-validator` or `zod`, using the same rules as the front end.
   - `multer` (memory storage, 1 MB limit, PNG/JPEG/WebP only), uploading to Supabase Storage.
   - Use the `pg` library with parameterised queries, or `@supabase/supabase-js` with the service key kept on the server only.
   - Protect the admin HTML pages on the server too, not only the `/api/admin` routes.
3. **DONE: Supabase schema** (`db/`, see `SUPABASE-GUIDE.md`). Original plan:
   - tables: `users`, `announcements` (`latitude`/`longitude` as double precision, timestamptz columns, CHECK constraints on the enum values), the session table, and tickets (for teammates)
   - seed data: the 7 sample announcements in `mock-backend.js` and the 2 demo accounts
4. **Ticket API** for teammates: submit, track own tickets, admin update status and reply, and analytics counts.
5. **Deployment**: deploy to Render with environment variables (`DATABASE_URL`, `SESSION_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`); Git with feature branches and clear commits.
6. **Report**: architecture diagram, session flow, security table, testing screenshots.
