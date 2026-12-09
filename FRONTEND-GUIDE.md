# myLRT front end: what changed and how to run it

## Do I have a backend yet?

No. Right now the site runs on a **mock backend** (`public/js/core/mock-backend.js`), which stores data in the browser (`localStorage` / `sessionStorage`) but behaves like the planned Express API:

- only PUBLISHED announcements are public
- only admins can manage announcements
- the same validation rules as the server will have

Every page reads and saves data **only** through `public/js/core/api.js`. Once the Express + Supabase backend exists, set `useMockBackend: false` in `public/js/core/config.js`, and the same calls are sent with `fetch()` to the endpoints listed at the top of `api.js`. No page needs to change.

To find every place that mentions the backend, search the code for `BACKEND:`.

## How to run it

1. Copy your `images/` folder into `public/images/`. You need `logo.png`, `logo-white.png`, `dashboard_LRT.jpg`, `jalan_mac.jpg`, `komtar.jpeg` and `jalan_burma.jpg`.
2. Open the **`public` folder** in VS Code and start **Live Server** on `dashboard.html`.
   - Opening the file by double-clicking (`file://`) will NOT work, because the pages use JavaScript modules.
3. Demo accounts (shown on the login page while in mock mode):
   - Admin: `admin@mylrt.demo` / `Admin@123`
   - Member: `member@mylrt.demo` / `Member@123`
   - You can also register a new member.
4. To reset the demo data: DevTools → Application → Local Storage → delete the `mylrt.mock.*` keys.

The maps load Leaflet and OpenStreetMap tiles from the internet, so you need to be online.

## Folder structure

```
public/
├── dashboard.html          one dashboard for visitors, members and admins (navbar changes by role)
├── announcement.html       one details page (+ mini map)
├── map.html                NEW live map page
├── admin-announcement.html admin create/edit + location picker
├── login.html, register.html
├── css/
│   ├── base.css            shared: colours, navbar, footer, badges, type colours
│   ├── dashboard.css · announcement.css · map.css · auth.css
│   ├── admin.css           shared by ALL admin pages (yours and teammates')
│   └── admin-announcement.css
└── js/
    ├── core/        config · api · mock-backend · navbar · format · dom · geocode · api-error
    ├── components/  announcement-card · announcement-map · location-picker · map-base
    └── pages/       one script per page (+ auth-shared.js for login/register)
```

## Files to delete

These were replaced by the new files:

- `visitor-dashboard.html`, `visitor-announcement.html`: merged into `dashboard.html` / `announcement.html`
- the old root-level `dashboard.css`, `announcement.css`, `admin-announcement.css`: now in `public/css/`

## What changed, by feature

### Role-based navbar (`js/core/navbar.js`)

- One navbar is used on every page. Each role sees different links:
  - Visitor: Dashboard · Live Map · Login / Register
  - Member: adds Submit Feedback · Track Ticket · Sign Out
  - Admin: Dashboard · Live Map · Admin Panel · Sign Out
  - Admin pages have their own admin variant of the navbar.
- `data-require-role="admin"` (or `"member"`) sends anyone without that role to the login page.
  - This only helps users find the right page. The server must also check the role.
- Sign Out now really ends the session, instead of just linking to `login.html`.

### Dashboard

- Announcements now sit in their own **scrollable panel** with:
  - search
  - a type filter
  - a period filter (Active now / Upcoming / Ended)
  - a count of matching announcements
- Each card shows:
  - a type badge, coloured to match the map pin
  - a "High priority" or "Critical" badge
  - an "Active now", "Upcoming" or "Ended" tag
  - the address
- The whole card is clickable.
- The list shows loading, empty and error states. This matters because Render's free tier can take up to a minute to wake up.
- The 3 hard-coded sample cards are gone; the data comes from `api.js`.
- Stations are now `<button>`s, so keyboard users can select them.

### Announcement details page

- Shows an **Affected location** box with the address detected from the admin's pin.
- Shows the priority and timing badges, and the construction period.
- **Mini map** at the bottom:
  - shows every published pin
  - this announcement's pin is bigger and pulses, and the map is centred on it
  - hovering a pin only enlarges it slightly (no hover card)
  - clicking a pin opens that announcement
- The **Back to all announcements** link now goes to `dashboard.html#announcements` instead of `history.back()`, so it also works when the page is opened from a shared link.

### Live map (`map.html`, new navbar link)

- Every published announcement with a pin appears on the map.
- **Hover** a pin: a card shows the image (if any), type, title and published date.
- **Click** a pin: opens the announcement.
- **Phones** (no hover): the first tap shows the card, a second tap opens the announcement.
- The sidebar has:
  - type and period filters
  - a colour legend
  - a clickable list (clicking an item flies the map to its pin), which also helps keyboard and screen-reader users
- The map cannot be dragged outside Penang.

### Admin page

- The free-text "Affected area" field is replaced by a **map pin**. To place it, the admin can:
  - click the map, or
  - search for a road or landmark (this also works by keyboard), then
  - drag the pin to fine-tune it.
- The address is **detected automatically** (OpenStreetMap Nominatim) and shown in a read-only field.
  - **Edit address** lets the admin correct a vague result.
  - Pins outside Penang are rejected.
- PUBLISHED and ARCHIVED announcements require a pin; drafts only need a title.
- New **Remove photo** button.
- Dates are typed and shown in Malaysia time (GMT+8), whatever time zone the computer uses.
- Announcements with a future publish time show as **"Scheduled (not public yet)"** in the library.
- Fixed:
  - the seeder bug that wiped saved announcements
  - the literal `\n` in the highlights placeholder
  - the `<a>` that sat directly inside a `<ul>`

### Login and register

- **Login:** a real email + password form replaces the three role buttons.
  - The page redirects according to the user's role.
  - It supports `?next=` to return to the page the user came from.
  - It supports users who have forgotten their passwords.
  - It shows "You have been signed out" after logging out.
- **Register:**
  - checks every field as you type
  - shows a live password checklist (8 to 64 characters, a letter, a number, a symbol)
  - validates the name format
  - shows a "this email already exists" error under the email field
- New accounts are always **members**. Admin accounts are created by the project team (seeded in the database).

## Security points already in the front end (useful for the report)

| Technique | Where |
|---|---|
| XSS protection: data is inserted with `textContent` / DOM nodes, never `innerHTML` | `js/core/dom.js`, all page scripts |
| Image URL allow-list (blocks `javascript:` and other odd URLs) | `safeImageUrl()` in `js/core/format.js` |
| Open-redirect protection on `?next=` | `safeNextUrl()` in `js/pages/auth-shared.js` |
| Subresource Integrity (SRI) hashes on Bootstrap and Leaflet CDN files | `<link>` / `<script integrity=...>` in every page |
| No inline scripts, inline event handlers or `style=` attributes, so a strict Content-Security-Policy can be added on the server | all HTML pages |
| CSRF token header sent on every POST/PUT | `request()` in `js/core/api.js` |
| Session cookie sent with `credentials: 'same-origin'` (no tokens in localStorage) | `js/core/api.js` |
| Same error for a wrong email or a wrong password (accounts cannot be discovered) | login (server must match) |
| Client-side validation (the server repeats it) | `register.js`, `admin-announcement.js` |

The server side (bcrypt, express-session, helmet CSP, rate limiting, parameterised queries) is the next step.
