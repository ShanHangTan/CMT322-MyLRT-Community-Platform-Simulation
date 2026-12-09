# Changes your teammates need to make

These are only the edits that connect your teammates' pages to the new shared structure. Nothing else in their files needs to change because of your work.

## 0. Everyone: move files into `public/`

All HTML files go in `public/`, and images in `public/images/`. Recommended: also move CSS into `public/css/` and JS into `public/js/pages/`, then update the paths.

## 1. Replace the hard-coded navbar with the shared one

In each file below:

1. **Delete** the whole `<nav class="navbar ...">...</nav>` (or `<nav class="admin-navbar">`) block.
2. Put the matching line in its place.
3. Add the stylesheet and script listed after the table.

| File | Replace the `<nav>` with |
|---|---|
| `feedback.html` | `<div id="site-navbar" class="mb-5" data-variant="public" data-active="feedback" data-require-role="member"></div>` |
| `tracker.html` | `<div id="site-navbar" class="mb-4" data-variant="public" data-active="tracker" data-require-role="member"></div>` |
| `confirmation.html` | `<div id="site-navbar" class="mb-5" data-variant="public" data-require-role="member"></div>` |
| `admin-monitoring.html` | `<div id="site-navbar" data-variant="admin" data-active="analytics" data-require-role="admin"></div>` |
| `admin-ticket.html` | `<div id="site-navbar" data-variant="admin" data-active="tickets" data-require-role="admin"></div>` |

In every one of those 5 files:

- In `<head>`, add `<link rel="stylesheet" href="css/base.css">` **before** the page's own CSS.
- Before `</body>`, add `<script type="module" src="js/core/navbar.js"></script>`.
- Add Bootstrap Icons if the page doesn't load it yet. `admin-monitoring.html` and `admin-ticket.html` currently don't, which is why their icons are missing:
  `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.1/font/bootstrap-icons.css">`

## 2. Remove the old navbar CSS that would fight the shared navbar

- **`feedback.html` and `confirmation.html`** (inline `<style>`): delete the rules for `.navbar`, `.navbar-brand`, `.brand-logo`, `.navbar .nav-link` and `.nav-link.active`. KEEP their `:root { ... }` block: it sets a different `--radius` (10px) and `--ring` that their form styles rely on.
- **`tracker.html`** (inline `<style>`): delete `.navbar { ... }`, `.navbar .container, .navbar-nav { ... }`, `.navbar a { ... }` and `.nav-link.active { ... }`.
- **`admin-monitoring.css`**:
  - delete `.nav-layout, .nav-links { ... }`, `.nav-layout { ... }`, `.admin-navbar a { ... }` and `.exit-link { ... }`
  - in the `@media (max-width: 650px)` block, delete the `.nav-layout` and `.admin-navbar .nav-link` lines
  - update the first comment, which should now point to `admin.css`

## 3. Admin pages: new shared admin stylesheet

In `admin-monitoring.html` and `admin-ticket.html`, replace:

```html
<link rel="stylesheet" href="admin-announcement.css">
```

with:

```html
<link rel="stylesheet" href="css/base.css">
<link rel="stylesheet" href="css/admin.css">
```

`admin-announcement.css` is now specific to your page. The shared admin styles (cards, page heading, buttons, tables, footer) moved to `admin.css`.

## 4. Links that must point to the merged pages

- `visitor-dashboard.html` → `dashboard.html`
- `visitor-announcement.html` → `announcement.html`
- Any **Sign Out / Secure Logout** link to `login.html`: remove it. The shared navbar already has a working Sign Out button that ends the session.
- `login.html` no longer links to `admin-monitoring.html` directly; admins are redirected there after logging in.

## 5. Login is now real

Pages with `data-require-role` send visitors to `login.html?next=<page>`, and the user returns to that page after logging in. Demo accounts (mock mode):

- Admin: `admin@mylrt.demo` / `Admin@123`
- Member: `member@mylrt.demo` / `Member@123`

## 6. Move inline `<script>` blocks into `.js` files (needed now that the Express server is running)

The server sends a Content-Security-Policy that **blocks JavaScript written inside HTML** (an important XSS protection). Scripts loaded from a file still work.

| File | What to move |
|---|---|
| `feedback.html` | the `<script> ... </script>` block at the bottom → e.g. `js/pages/feedback.js`, loaded with `<script src="js/pages/feedback.js" defer></script>` |
| `admin-monitoring.html` | both inline `<script>` blocks (the Chart.js set-up) → add them to `js/pages/admin-monitoring.js` |

Also check for `onclick="..."` (or any `on...=` attribute) in HTML: those are blocked too. Use `addEventListener` in the `.js` file instead.

`<style>` blocks and `style="..."` attributes still work for now. Moving them into `.css` files would let the policy become stricter, but it isn't required.

Chart.js is loaded from `https://cdn.jsdelivr.net/npm/chart.js`, which is allowed. Pinning a version, e.g. `https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js`, is safer than "latest".

## 7. Run the site through the server, not Live Server

Start the site with `npm run dev` and open `http://localhost:3000` (see `BACKEND-GUIDE.md`). Their pages still use `localStorage` (`ticket.js`) until the ticket API is built; that keeps working.
