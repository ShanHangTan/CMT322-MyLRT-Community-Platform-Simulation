import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startLocalApp } from './local-app.js';

let app, member;
before(async () => {
    app = await startLocalApp();
    member = await app.login('aina');
});
after(async () => app?.close());

function get(path, cookie = member) {
    return fetch(app.url + '/api/tickets/' + path, { headers: { cookie } });
}

test('visitors and administrators cannot read member tickets', async () => {
    const admin = await app.login('admin');
    for (const path of ['my', 'TK-1042']) {
        assert.equal((await get(path, '')).status, 401);
        assert.equal((await get(path, admin)).status, 403);
    }
});

test('the list shows only this member’s tickets, newest first', async () => {
    const response = await get('my');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const { tickets } = await response.json();
    assert.deepEqual(tickets.map(t => t.reference_no), ['TK-1042', 'TK-1041']);
});

test('another member’s ticket looks the same as a missing one', async () => {
    const other = await get('TK-1043');
    const missing = await get('TK-9999');
    assert.equal(other.status, 404);
    assert.equal(missing.status, 404);
    assert.deepEqual(await other.json(), await missing.json());
    assert.equal((await get('TK-1043', await app.login('ben'))).status, 200);
    assert.equal((await get('bad-reference')).status, 400);
});

test('a ticket without history or a photo is still visible', async () => {
    const { ticket } = await (await get('tk-1041')).json();
    assert.deepEqual(ticket.updates, []);
    assert.equal(ticket.image_url, null);
});

test('a saved status change and new reply appear on the next read', async () => {
    await app.db.exec(`
        UPDATE tickets SET status='resolved' WHERE reference_no='TK-1042';
        INSERT INTO ticket_updates(ticket_id,status,message,created_at)
        SELECT id, status, 'Work finished.', '2026-12-12 12:00+08' FROM tickets WHERE reference_no='TK-1042';
    `);
    const { ticket } = await (await get('TK-1042')).json();
    assert.equal(ticket.status, 'resolved');
    assert.equal(ticket.updates.length, 2);
    assert.equal(ticket.updates[0].message, 'Work finished.');
    assert.equal(ticket.image_url, '/images/jalan_mac.jpg');
});

test('an expired session can no longer read the ticket', async () => {
    await app.db.exec("UPDATE session SET expire = now() - interval '1 day'");
    assert.equal((await get('TK-1042')).status, 401);
});
