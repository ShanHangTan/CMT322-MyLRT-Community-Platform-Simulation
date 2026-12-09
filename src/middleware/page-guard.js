/**
 * Server-side protection for the HTML PAGES (the API has its own checks).
 *
 * Without this, anyone could open admin-announcement.html directly; the page would
 * redirect itself, but only after loading. Now the server refuses to send it at all:
 *   - not logged in  -> /login.html?next=<page>
 *   - wrong role     -> that role's home page
 *
 * The session is only looked up for these pages (not for every CSS/JS/image file),
 * which saves a database query on each of those small requests.
 */
import { HOME_BY_ROLE } from '../config/constants.js';

// Page -> roles allowed (keep in step with data-require-role in each HTML file).
const PAGE_ROLES = {
    '/admin-announcement.html': ['admin'],
    '/admin-monitoring.html': ['admin'],
    '/admin-ticket.html': ['admin'],
    '/feedback.html': ['member'],
    '/confirmation.html': ['member'],
    '/tracker.html': ['member']
};

/** "/Admin%2Dannouncement.html" and similar tricks become "/admin-announcement.html" before the check. */
function normalisePath(rawPath) {
    try {
        return decodeURIComponent(rawPath).toLowerCase().replace(/[. ]+$/, '');
    } catch {
        return null; // broken %-encoding
    }
}

export function pageGuard(sessionMiddleware) {
    return (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();

        const pagePath = normalisePath(req.path);
        if (pagePath === null) return res.status(400).send('Bad request');

        const roles = PAGE_ROLES[pagePath];
        if (!roles) return next(); // a public page or file

        sessionMiddleware(req, res, error => {
            if (error) return next(error);
            const user = req.session.user;
            if (!user) {
                const nextPage = req.originalUrl.replace(/^\/+/, ''); // e.g. "admin-announcement.html"
                return res.redirect(`/login.html?next=${encodeURIComponent(nextPage)}`);
            }
            if (!roles.includes(user.role)) {
                return res.redirect(`/${HOME_BY_ROLE[user.role] || 'dashboard.html'}`);
            }
            res.set('Cache-Control', 'no-store'); // don't keep private pages in the browser cache
            next();
        });
    };
}
