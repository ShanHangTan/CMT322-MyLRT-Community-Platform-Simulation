import { test, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startLocalApp } from './local-app.js';

let app, admin, member;
before(async () => {
    app = await startLocalApp({ withTrackerTickets: false });
    admin = await app.login('admin');
    member = await app.login('aina');
});
after(async () => app?.close());

// Each test starts with the same empty ticket tables in PGlite.
beforeEach(() => app.db.exec('BEGIN'));
afterEach(() => app.db.exec('ROLLBACK'));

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
    location = 'Komtar', description = 'Construction work near the crossing' }) {
    const { rows } = await app.db.query(`
        INSERT INTO tickets (user_id, category, location, description, status, created_at)
        SELECT id, $2, $3, $4, $5, $6 FROM users WHERE full_name = $1
        RETURNING id, reference_no
    `, [owner, category, location, description, status, createdAt]);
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
