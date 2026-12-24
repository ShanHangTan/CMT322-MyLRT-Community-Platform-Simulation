/**
 * The ONLY file pages use to read or save data.
 *
 * Every page imports `api` from here, e.g.  const list = await api.announcements.listPublished();
 * Right now `api` points to the mock backend (browser storage). When the Express backend is ready,
 * set CONFIG.useMockBackend = false and the same calls go to the server instead. No page has to change.
 *
 * Planned REST endpoints (BACKEND: implement these in Express):
 *   GET    /api/auth/csrf-token            -> { csrfToken }
 *   GET    /api/auth/me                    -> { user }, or { user: null } for a visitor
 *   POST   /api/auth/login                 { email, password }            -> { user }
 *   POST   /api/auth/register              { fullName, email, password, securityQuestion, securityAnswer } -> { user }
 *   POST   /api/auth/forgot-password/question  { email }                          -> { question }   (NEW)
 *   POST   /api/auth/forgot-password/reset     { email, answer, newPassword }     -> { message }    (NEW)
 *   POST   /api/auth/logout                -> 204
 *   GET    /api/announcements              -> { announcements: [...] }   (PUBLISHED only)
 *   GET    /api/announcements/:id          -> { announcement }          (PUBLISHED only, else 404)
 *   GET    /api/admin/announcements        -> { announcements: [...] }   (admin, all statuses)
 *   POST   /api/admin/announcements        multipart/form-data           (admin)
 *   PUT    /api/admin/announcements/:id    multipart/form-data           (admin)
 *   GET    /api/admin/analytics            -> { analytics }              (admin)
 *   GET    /api/admin/tickets              -> { tickets: [...] }         (admin, optional search, status and category)
 *   GET    /api/admin/export-csv           -> CSV download               (admin, same ticket filters)
 *   GET    /api/admin/tickets/:id          -> { ticket }                (admin, includes history)
 *   PATCH  /api/admin/tickets/:id          -> { ticket }                (admin, includes updated history)
 *   GET    /api/feedback/categories        -> { categories: [...] }      (member)
 *   POST   /api/feedback                   multipart/form-data           (member) -> 201 { ticket }
 */
import { CONFIG } from './config.js';
import { ApiError } from './api-error.js';
import { mockBackend } from './mock-backend.js';

/* ---------- Real HTTP client (used when CONFIG.useMockBackend is false) ---------- */

let csrfTokenPromise = null;

/** Reuse the CSRF token for writes. A failed token request can be retried. */
function getCsrfToken() {
    csrfTokenPromise ??= request('GET', '/auth/csrf-token')
        .then(data => data.csrfToken)
        .catch(error => {
            csrfTokenPromise = null;
            throw error;
        });
    return csrfTokenPromise;
}

/**
 * Send one request to the Express API.
 * - credentials: 'same-origin' sends the httpOnly session cookie automatically.
 * - Non-GET requests carry the X-CSRF-Token header.
 * - Errors become ApiError with the server's message.
 */
async function request(method, path, { json, formData, csv = false } = {}) {
    const headers = { Accept: csv ? 'text/csv' : 'application/json' };
    let body;

    if (json !== undefined) {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(json);
    } else if (formData) {
        body = formData; // the browser sets the multipart boundary itself
    }

    if (method !== 'GET') {
        headers['X-CSRF-Token'] = await getCsrfToken();
    }

    let response;
    try {
        response = await fetch(CONFIG.apiBaseUrl + path, { method, headers, body, credentials: 'same-origin' });
    } catch {
        throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
    }

    // CSV errors still use the normal JSON error handler.
    if (csv && response.ok) return response;
    const data = response.status === 204 ? null : await response.json().catch(() => null);

    if (!response.ok) {
        // A new session gets a new CSRF token, so forget the cached one after auth changes or a CSRF failure.
        if (response.status === 403) csrfTokenPromise = null;
        throw new ApiError(response.status, data?.error || `Request failed (${response.status}).`, data?.details || null);
    }
    return data;
}

/** Turn an announcement payload into multipart form data (needed for the photo upload). */
function toFormData(payload) {
    const formData = new FormData();
    for (const [key, value] of Object.entries(payload)) {
        if (key === 'imageFile') {
            if (value) formData.append('image', value);
        } else {
            formData.append(key, value === null || value === undefined ? '' : String(value));
        }
    }
    return formData;
}

function ticketQuery(filters) {
    const params = new URLSearchParams(filters).toString();
    return params ? '?' + params : '';
}

const httpBackend = {
    auth: {
        async me() {
            try {
                return (await request('GET', '/auth/me')).user;
            } catch (error) {
                if (error.status === 401) return null;
                throw error;
            }
        },
        async login(credentials) {
            const data = await request('POST', '/auth/login', { json: credentials });
            csrfTokenPromise = null; // session was regenerated on the server
            return data.user;
        },
        async register(details) {
            const data = await request('POST', '/auth/register', { json: details });
            csrfTokenPromise = null;
            return data.user;
        },
        async logout() {
            await request('POST', '/auth/logout');
            csrfTokenPromise = null;
        },
        // NEW: forgot password, step 1 -> the question text for this email
        async forgotPasswordQuestion(email) {
            return (await request('POST', '/auth/forgot-password/question', { json: { email } })).question;
        },
        // NEW: forgot password, step 2 -> answer + new password
        async resetPassword(details) {
            await request('POST', '/auth/forgot-password/reset', { json: details });
        }
    },

    tickets: {
        async mine() {
            return (await request('GET', '/tickets/my')).tickets;
        },
        async details(reference) {
            return (await request('GET', '/tickets/' + encodeURIComponent(reference))).ticket;
        }
    },

    adminTickets: {
        async analytics() {
            return (await request('GET', '/admin/analytics')).analytics;
        },
        async list(filters = {}) {
            return (await request('GET', '/admin/tickets' + ticketQuery(filters))).tickets;
        },
        async exportCsv(filters = {}) {
            const response = await request('GET', '/admin/export-csv' + ticketQuery(filters), { csv: true });
            const type = response.headers.get('Content-Type');
            const disposition = response.headers.get('Content-Disposition');
            const filename = /^attachment;\s*filename=("?)(myLRT-tickets-\d{4}-\d{2}-\d{2}\.csv)\1$/i.exec(disposition)?.[2];
            const count = response.headers.get('X-Ticket-Count');
            if (response.status !== 200 || !/^text\/csv;\s*charset=utf-8$/i.test(type) || !filename || !/^\d+$/.test(count)) {
                throw new ApiError(502, 'Invalid CSV response.');
            }
            // Keep the original bytes, including the UTF-8 marker used by Excel.
            const blob = await response.blob();
            if (!blob.size) throw new ApiError(502, 'The CSV file was empty.');
            return { blob, filename, count: Number(count) };
        },
        async details(id) {
            return (await request('GET', '/admin/tickets/' + encodeURIComponent(id))).ticket;
        },
        async update(id, changes, expectedAdminId) {
            // Another tab may have signed in as a different admin since this page opened.
            // Check after obtaining the session's token so a later switch also fails CSRF.
            if (expectedAdminId) {
                await getCsrfToken();
                const active = await httpBackend.auth.me();
                if (active?.role !== 'admin' || active.id !== expectedAdminId) {
                    throw new ApiError(401, 'Your session has changed. Please sign in again.');
                }
            }
            return (await request('PATCH', '/admin/tickets/' + encodeURIComponent(id), { json: changes })).ticket;
        }
    },

    announcements: {
        async listPublished() {
            return (await request('GET', '/announcements')).announcements;
        },
        async getPublished(id) {
            return (await request('GET', `/announcements/${encodeURIComponent(id)}`)).announcement;
        }
    },

    adminAnnouncements: {
        async list() {
            return (await request('GET', '/admin/announcements')).announcements;
        },
        async create(payload) {
            return (await request('POST', '/admin/announcements', { formData: toFormData(payload) })).announcement;
        },
        async update(id, payload) {
            return (await request('PUT', `/admin/announcements/${encodeURIComponent(id)}`, { formData: toFormData(payload) })).announcement;
        }
    },

    feedback: {
        async categories() {
            return (await request('GET', '/feedback/categories')).categories;
        },
        async submit({ category, location, description, photoFile = null, expectedUserId = '' }) {
            const formData = new FormData();
            formData.append('category', category);
            formData.append('location', location);
            formData.append('description', description);
            if (expectedUserId) formData.append('expectedUserId', expectedUserId);
            if (photoFile) formData.append('photo', photoFile);
            return (await request('POST', '/feedback', { formData })).ticket;
        }
    }
};

/** Pages import this. Both backends expose exactly the same functions. */
export const api = CONFIG.useMockBackend ? mockBackend : httpBackend;
export const isMockBackend = CONFIG.useMockBackend;
