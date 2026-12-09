# Supabase setup guide (myLRT)

SQL Files used in this guide (Refer Supabase -> SQL Editor -> Private):


All four were tested on PostgreSQL 16 set up like Supabase. Supabase's menu names change now and then, so a button may be named slightly differently.

---

## Part 1: what Supabase is for us

Supabase gives us two things:

1. **A PostgreSQL database** stores the data in tables (like spreadsheets with strict rules).
2. **Storage** keeps the uploaded photos; the database only keeps each photo's link.

We do **not** use Supabase Auth (its login system). Login is ours: the `users` table, bcrypt, and express-session.

Who talks to the database:

```
Browser  ──fetch──>  Express server (Render)  ──SQL──>  Supabase Postgres
                      checks login, role,              stores the data
                      CSRF, validation
```

The browser **never** talks to Supabase directly. That's why the tables have RLS switched on (Part 4, step 6).

---

## Part 2: the table design

### Words first

| Word | Meaning | Example |
|---|---|---|
| **Attribute / column** | one piece of information | `title`, `email` |
| **Row / record** | one item | one announcement |
| **Primary key (PK)** | the column that identifies each row; unique and never empty | `users.id` |
| **Foreign key (FK)** | a column that points at another table's primary key; the database refuses ids that don't exist | `tickets.user_id` → `users.id` |
| **One-to-many (1 ──< N)** | one row on the left links to many on the right | one member, many tickets |
| **JOIN** | a query that combines rows from two tables using a foreign key | ticket + the member's name |
| **CHECK constraint** | a rule the database enforces | `role` must be `member` or `admin` |
| **Index** | a sorted shortcut that makes searches fast | announcements by `status`, `published_at` |

### Diagram (ERD)

GitHub, VS Code (with a Mermaid extension) and mermaid.live can draw this. You can screenshot it for the report's "System Architecture" section. Supabase can also draw it for you (Part 4, step 4).

```mermaid
erDiagram
    users ||--o{ announcements : "creates / edits"
    users ||--o{ tickets : submits
    tickets ||--o{ ticket_updates : "has history"
    users ||--o{ ticket_updates : "makes"

    users {
        uuid id PK
        varchar full_name
        varchar email UK
        text password_hash
        text role
        timestamptz created_at
        timestamptz updated_at
    }
    announcements {
        uuid id PK
        varchar title
        text notice_type
        text priority
        text status
        text affected_area
        float latitude
        float longitude
        text description
        text highlight
        text advice
        text image_url
        timestamptz published_at
        timestamptz start_at
        timestamptz end_at
        uuid created_by FK
        uuid updated_by FK
        timestamptz created_at
        timestamptz updated_at
    }
    tickets {
        uuid id PK
        int ticket_number UK
        text reference_no UK
        uuid user_id FK
        text category
        varchar location
        varchar description
        text image_url
        text status
        timestamptz created_at
        timestamptz updated_at
    }
    ticket_updates {
        bigint id PK
        uuid ticket_id FK
        text status
        varchar message
        uuid updated_by FK
        timestamptz created_at
    }
    session {
        varchar sid PK
        json sess
        timestamp expire
    }
```

`session` stands alone: it has no foreign key (explained in section 5 below).

### 1. `users`: everyone who can log in

| Column | Type | Key / rule | Why |
|---|---|---|---|
| `id` | uuid | **PK**, made automatically | random and unguessable, so the URL can't reveal how many users exist |
| `full_name` | varchar(80) | required, at least 2 characters | same 80 limit as `register.js` |
| `email` | varchar(254) | **UNIQUE**, must be lower case | one account per email; this is what gives the "email already exists" (409) error |
| `password_hash` | text | required, must start with `$2` | a bcrypt hash; the rule makes it impossible to save a plain password by mistake |
| `role` | text | `member` or `admin`, default `member` | used for role-based access control (RBAC) |
| `created_at`, `updated_at` | timestamptz | automatic | `updated_at` is stamped by a trigger whenever the row changes |

Visitors have no row: a visitor is simply someone with no session.

### 2. `announcements`

| Column | Type | Key / rule |
|---|---|---|
| `id` | uuid | **PK** |
| `title` | varchar(150) | required |
| `notice_type` | text | one of the 6 codes in `format.js`; may be empty for drafts |
| `priority` | text | LOW / MEDIUM / HIGH / CRITICAL, default MEDIUM |
| `status` | text | DRAFT / PUBLISHED / ARCHIVED, default DRAFT |
| `affected_area` | text | the address detected from the pin |
| `latitude`, `longitude` | double precision | both or neither; must be inside the Penang box from `config.js` |
| `description`, `highlight`, `advice` | text | required unless DRAFT |
| `image_url` | text | link to the photo in Storage |
| `published_at` | timestamptz | required unless DRAFT; a future time means "scheduled" |
| `start_at`, `end_at` | timestamptz | both or neither, and the end must be after the start |
| `created_by`, `updated_by` | uuid | **FK → users.id**, `on delete set null` |
| `created_at`, `updated_at` | timestamptz | automatic |

The "complete unless draft" rule is the same as the admin form's rule. If the server code ever had a bug, the database would still refuse a half-empty PUBLISHED announcement. This is called **defence in depth**, a good point for the report.

### 3. `tickets`: feedback and tracking

| Column | Type | Key / rule |
|---|---|---|
| `id` | uuid | **PK** (used inside the system) |
| `ticket_number` | integer | **UNIQUE**, counts up by itself from 1042 |
| `reference_no` | text | **UNIQUE**, built by the database: `TK-` + number (TK-1042) |
| `user_id` | uuid | **FK → users.id**, required, `on delete cascade` |
| `category` | text | `noise` / `dust` / `access` / `safety` (the values `feedback.html` already sends) |
| `location` | varchar(200) | required |
| `description` | varchar(2000) | required |
| `image_url` | text | optional photo |
| `status` | text | `submitted` / `under_review` / `resolved`, default `submitted` |
| `created_at`, `updated_at` | timestamptz | automatic |

The name and email are **not** stored here. They're already in `users`, so a JOIN fetches them. Storing them once means they can never disagree. This is called **normalisation**.

There are two kinds of id on purpose:
- `id` (uuid) is used by the system.
- `reference_no` is the short code people read and type into the tracker.

### 4. `ticket_updates`: the history of each ticket

| Column | Type | Key / rule |
|---|---|---|
| `id` | bigint | **PK**, counts up by itself |
| `ticket_id` | uuid | **FK → tickets.id**, `on delete cascade` |
| `status` | text | the status after this change |
| `message` | varchar(1000) | the admin's reply (1000 = the `maxlength` in `admin-ticket.html`); can be empty |
| `updated_by` | uuid | **FK → users.id**, `on delete set null` |
| `created_at` | timestamptz | automatic |

`tickets.status` always holds the **current** status, which is quick to read for lists and charts. `ticket_updates` keeps the **whole story** for the tracking timeline (Submitted → Under review → Resolved). The member sees the latest reply.

### 5. `session`: who is logged in

| Column | Type | Key |
|---|---|---|
| `sid` | varchar | **PK**: the random ID that is also stored in the browser cookie |
| `sess` | json | the session data, e.g. `{ user: { id, role } }` |
| `expire` | timestamp | when it stops being valid (indexed so old sessions are cleaned up quickly) |

The layout is the one the `connect-pg-simple` library expects. It has **no foreign key**, because the user id sits inside the JSON. Sessions are kept in the database rather than in the server's memory so that you stay logged in when Render restarts the server.

### What happens on delete (the `on delete` choices)

| Foreign key | Rule | Why |
|---|---|---|
| `announcements.created_by/updated_by` | `set null` | public information must stay even if an admin account is removed |
| `tickets.user_id` | `cascade` | if a member's account is deleted, their personal complaints go too (privacy) |
| `ticket_updates.ticket_id` | `cascade` | a history entry means nothing without its ticket |
| `ticket_updates.updated_by` | `set null` | keep the history; just forget who wrote that line |

### The joins

| Page | Join | Practice query |
|---|---|---|
| Admin announcement library ("edited by") | `announcements` LEFT JOIN `users` | Q2, Q3 |
| Admin ticket list (submitter's name/email) | `tickets` JOIN `users` | Q4 |
| Ticket tracker timeline | `ticket_updates` JOIN `tickets`, LEFT JOIN `users` | Q5 |
| "My tickets" | `tickets` filtered by the session's user id | Q6 |
| Analytics charts | no join: GROUP BY + count | Q7, Q8 |
| Public dashboard / live map | no join | Q1 |

**INNER JOIN vs LEFT JOIN:**
- A plain `join` keeps only rows that have a match on both sides.
- A `left join` keeps every row from the left table, even with no match; the missing side shows as NULL.
- Use LEFT JOIN where the foreign key may be NULL (`set null` columns).

---

## Part 3: what your teammates will need to change later

Nothing yet; this only matters when their pages switch to the real API:

1. **Feedback form**: `full-name` and `email` should be filled in from the logged-in user (read-only), because tickets take them from `users`. The category values `noise` / `dust` / `access` / `safety` already match.
2. **Admin ticket page**: the dropdowns must send the **codes** (`noise`, `under_review`...) while still showing the labels ("Excessive Noise", "Under Review"), e.g. `<option value="noise">Excessive Noise</option>`. This also fixes the label mismatch noted earlier.
3. **Analytics**: the hard-coded numbers become the results of Q7 and Q8.

---

## Part 4: step by step in the Supabase dashboard

### Step 1: open your project and check the region

1. Go to supabase.com → **Dashboard** → click your project.
2. Note the **region** shown on the project's home page or in **Project Settings → General**.
   - **Southeast Asia (Singapore)** is best for Penang and for a Render server in Singapore.
   - The region can't be changed later. If yours is elsewhere it still works, only slightly slower. Since the project is empty, you could also delete it and create a new one in Singapore.

### Step 2: the database password

- The password you typed when creating the project is the **database password**. Express needs it later.
- Forgotten it? **Project Settings → Database → Reset database password**. Save it in a password manager.
- **Never** put it in Git, in the front end, or in a chat. It goes into Render's environment variables only.

### Step 3: create the tables

1. Left sidebar → **SQL Editor** → **New query** (the `+` button).
2. Open `db/schema.sql` in VS Code, copy **all** of it, paste it into the editor.
3. Click **Run** (or Ctrl + Enter).
4. You should see **"Success. No rows returned"**.
   - If Supabase shows a warning about a "destructive operation", that's only because of the `create or replace function` line; confirm to run.
   - If it says something "already exists", you ran it twice: run `reset.sql`, then `schema.sql` again.
5. Tip: give the query a name like "schema" in the editor's side list, so you can find it later.

### Step 4: look at what you made

1. Sidebar → **Table Editor**: you should see `announcements`, `session`, `ticket_updates`, `tickets` and `users` (all empty for now).
   - Click `announcements` → the column list. The types match Part 2.
2. Sidebar → **Database → Schema Visualizer**: Supabase draws the tables with their foreign key arrows. **Take a screenshot for your report.**

### Step 5: add the sample data

1. SQL Editor → **New query** → paste all of `db/seed.sql` → **Run**.
   - It takes a few seconds, because bcrypt is slow on purpose.
2. Table Editor → `users`: 2 rows. The `password_hash` column starts with `$2a$12$`: no real passwords are stored.
3. `announcements`: 7 rows; `tickets`: 10 rows (TK-1042 to TK-1051); `ticket_updates`: 16 rows.

If `seed.sql` fails with **"function extensions.crypt does not exist"**:
- Sidebar → **Database → Extensions** → search **pgcrypto** → enable it (schema: `extensions`) → run the seed again.
- If part of it had already run, run `reset.sql`, then `schema.sql`, then `seed.sql`.

### Step 6: practise the joins

1. SQL Editor → **New query** → paste `db/practice-queries.sql`.
2. **Highlight one query** (from `select` to its `;`) and press **Run**: only the highlighted part runs. Go through Q1 to Q10.
3. Things to notice:
   - **Q2 vs Q3**: same result now. Change one announcement's `updated_by` to empty (NULL) in the Table Editor and run both again: Q2 loses that row, Q3 keeps it.
   - **Q5**: two joins in one query: the tracking timeline of TK-1042.
   - **Q7**: gives noise 4, safety 3, dust 2, access 1: the real numbers for your teammate's chart.
   - **Q10**: must show a red **error**. That's the database refusing a broken PUBLISHED announcement.

### Step 7: check security (RLS)

`schema.sql` already switched on **Row Level Security** for every table, with no rules (policies) added. This means:
- Supabase's built-in public web API (the Data API, used with the publishable/anon key) gets **nothing** from our tables.
- Our Express server connects as the database owner, which RLS doesn't limit, so it works normally.

To check:
1. Sidebar → **Advisors → Security Advisor**.
   - There should be **no** "RLS disabled in public" errors.
   - Notes like "RLS enabled, no policy" are expected and fine for our design.
2. **Optional, even stricter:** **Project Settings → Data API** → turn the Data API off, since we never use it.

For the report, this is **least privilege**: the only door into the data is our server, which checks login, role and input.

### Step 8: create the photo storage bucket

1. Sidebar → **Storage** → **New bucket**.
2. Fill in:
   - Name: `announcement-images`
   - **Public bucket: ON** (anyone may view announcement photos, which are public anyway)
   - **Restrict file upload size: ON → 1 MB** (same as `CONFIG.maxPhotoBytes`)
   - **Allowed MIME types:** `image/png, image/jpeg, image/webp`
3. Save. Public **viewing** is allowed, but **uploading** is only possible with the secret key, which only our server has.
4. Ticket photos are personal, so your teammates should later make a separate **private** bucket, e.g. `ticket-images`. Not needed now.

### Step 9: find the details Express will need (don't paste them anywhere yet)

We'll use these in the backend step. Just know where they are:

| What | Where | Secret? |
|---|---|---|
| Database connection string | the **Connect** button at the top of the project → **Session pooler** URI (works with Render, which needs IPv4) | **Yes**: it contains your database password |
| Project URL | **Project Settings → API / Data API** | no |
| Secret key (called `service_role` in older projects) | **Project Settings → API Keys** | **Yes**: full access, server only |

Rules for secrets:
- Put them in Render's **Environment** settings and a local `.env` file.
- Add `.env` to `.gitignore` before your first commit.
- Never put them in `public/` (anyone can read front-end files).

---

## Part 5: checklist

- [ ] Region noted, database password saved safely
- [ ] `schema.sql` ran: 5 tables in the Table Editor
- [ ] Schema Visualizer screenshot taken (report)
- [ ] `seed.sql` ran: 2 users, 7 announcements, 10 tickets, 16 updates
- [ ] Practice queries Q1–Q10 run; Q10 gave the expected error
- [ ] Security Advisor: no "RLS disabled" errors
- [ ] `announcement-images` bucket: public, 1 MB, PNG/JPEG/WebP
- [ ] Know where the connection string and secret key are (not shared anywhere)

Next: the Express backend, which connects to this database and replaces the mock backend.
