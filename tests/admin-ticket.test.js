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
    description = 'Construction work near the crossing' }) {
    const { rows } = await app.db.query(`
        INSERT INTO tickets (user_id, category, location, description, status, created_at)
        SELECT id, $2, 'Komtar', $3, $4, $5 FROM users WHERE full_name = $1
        RETURNING id, reference_no
    `, [owner, category, description, status, createdAt]);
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
