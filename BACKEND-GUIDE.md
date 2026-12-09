# Express backend guide (myLRT)

Supabase Password: new322CmTproject

User Credentials:
(If you're creating a new account please remember the password)
(In Supabase, the passwords are hashed for security purposes)
| Role | Email                      | Password              | Security Key     |
Admin   admin@mylrt.demo            Admin@123                Jalan MYLRT
Admin   admin2@gmail.com            AdminTAN@123             Cheng
Member  drnicolewatterson@gmail.com TheAmazingWorld0fGumb@ll Elmore Junior High
Member  member@mylrt.demo           Member@123               comel
Member  emanuel@gmail.com           justicef0rbl@ck          Black Person

## Part 1: what the backend does

Until now the pages used `mock-backend.js`, which saved everything in the browser. That was a pretend server: anyone could edit their own browser storage and make themselves "admin".

Now a real server (Node.js + Express) sits between the browser and the database:

```
Browser (public/ pages)
   │  fetch('/api/...')  + session cookie + X-CSRF-Token header
   ▼
Express server (src/)                 runs on your computer now, on Render later
   │  1. security headers, rate limit
   │  2. who is this? (session)        3. are they allowed? (role)
   │  4. is the data valid? (zod)      5. do the work (service)
   ▼
Supabase: Postgres (tables) + Storage (photos)
```

The same Express app also sends the HTML/CSS/JS files, so the website and the API share one address. That means no CORS setup, and the cookie works simply.

`public/js/core/config.js` now has `useMockBackend: false`. The pages talk to the real server, and **no page code had to change**. That's why every page talked only to `api.js` from the start.

---

## Part 2: the folder structure (layered architecture)

```
mylrt/
├── package.json         the project's name, scripts and the packages it needs
├── .env.example         a template for your secrets (the real .env is never committed)
├── .gitignore           files Git must ignore (.env, node_modules, uploads)
├── public/              the front end (unchanged except config.js)
└── src/
    ├── server.js        starts the server
    ├── app.js           puts all the pieces together, in order
    ├── config/          settings: env.js (secrets), db.js (connection pool), constants.js
    ├── routes/          which URL goes to which controller
    ├── middleware/      checks that run BEFORE the controller (security, login, role, upload...)
    ├── controllers/     read the request → call the service → send the response
    ├── services/        the business rules and steps (e.g. upload photo, then save, then delete old photo)
    ├── repositories/    the ONLY files with SQL in them
    ├── validators/      the rules for valid input (same as the forms)
    └── utils/           small helpers (HttpError, mappers, session helpers)
```

Each layer only talks to the one below it:

```
route → (middleware) → controller → validator + service → repository → database
```

For the report this is a **layered (MVC-style) architecture**:
- **Model** = repositories + database
- **View** = the `public/` pages
- **Controller** = controllers
- The services hold the business logic in between.

Each part can be changed without touching the others. For example, switching databases would only change the repositories.

### Following one request, step by step

When the admin presses **Publish**, this happens:

1. `api.js` sends `POST /api/admin/announcements` as multipart form data, with the session cookie and the `X-CSRF-Token` header.
2. `app.js`:
   - `securityHeaders` adds the CSP and the other security headers.
   - The request goes to `/api`.
3. `routes/index.js`:
   - The rate limiter checks it.
   - The session middleware loads `req.session.user` from the `session` table.
   - The CSRF check compares the header with the token in the session.
4. `routes/announcement.routes.js`:
   - `requireRole('admin')` checks the role. A member gets 403, a visitor 401.
   - `announcementUpload` (multer) reads the fields and the photo.
5. `controllers/announcement.controller.js` → `create`:
   - `parseOrThrow(announcementSchema, req.body)` checks every rule. If one fails, the answer is 400 and the message is shown in the form.
6. `services/announcement.service.js` → `create`:
   - The photo is uploaded (`storage.service.js` checks the real file bytes).
   - The row is saved.
   - If saving fails, the photo is deleted again.
7. `repositories/announcement.repository.js` → `create`:
   - A parameterised `insert ... values ($1, $2, ...)` runs, with `created_by` set to the admin's id from the session.
8. The response is `201 { announcement }`, and the page shows the success window.

If anything goes wrong at any step, `middleware/error-handler.js` sends a safe message such as `{ error: "..." }`.

---

## Part 3: run it on your computer

### Step 1: install Node.js

Install **Node.js 22 LTS** from nodejs.org. Check it in a terminal (VS Code → Terminal → New Terminal):

```bash
node -v
```

You should see `v22...` or higher.

### Step 2: put the files in place

Your project folder should look like Part 2: `package.json`, `src/`, `db/` and `public/` side by side.

### Step 3: install the packages

In the terminal, inside the `mylrt` folder:

```bash
npm install
```

This reads `package.json` and downloads the packages into `node_modules/`. Never edit that folder, and never commit it.

| Package | What it's for |
|---|---|
| `express` | the web server and routing |
| `pg` | talking to Postgres (parameterised queries) |
| `express-session` + `connect-pg-simple` | sessions, stored in the `session` table |
| `bcrypt` | password hashing |
| `csrf-sync` | CSRF tokens |
| `helmet` | security headers, including the CSP |
| `express-rate-limit` | limits on login/register attempts |
| `zod` | input validation |
| `multer` | reading the photo upload |
| `@supabase/supabase-js` | uploading photos to Supabase Storage |

### Step 4: create your `.env` file (your secrets)

1. Copy `.env.example` and rename the copy to `.env`, in the same folder.
2. Fill it in:
   - **DATABASE_URL**:
     - Supabase → the **Connect** button → **Session pooler** → copy the URI.
     - Replace `[YOUR-PASSWORD]` with your database password.
     - If the password contains special characters such as `@ # / ? %`, either reset it to letters and numbers only, or replace each character with its code (`@` → `%40`, `#` → `%23`, `/` → `%2F`, `?` → `%3F`, `%` → `%25`). Otherwise the address gets cut in the wrong place.
   - **SESSION_SECRET**: run the command below and paste the result.

     ```bash
     node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
     ```

   - **SUPABASE_URL**: Project Settings → API → Project URL.
   - **SUPABASE_SECRET_KEY**: Project Settings → API Keys → the **secret** key (called `service_role` in older projects).
     - If you leave the two Supabase lines empty, photos are saved in a local `uploads/` folder instead. That's handy for a first test.
3. Check that `.env` is listed in `.gitignore` (it is). **Never** share `.env`, commit it or paste it into a chat.

### Step 5: start the server

```bash
npm run dev
```

- You should see `myLRT running at http://localhost:3000`.
- `dev` restarts the server automatically whenever you save a file. `npm start` runs it without restarting (this is what Render uses).
- If you see `Cannot connect to the database`, re-check `DATABASE_URL` (password, special characters, Session pooler URI).
- To stop the server: press Ctrl + C in the terminal.

### Step 6: try it

Open **http://localhost:3000** (not Live Server any more: the pages now need the Express API).

1. The dashboard shows the 5 published announcements **from Supabase**.
2. Open http://localhost:3000/admin-announcement.html while logged out. The **server** sends you to the login page.
3. Log in as `admin@mylrt.demo` / `Admin@123` and create an announcement with a photo.
   - In Supabase → Table Editor → `announcements`, the new row appears.
   - In Storage → `announcement-images`, the photo appears.
4. Log out, register a new member, and look at Table Editor → `users`. You'll see a new row with a `$2b$...` hash.
5. In Table Editor → `session`, you'll see a row appear when you log in and disappear when you log out.
6. In DevTools → Application → Cookies, `mylrt.sid` shows as **HttpOnly**.

To use the mock again without a server (e.g. with Live Server), set `useMockBackend: true` in `public/js/core/config.js`.

---

## Part 4: security techniques (for the report)

| # | Technique | What it stops | Where |
|---|---|---|---|
| 1 | **Password hashing with bcrypt** (cost 12, salted) | stolen passwords if the database leaks | `services/auth.service.js` |
| 2 | **Server-side sessions** in Postgres, cookie `HttpOnly`, `Secure` (on https), `SameSite=Lax`, 2-hour idle timeout | stolen or forged logins | `middleware/session.js` |
| 3 | **Session ID regenerated at login** | session fixation | `controllers/auth.controller.js` |
| 4 | **RBAC**: `requireRole('admin')` on the API, plus a page guard on the HTML pages | members/visitors using admin functions | `middleware/auth.js`, `middleware/page-guard.js` |
| 5 | **CSRF tokens** (synchroniser token pattern) | other sites sending requests as you | `middleware/csrf.js`, `public/js/core/api.js` |
| 6 | **Parameterised SQL queries** (`$1, $2`) | SQL injection | `repositories/*.js`, `config/db.js` |
| 7 | **Input validation on the server** with zod (same rules as the forms); unknown fields dropped (e.g. `role`) | bad data, mass assignment ("make me admin") | `validators/*.js` |
| 8 | **XSS protection**: data rendered with `textContent`, plus a strict **Content-Security-Policy** (no inline scripts) | injected scripts | `middleware/security.js`, `public/js/core/dom.js` |
| 9 | **Rate limiting** (login 10 per 15 min, register 5 per hour) | password guessing, spam accounts | `middleware/rate-limit.js` |
| 10 | **Safe file uploads**: 1 MB limit, type allow-list, real file-bytes check, random file names | malicious files | `middleware/upload.js`, `services/storage.service.js` |
| 11 | **No user enumeration**: same message and same timing for "no such email" and "wrong password" | discovering who has an account | `services/auth.service.js` |
| 12 | **Safe error messages**: details only in the server log | leaking internal information | `middleware/error-handler.js` |
| 13 | **Database rules** (CHECK, UNIQUE, foreign keys) + **RLS** on every table | bad data despite a code bug; the public Supabase API | `db/schema.sql` |
| 14 | **Secrets in environment variables**, `.env` git-ignored | leaked passwords and keys | `config/env.js`, `.gitignore` |

The rubric asks for at least 3. Numbers 1, 2, 5, 6 and 8 are the classic ones to describe in depth, with code screenshots.

### Testing done (for the "Testing" section)

All of these were tested against a local PostgreSQL loaded with the SQL files referring in the SQL Editor of Supabase (53 automated API checks, all passing), plus a browser test of the full flow:

- visitor / member / admin access to every API route and protected page
- login without a CSRF token or with a forged one → 403
- wrong password vs unknown email → the same 401 message
- registering with `"role": "admin"` → still creates a member
- duplicate email → 409
- a weak password → 400
- publishing without a description or pin, or with a pin outside Penang → 400
- an HTML file renamed to `.png` → refused; a photo over 1 MB → refused
- drafts and scheduled announcements → 404 for the public
- path tricks (`/../src/...`, `/.env`, `/Admin%2Dannouncement.html`) → blocked
- the 11th failed login → 429
- after logout, admin routes → 401

You can repeat the important ones by hand and screenshot them: the DevTools Network tab shows each status code.

**Not tested here:** the live Supabase Storage upload (this test machine can't reach Supabase). Step 6 above checks it on your computer.