import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startLocalApp } from './local-app.js';

let app, admin, member, adminHeaders;
before(async () => {
    app = await startLocalApp({ withTrackerTickets: false });
    admin = await app.login('admin');
    member = await app.login('aina');
    adminHeaders = await csrfHeaders(admin);
});
after(async () => app?.close());

// Cascade deletes history too, leaving each PATCH free to manage its own transaction.
beforeEach(() => app.db.exec('DELETE FROM tickets'));

async function csrfHeaders(cookie) {
    const response = await fetch(app.url + '/api/auth/csrf-token', { headers: cookie ? { cookie } : {} });
    const { csrfToken } = await response.json();
    return { cookie: cookie || response.headers.get('set-cookie').split(';')[0], 'X-CSRF-Token': csrfToken };
}

function get(path, cookie) {
    return fetch(app.url + '/api/admin/' + path, { headers: cookie ? { cookie } : {} });
}

async function getAsAdmin(path) {
    const response = await get(path, admin);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return response.json();
}

async function addTicket({ owner = 'Aina', category, status, createdAt = '2026-12-15T10:00:00Z',
    location = 'Komtar', description = 'Construction work near the crossing', imageUrl = null, updatedAt = createdAt }) {
    const { rows } = await app.db.query(`
        INSERT INTO tickets (user_id, category, location, description, status, created_at, image_url, updated_at)
        SELECT id, $2, $3, $4, $5, $6, $7, $8 FROM users WHERE full_name = $1
        RETURNING id, reference_no
    `, [owner, category, location, description, status, createdAt, imageUrl, updatedAt]);
    return rows[0];
}

test('both admin endpoints reject visitors', async () => {
    for (const path of ['analytics', 'tickets']) {
        assert.equal((await get(path)).status, 401);
    }
});

test('both admin endpoints reject signed-in members', async () => {
    for (const path of ['analytics', 'tickets']) {
        assert.equal((await get(path, member)).status, 403);
    }
});

test('an admin sees zero counts and an empty list before any submissions', async () => {
    assert.deepEqual(await getAsAdmin('analytics'), {
        analytics: {
            total: 0,
            byStatus: { submitted: 0, under_review: 0, resolved: 0 },
            byCategory: { noise: 0, dust: 0, access: 0, safety: 0 }
        }
    });
    assert.deepEqual(await getAsAdmin('tickets'), { tickets: [] });
});

test('analytics keeps zero counts for missing statuses and categories', async () => {
    await addTicket({ category: 'access', status: 'submitted' });
    const { analytics } = await getAsAdmin('analytics');
    assert.deepEqual(analytics, {
        total: 1,
        byStatus: { submitted: 1, under_review: 0, resolved: 0 },
        byCategory: { noise: 0, dust: 0, access: 1, safety: 0 }
    });
});

test('analytics counts current tickets across members, ignoring multiple history entries', async () => {
    const ticket = await addTicket({ category: 'noise', status: 'resolved' });
    await addTicket({ category: 'noise', status: 'resolved', owner: 'Ben' });
    await addTicket({ category: 'dust', status: 'under_review' });
    await addTicket({ category: 'safety', status: 'submitted' });
    await addTicket({ category: 'access', status: 'submitted' });
    await app.db.query(`
        INSERT INTO ticket_updates (ticket_id, status, message)
        VALUES ($1, 'submitted', NULL), ($1, 'under_review', 'Checking'), ($1, 'resolved', 'Done')
    `, [ticket.id]);

    const { analytics } = await getAsAdmin('analytics');
    assert.deepEqual(analytics, {
        total: 5,
        byStatus: { submitted: 2, under_review: 1, resolved: 2 },
        byCategory: { noise: 2, dust: 1, access: 1, safety: 1 }
    });
});

test('the admin list orders all members’ tickets by submission time then ticket number, newest first', async () => {
    const first = await addTicket({ category: 'noise', status: 'resolved' });
    const second = await addTicket({ category: 'safety', status: 'under_review', owner: 'Ben' });
    const older = await addTicket({ category: 'access', status: 'submitted', createdAt: '2026-12-01T09:00:00Z' });
    const { tickets } = await getAsAdmin('tickets');
    assert.deepEqual(tickets.map(t => t.referenceNo), [second.reference_no, first.reference_no, older.reference_no]);
});

test('the list returns only dashboard fields and a short issue preview', async () => {
    const description = 'Drilling near the station. '.repeat(10);
    const ticket = await addTicket({ category: 'noise', status: 'under_review', description });
    assert.deepEqual(await getAsAdmin('tickets'), {
        tickets: [{
            id: ticket.id,
            referenceNo: ticket.reference_no,
            category: 'noise',
            location: 'Komtar',
            issue: description.slice(0, 120),
            status: 'under_review',
            createdAt: '2026-12-15T10:00:00.000Z'
        }]
    });
});

async function matchingReferences(filters) {
    const { tickets } = await getAsAdmin('tickets?' + new URLSearchParams(filters));
    return tickets.map(ticket => ticket.referenceNo);
}

test('reference search accepts the ticket code with or without the displayed #', async () => {
    const ticket = await addTicket({ category: 'dust', status: 'submitted' });
    await addTicket({ category: 'noise', status: 'submitted' });
    const ref = ticket.reference_no;
    for (const search of [ref, '#' + ref.toLowerCase(), ref.slice(3), '#' + ref.slice(3)]) {
        assert.deepEqual(await matchingReferences({ search }), [ref]);
    }
});

test('location search trims surrounding spaces and matches part of a name ignoring case', async () => {
    const ticket = await addTicket({ category: 'access', status: 'resolved', location: 'Jalan Macalister' });
    await addTicket({ category: 'access', status: 'resolved' });
    assert.deepEqual(await matchingReferences({ search: '  cALis  ' }), [ticket.reference_no]);
    assert.deepEqual(await matchingReferences({ search: 'Bukit Jambul' }), []);
});

test('description search finds text beyond the 120-character issue preview', async () => {
    const description = 'Roadworks near the station. '.repeat(6) + 'Scaffolding blocks the path.';
    const ticket = await addTicket({ category: 'safety', status: 'under_review', description });
    await addTicket({ category: 'safety', status: 'under_review' });
    assert.deepEqual(await matchingReferences({ search: 'SCAFFOLD' }), [ticket.reference_no]);
});

test('search treats wildcard characters, backslashes and quotes as literal text', async () => {
    const location = "O'Brien Road, 50% blocked at gate A_B\\2 (#4)";
    const ticket = await addTicket({ category: 'access', status: 'submitted', location });
    await addTicket({ category: 'access', status: 'submitted', location: 'Gate AXB' });
    for (const search of ['%', '_', 'A_B', '\\', "O'Brien", '#']) {
        assert.deepEqual(await matchingReferences({ search }), [ticket.reference_no], search);
    }
});

test('search handles SQL punctuation and placeholder-like text as ordinary complaint data', async () => {
    const search = "cost = $1; 'quoted text' -- (estimate)";
    const ticket = await addTicket({ category: 'noise', status: 'submitted', description: 'The sign says ' + search });
    await addTicket({ category: 'noise', status: 'submitted' });
    assert.deepEqual(await matchingReferences({ search }), [ticket.reference_no]);
    assert.deepEqual(await matchingReferences({ search: search + ' extra' }), []);
});

test('each supported status and category works on its own', async () => {
    const noise = await addTicket({ category: 'noise', status: 'submitted' });
    const dust = await addTicket({ category: 'dust', status: 'under_review' });
    const access = await addTicket({ category: 'access', status: 'resolved' });
    const safety = await addTicket({ category: 'safety', status: 'submitted' });

    assert.deepEqual(await matchingReferences({ status: 'submitted' }), [safety.reference_no, noise.reference_no]);
    assert.deepEqual(await matchingReferences({ status: 'under_review' }), [dust.reference_no]);
    assert.deepEqual(await matchingReferences({ status: 'resolved' }), [access.reference_no]);
    for (const [category, ticket] of Object.entries({ noise, dust, access, safety })) {
        assert.deepEqual(await matchingReferences({ category }), [ticket.reference_no]);
    }
});

test('combined filters require all three matches and preserve newest-first ordering and ties', async () => {
    const filters = { category: 'noise', status: 'under_review' };
    const first = await addTicket(filters);
    const second = await addTicket({ ...filters, owner: 'Ben' });
    const older = await addTicket({ ...filters, createdAt: '2026-12-01T09:00:00Z' });
    await addTicket({ ...filters, location: 'Sungai Nibong' });
    await addTicket({ ...filters, category: 'dust' });
    await addTicket({ ...filters, status: 'resolved' });

    assert.deepEqual(await matchingReferences({ ...filters, search: 'Komtar' }),
        [second.reference_no, first.reference_no, older.reference_no]);
});

test('blank search keeps other filters, clearing restores all tickets and analytics stays global', async () => {
    const ticket = await addTicket({ category: 'dust', status: 'resolved' });
    await addTicket({ category: 'safety', status: 'submitted' });
    const all = await getAsAdmin('tickets');
    const totals = await getAsAdmin('analytics');

    assert.deepEqual(await getAsAdmin('tickets?search='), all);
    for (const search of ['', '   ']) {
        assert.deepEqual(await matchingReferences({ search, status: 'resolved' }), [ticket.reference_no]);
    }
    const filters = { search: 'Komtar', category: 'dust', status: 'resolved' };
    assert.deepEqual(await matchingReferences(filters), [ticket.reference_no]);
    assert.deepEqual(await getAsAdmin('analytics'), totals);
    assert.deepEqual(await getAsAdmin('tickets'), all);
});

test('search accepts 200 trimmed characters and rejects longer or malformed query parameters', async () => {
    const description = 'a'.repeat(200);
    const ticket = await addTicket({ category: 'dust', status: 'submitted', description });
    assert.deepEqual(await matchingReferences({ search: ' ' + description + ' ' }), [ticket.reference_no]);
    for (const query of [
        'search=' + description + 'a', 'search=a%00b', 'status=closed', 'category=other',
        'status=', 'category=', 'search=a&search=b', 'status=submitted&status=resolved',
        'category=dust&category=noise', 'search[term]=road', 'category[]=dust', 'unknown=1'
    ]) {
        assert.equal((await get('tickets?' + query, admin)).status, 400, query);
    }
});

test('filtered ticket requests still require an admin session', async () => {
    const path = 'tickets?search=Komtar&status=submitted&category=noise';
    assert.equal((await get(path)).status, 401);
    assert.equal((await get(path, member)).status, 403);
});

test('the dashboard sends all filters even without URLSearchParams.size', async t => {
    const { api } = await import('../public/js/core/api.js');
    const filters = { status: 'resolved', category: 'access' };
    const location = 'Gate #2 & ramp';
    const match = await addTicket({ ...filters, location });
    await addTicket(filters);
    await addTicket({ ...filters, location, status: 'submitted' });
    await addTicket({ ...filters, location, category: 'safety' });

    // Give the browser client the local test server and its admin session.
    const localFetch = fetch;
    t.mock.method(globalThis, 'fetch', path => localFetch(app.url + path, { headers: { cookie: admin } }));
    t.mock.getter(URLSearchParams.prototype, 'size', () => undefined);
    const tickets = await api.adminTickets.list({ ...filters, search: '#2 & ramp' });
    assert.deepEqual(tickets.map(ticket => ticket.id), [match.id]);
});

test('admin details return only the selected complaint fields, including full text and photo', async () => {
    const description = 'Drilling at the crossing near the station. '.repeat(8) + 'Gate <B> & platform 2.';
    const imageUrl = '/uploads/tickets/crossing.png';
    const updatedAt = '2026-12-16T09:15:00.000Z';
    const row = await addTicket({ owner: 'Ben', category: 'noise', status: 'under_review', description, imageUrl, updatedAt });
    await addTicket({ category: 'dust', status: 'submitted' });

    assert.deepEqual(await getAsAdmin('tickets/' + row.id), {
        ticket: {
            id: row.id,
            referenceNo: row.reference_no,
            category: 'noise',
            categoryLabel: 'Excessive Noise',
            location: 'Komtar',
            description,
            imageUrl,
            status: 'under_review',
            createdAt: '2026-12-15T10:00:00.000Z',
            updatedAt,
            version: '0',
            updates: []
        }
    });
});

test('history stays with its ticket and keeps same-status replies, newest time then highest ID first', async () => {
    const first = await addTicket({ category: 'access', status: 'resolved' });
    const other = await addTicket({ owner: 'Ben', category: 'dust', status: 'under_review' });
    const submitted = '2026-12-15T10:00:00Z';
    const reviewed = '2026-12-15T11:00:00Z';
    const resolved = '2026-12-15T12:00:00Z';
    // Insert the newest event first so sorting by ID alone would give the wrong result.
    await app.db.query(`
        INSERT INTO ticket_updates (ticket_id, status, message, updated_by, created_at)
        VALUES ($1, 'resolved', NULL, NULL, $5),
               ($1, 'submitted', '', (SELECT user_id FROM tickets WHERE id = $1), $3),
               ($1, 'under_review', 'Checking', (SELECT id FROM users WHERE role = 'admin'), $4),
               ($1, 'under_review', 'Team on site', (SELECT id FROM users WHERE role = 'admin'), $4),
               ($2, 'under_review', 'Separate complaint', NULL, $4)
    `, [first.id, other.id, submitted, reviewed, resolved]);

    const { ticket } = await getAsAdmin('tickets/' + first.id);
    assert.equal(ticket.imageUrl, '');
    const updates = ticket.updates.map(update => ({ ...update, createdAt: new Date(update.createdAt) }));
    assert.deepEqual(updates, [
        { status: 'resolved', message: null, authorRole: null, createdAt: new Date(resolved) },
        { status: 'under_review', message: 'Team on site', authorRole: 'admin', createdAt: new Date(reviewed) },
        { status: 'under_review', message: 'Checking', authorRole: 'admin', createdAt: new Date(reviewed) },
        { status: 'submitted', message: '', authorRole: 'member', createdAt: new Date(submitted) }
    ]);

    const second = await getAsAdmin('tickets/' + other.id);
    assert.equal(second.ticket.referenceNo, other.reference_no);
    assert.deepEqual(second.ticket.updates.map(update => update.message), ['Separate complaint']);
    assert.equal(second.ticket.updates[0].authorRole, null);
});

test('admin details reject visitors and even the member who owns the ticket', async () => {
    const ticket = await addTicket({ category: 'safety', status: 'submitted' });
    for (const path of ['tickets/' + ticket.id, 'tickets/invalid']) {
        assert.equal((await get(path)).status, 401);
        assert.equal((await get(path, member)).status, 403);
    }
});

test('admin details require a valid UUID, even when the reference exists', async () => {
    const ticket = await addTicket({ category: 'dust', status: 'submitted' });
    for (const id of [ticket.reference_no, ticket.id.slice(1), 'invalid']) {
        const response = await get('tickets/' + id, admin);
        assert.equal(response.status, 400);
        assert.equal(typeof (await response.json()).error, 'string');
    }
});

test('admin details return 404 for a valid UUID with no ticket', async () => {
    const response = await get('tickets/' + crypto.randomUUID(), admin);
    assert.equal(response.status, 404);
    assert.equal(typeof (await response.json()).error, 'string');
});

async function submitFeedback() {
    const form = new FormData();
    form.append('category', 'access');
    form.append('location', 'Komtar');
    form.append('description', 'Construction barriers block the entrance.');
    const response = await fetch(app.url + '/api/feedback', {
        method: 'POST', headers: await csrfHeaders(member), body: form
    });
    assert.equal(response.status, 201);
    return (await response.json()).ticket;
}

test('new feedback opens by UUID for admins and by reference only for its submitting member', async () => {
    const headers = { cookie: member };
    const saved = await submitFeedback();
    const { ticket } = await getAsAdmin('tickets/' + saved.id);
    assert.equal(ticket.referenceNo, saved.referenceNo);
    assert.equal(ticket.updates.length, 1);
    assert.equal(ticket.updates[0].status, 'submitted');
    assert.equal(ticket.updates[0].authorRole, 'member');
    assert.equal(ticket.updates[0].message, '');

    const tracker = app.url + '/api/tickets/' + saved.referenceNo;
    const own = await fetch(tracker, { headers });
    assert.equal(own.status, 200);
    assert.equal((await own.json()).ticket.description, ticket.description);
    const other = await app.login('ben');
    assert.equal((await fetch(tracker, { headers: { cookie: other } })).status, 404);
    assert.equal((await fetch(tracker, { headers: { cookie: admin } })).status, 403);
});

function patchTicket(id, body, headers = adminHeaders) {
    return fetch(app.url + '/api/admin/tickets/' + id, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body)
    });
}

async function save(ticket, changes) {
    const response = await patchTicket(ticket.id, { version: ticket.version, ...changes });
    assert.equal(response.status, 200);
    const { ticket: saved } = await response.json();
    assert.notEqual(saved.version, ticket.version);
    assert.equal(saved.updates.length, ticket.updates.length + 1);
    assert.deepEqual(saved.updates.slice(1), ticket.updates);
    return saved;
}

test('one combined save records a trimmed reply from the signed-in admin and preserves complaint fields', async () => {
    const { id } = await addTicket({ category: 'noise', status: 'submitted', imageUrl: '/uploads/tickets/sign.png' });
    const { ticket } = await getAsAdmin('tickets/' + id);
    const reply = "We're checking gate <B> & the $1 sign.";
    const saved = await save(ticket, { status: 'under_review', category: 'safety', reply: '  ' + reply + '  ' });

    assert.equal(saved.status, 'under_review');
    assert.equal(saved.category, 'safety');
    assert.equal(saved.categoryLabel, 'Safety Hazard');
    for (const field of ['id', 'referenceNo', 'description', 'location', 'imageUrl', 'createdAt']) {
        assert.equal(saved[field], ticket[field], field);
    }
    assert.notEqual(saved.updatedAt, ticket.updatedAt);
    assert.deepEqual(await getAsAdmin('tickets/' + id), { ticket: saved });

    const { rows } = await app.db.query(`
        SELECT h.id::text AS version, h.status, h.message, h.created_at, u.full_name
        FROM ticket_updates h JOIN users u ON u.id = h.updated_by
        WHERE h.ticket_id = $1
    `, [id]);
    assert.deepEqual(rows, [{
        version: saved.version, status: 'under_review', message: reply,
        created_at: new Date(saved.updates[0].createdAt), full_name: 'Admin'
    }]);
    assert.equal(saved.updates[0].authorRole, 'admin');
});

test('reply-only saves allow 1000 characters and further replies with the same status', async () => {
    const { id } = await addTicket({ category: 'dust', status: 'submitted' });
    const { ticket } = await getAsAdmin('tickets/' + id);
    const reply = 'a'.repeat(1000);
    const first = await save(ticket, { reply });
    const second = await save(first, { reply: 'The crew has arrived.' });
    assert.equal(second.status, 'submitted');
    assert.equal(second.category, 'dust');
    assert.deepEqual(second.updates.map(u => u.message), ['The crew has arrived.', reply]);
});

test('empty submissions and unchanged status or category create no history', async () => {
    const { id } = await addTicket({ category: 'noise', status: 'submitted' });
    for (const changes of [{}, { reply: '' }, { reply: '  \t\n ' }, { status: 'submitted', category: 'noise' }]) {
        assert.equal((await patchTicket(id, { version: '0', ...changes })).status, 400);
    }
    assert.deepEqual((await getAsAdmin('tickets/' + id)).ticket.updates, []);
});

test('invalid fields, excessive reply lengths and missing or malformed versions are rejected', async () => {
    const { id } = await addTicket({ category: 'noise', status: 'submitted' });
    const original = await getAsAdmin('tickets/' + id);
    for (const invalid of [
        { status: 'closed' }, { category: 'road' }, { reply: 'a'.repeat(1001) }, { reply: 42 }, { reply: 'a\0b' },
        { version: undefined }, { version: 0 }, { version: '-1' }, { version: 'abc' },
        { updatedBy: crypto.randomUUID() }, { userId: crypto.randomUUID() }, { description: 'Replaced' },
        { imageUrl: '/other.png' }, { referenceNo: 'TK-9999' }, { createdAt: '2026-01-01' }
    ]) {
        const response = await patchTicket(id, { version: '0', status: 'resolved', ...invalid });
        assert.equal(response.status, 400, Object.keys(invalid)[0]);
    }
    assert.deepEqual(await getAsAdmin('tickets/' + id), original);
});

test('updates reject an invalid ticket ID and distinguish a missing ticket', async () => {
    const changes = { version: '0', status: 'resolved' };
    assert.equal((await patchTicket('invalid', changes)).status, 400);
    assert.equal((await patchTicket(crypto.randomUUID(), changes)).status, 404);
});

test('updates require both an admin session and its valid CSRF token', async () => {
    const { id } = await addTicket({ category: 'safety', status: 'submitted' });
    const changes = { version: '0', status: 'resolved' };
    assert.equal((await patchTicket(id, changes, await csrfHeaders())).status, 401);
    assert.equal((await patchTicket(id, changes, await csrfHeaders(member))).status, 403);
    assert.equal((await patchTicket(id, changes, { cookie: admin })).status, 403);
    assert.equal((await patchTicket(id, changes, { cookie: admin, 'X-CSRF-Token': 'invalid' })).status, 403);
    const { ticket } = await getAsAdmin('tickets/' + id);
    assert.equal(ticket.status, 'submitted');
    assert.deepEqual(ticket.updates, []);
});

test('the browser client can retry after a failed CSRF token request', async t => {
    const { api } = await import('../public/js/core/api.js');
    const { id } = await addTicket({ category: 'dust', status: 'submitted' });
    const localFetch = fetch;
    let offline = true;
    t.mock.method(globalThis, 'fetch', (path, options) => {
        if (offline && path === '/api/auth/csrf-token') throw new TypeError('Offline');
        return localFetch(app.url + path, { ...options, headers: { ...options.headers, cookie: admin } });
    });

    const changes = { version: '0', reply: 'Checking the station.' };
    await assert.rejects(api.adminTickets.update(id, changes), { status: 0 });
    offline = false;
    const saved = await api.adminTickets.update(id, changes);
    assert.deepEqual(saved.updates.map(update => update.message), [changes.reply]);
});

test('an open form cannot send its draft under a different administrator account', async t => {
    const { api } = await import('../public/js/core/api.js?new-tab');
    const { id } = await addTicket({ category: 'noise', status: 'submitted' });
    const localFetch = fetch;
    const requests = [];
    t.mock.method(globalThis, 'fetch', (path, options) => {
        requests.push(path);
        return localFetch(app.url + path, { ...options, headers: { ...options.headers, cookie: admin } });
    });
    const previousAdminId = crypto.randomUUID();
    const changes = { version: '0', reply: 'Draft from the previous account' };
    await assert.rejects(api.adminTickets.update(id, changes, previousAdminId), { status: 401 });
    assert.deepEqual(requests, ['/api/auth/csrf-token', '/api/auth/me']);
    assert.deepEqual((await api.adminTickets.details(id)).updates, []);
});

test('two simultaneous copies of a reply produce one save and one conflict', async () => {
    const { id } = await addTicket({ category: 'access', status: 'submitted' });
    const changes = { version: '0', reply: 'Checking the entrance.' };
    const responses = await Promise.all([patchTicket(id, changes), patchTicket(id, changes)]);
    assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
    const { ticket } = await getAsAdmin('tickets/' + id);
    assert.deepEqual(ticket.updates.map(u => u.message), [changes.reply]);
});

test('a stale tab cannot overwrite a newer reply even when the status has not changed', async () => {
    const { id } = await submitFeedback();
    const firstTab = await getAsAdmin('tickets/' + id);
    const secondTab = await getAsAdmin('tickets/' + id);
    const saved = await save(firstTab.ticket, { reply: 'The crew is on its way.' });
    const stale = await patchTicket(id, { version: secondTab.ticket.version, status: 'resolved' });
    assert.equal(stale.status, 409);
    assert.match((await stale.json()).error, /reload/i);
    assert.deepEqual(await getAsAdmin('tickets/' + id), { ticket: saved });
});

test('a failed history insert rolls back the entire save and permits a retry', async () => {
    const { id } = await submitFeedback();
    const { ticket } = await getAsAdmin('tickets/' + id);
    const changes = { status: 'resolved', category: 'safety' };
    // Force only the history write to fail in this disposable database.
    await app.db.exec("ALTER TABLE ticket_updates ADD CONSTRAINT test_history_failure CHECK (status <> 'resolved')");
    try {
        const failed = await patchTicket(id, { version: ticket.version, ...changes });
        assert.equal(failed.status, 400);
        assert.doesNotMatch(await failed.text(), /test_history_failure|ticket_updates|23514/);
        assert.deepEqual(await getAsAdmin('tickets/' + id), { ticket });
    } finally {
        await app.db.exec('ALTER TABLE ticket_updates DROP CONSTRAINT test_history_failure');
    }
    const saved = await save(ticket, changes);
    assert.equal(saved.status, 'resolved');
    assert.equal(saved.category, 'safety');
    assert.equal(saved.updates[0].message, '');
});

test('status-only and category-only saves preserve replies in the owner tracker and refresh dashboard totals', async () => {
    const { id, referenceNo } = await submitFeedback();
    const { ticket } = await getAsAdmin('tickets/' + id);
    const reviewed = await save(ticket, { status: 'under_review', reply: 'Review started.' });
    const replied = await save(reviewed, { reply: 'Entrance cleared.' });
    const recategorized = await save(replied, { category: 'safety' });
    assert.equal(recategorized.status, 'under_review');
    const resolved = await save(recategorized, { status: 'resolved' });
    assert.equal(resolved.category, 'safety');

    const url = app.url + '/api/tickets/' + referenceNo;
    const own = await fetch(url, { headers: { cookie: member } });
    assert.equal(own.status, 200);
    const { ticket: tracked } = await own.json();
    assert.equal(tracked.status, 'resolved');
    assert.equal(tracked.category, 'safety');
    assert.deepEqual(tracked.updates.map(u => [u.status, u.message]), [
        ['resolved', ''], ['under_review', ''], ['under_review', 'Entrance cleared.'],
        ['under_review', 'Review started.'], ['submitted', '']
    ]);
    const other = await app.login('ben');
    assert.equal((await fetch(url, { headers: { cookie: other } })).status, 404);

    const filters = { search: referenceNo, status: 'resolved', category: 'safety' };
    assert.deepEqual(await matchingReferences(filters), [referenceNo]);
    assert.deepEqual(await matchingReferences({ category: 'access' }), []);
    assert.deepEqual((await getAsAdmin('analytics')).analytics, {
        total: 1,
        byStatus: { submitted: 0, under_review: 0, resolved: 1 },
        byCategory: { noise: 0, dust: 0, access: 0, safety: 1 }
    });
});

const csvHeader = '"Ticket Reference","Category","Location","Description","Status","Submitted Date","Last Updated Date"\r\n';

async function exportCsv(expectedCount, filters = {}) {
    const query = new URLSearchParams(filters).toString();
    const response = await get(query ? 'export-csv?' + query : 'export-csv', admin);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^text\/csv;\s*charset=utf-8$/i);
    assert.match(response.headers.get('content-disposition'), /^attachment; filename="?myLRT-tickets-\d{4}-\d{2}-\d{2}\.csv"?$/);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('x-ticket-count'), String(expectedCount));

    // Read bytes because response.text() would remove the UTF-8 BOM.
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
    const csv = bytes.toString('utf8', 3);
    assert.ok(csv.startsWith(csvHeader));
    return csv.slice(csvHeader.length);
}

test('CSV export rejects visitors and members without sending a download', async () => {
    for (const [cookie, status] of [[undefined, 401], [member, 403]]) {
        const response = await get('export-csv', cookie);
        assert.equal(response.status, status);
        assert.equal(response.headers.has('content-disposition'), false);
        assert.equal(typeof (await response.json()).error, 'string');
    }
});

test('CSV export rejects invalid and malformed filters with JSON errors', async () => {
    for (const query of [
        'status=closed', 'category=other', 'search=a&search=b', 'category[]=dust',
        'unknown=1', 'search=a%00b', 'search=' + 'a'.repeat(201)
    ]) {
        const response = await get('export-csv?' + query, admin);
        assert.equal(response.status, 400, query);
        assert.equal(response.headers.has('content-disposition'), false);
        assert.equal(typeof (await response.json()).error, 'string');
    }
});

test('CSV contains only the header for an empty database or no matches', async () => {
    assert.equal(await exportCsv(0), '');
    await addTicket({ category: 'dust', status: 'submitted' });
    assert.equal(await exportCsv(0, { status: 'resolved' }), '');
});

test('the dashboard client accepts the server attachment and preserves the CSV bytes', async t => {
    const { api } = await import('../public/js/core/api.js');
    const match = await addTicket({ category: 'noise', status: 'submitted', location: 'Gate #2 & ramp' });
    await addTicket({ category: 'noise', status: 'resolved' });
    const localFetch = fetch;
    t.mock.method(globalThis, 'fetch', path => localFetch(app.url + path, { headers: { cookie: admin } }));

    const { blob, count, filename } = await api.adminTickets.exportCsv({ search: '#2 & ramp' });
    assert.equal(count, 1);
    assert.match(filename, /^myLRT-tickets-\d{4}-\d{2}-\d{2}\.csv$/);
    const csv = Buffer.from(await blob.arrayBuffer()).toString('utf8');
    assert.ok(csv.startsWith('\uFEFF' + csvHeader + '"' + match.reference_no + '",'));
});

test('the dashboard client rejects a login page even with an HTTP 200 response', async t => {
    const { api } = await import('../public/js/core/api.js');
    t.mock.method(globalThis, 'fetch', async () => new Response('<html>Login</html>', {
        headers: { 'Content-Type': 'text/html' }
    }));
    await assert.rejects(api.adminTickets.exportCsv(), { status: 502 });
});

test('CSV and dashboard return the same references in submission time and ticket number order', async () => {
    const common = { category: 'noise', status: 'under_review', location: 'Gate 5' };
    const first = await addTicket({ ...common, description: 'Construction work. '.repeat(10) + 'Broken fencing.' });
    const second = await addTicket({ ...common, owner: 'Ben', category: 'dust' });
    const third = await addTicket({ ...common, status: 'resolved' });
    const older = await addTicket({ ...common, location: 'Komtar', createdAt: '2026-12-01T09:00:00Z' });

    for (const [filters, matches] of [
        [{}, [third, second, first, older]],
        [{ search: '#' + first.reference_no.toLowerCase() }, [first]],
        [{ search: second.reference_no }, [second]],
        [{ search: '  GATE  ' }, [third, second, first]],
        [{ search: 'fencing' }, [first]],
        [{ status: 'under_review' }, [second, first, older]],
        [{ category: 'noise' }, [third, first, older]],
        [{ search: 'Gate', status: 'under_review', category: 'noise' }, [first]]
    ]) {
        const expected = matches.map(row => row.reference_no);
        assert.deepEqual(await matchingReferences(filters), expected);
        const csv = await exportCsv(expected.length, filters);
        const references = [...csv.matchAll(/^"(TK-\d+)",/gm)].map(match => match[1]);
        assert.deepEqual(references, expected);
    }
});

test('CSV exports exactly seven fields with Malaysian dates, readable labels and full multilingual text', async () => {
    const createdAt = '2026-12-15T16:05:00Z';
    const updatedAt = '2026-12-17T07:45:00Z';
    const text = 'Jalan ditutup, sila semak. '.repeat(8) + '\n道路封闭\r\nசாலை மூடப்பட்டது';
    const row = await addTicket({
        category: 'dust', status: 'under_review', createdAt, updatedAt,
        location: 'Komtar, "Gate A"', description: text, imageUrl: '/uploads/tickets/private.png'
    });
    const dates = new Intl.DateTimeFormat('en-MY', {
        timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit'
    });
    const expected = [
        `"${row.reference_no}"`, '"Dust & Air Quality"', '"Komtar, ""Gate A"""', `"${text}"`,
        '"Under Review"', `"${dates.format(new Date(createdAt))}"`, `"${dates.format(new Date(updatedAt))}"`
    ].join(',') + '\r\n';
    assert.equal(await exportCsv(1), expected);
});

test('CSV neutralizes formula prefixes in both location and description, including hidden prefixes', async () => {
    const risky = ['=1+1', '+2', '-3', '@name', '  =4', '\x01 +5', '\ttext', '\rtext', '\ntext', '＝6', '＋7', '－8', '＠name'];
    for (const value of risky) {
        await addTicket({ category: 'noise', status: 'submitted', location: value, description: value });
    }
    const csv = await exportCsv(risky.length);
    for (const value of risky) {
        assert.ok(csv.includes(`,"'${value}","'${value}",`), JSON.stringify(value));
    }
});

test('CSV reflects saved changes while excluding private fields and leaving tickets and history unchanged', async () => {
    const { id } = await addTicket({
        category: 'access', status: 'submitted', location: '=Gate 2', imageUrl: '/uploads/tickets/private.png'
    });
    const { ticket } = await getAsAdmin('tickets/' + id);
    const saved = await save(ticket, { status: 'resolved', category: 'safety', reply: 'Private reply' });
    const totals = await getAsAdmin('analytics');
    const csv = await exportCsv(1, { category: 'safety', status: 'resolved' });
    assert.ok(csv.includes(`"Safety Hazard","'=Gate 2"`));
    assert.ok(csv.includes('"Resolved"'));
    for (const field of [id, ticket.imageUrl, 'Private reply', 'Aina', 'Admin']) {
        assert.equal(csv.includes(field), false);
    }
    assert.deepEqual(await getAsAdmin('tickets/' + id), { ticket: saved });
    assert.deepEqual(await getAsAdmin('analytics'), totals);
});
