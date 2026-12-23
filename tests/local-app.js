// Run the real Express application against disposable PostgreSQL tables.
// No Supabase account or network database is used by the tests.
import { PGlite } from '@electric-sql/pglite';
import bcrypt from 'bcrypt';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';

export async function startLocalApp() {
    Object.assign(process.env, {
        NODE_ENV: 'test', SESSION_SECRET: randomUUID(), DATABASE_URL: 'postgres://localhost:1/unused',
        SUPABASE_URL: '', SUPABASE_SECRET_KEY: ''
    });
    const { pool } = await import('../src/config/db.js');
    const db = new PGlite();
    pool.query = (sql, params) => db.query(sql, params);
    await db.exec(`
        CREATE TABLE session(sid text PRIMARY KEY, sess json, expire timestamp);
        CREATE TABLE users(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text,
            email text UNIQUE, role text DEFAULT 'member', password_hash text,
            security_question text, security_answer_hash text);
        CREATE TABLE tickets(id uuid DEFAULT gen_random_uuid(), user_id uuid, reference_no text UNIQUE,
            category text, location text, description text, image_url text, status text, created_at timestamptz);
        CREATE TABLE ticket_updates(id bigserial, ticket_id uuid, status text, message text, created_at timestamptz);
    `);
    const password = randomUUID();
    const hash = await bcrypt.hash(password, 4);
    for (const name of ['Aina', 'Ben', 'Admin']) {
        await db.query('INSERT INTO users(full_name,email,role,password_hash) VALUES ($1,$2,$3,$4)',
            [name, name.toLowerCase() + '@example.org', name === 'Admin' ? 'admin' : 'member', hash]);
    }
    await db.exec(`
        INSERT INTO tickets
        SELECT gen_random_uuid(), id, 'TK-1042', 'noise', 'Jalan Macalister',
            'Drilling continued after 10 pm near the pedestrian crossing. Can the crew check the evening schedule?',
            '/images/jalan_mac.jpg', 'under_review', '2026-12-10 22:08+08' FROM users WHERE full_name='Aina';
        INSERT INTO tickets
        SELECT gen_random_uuid(), id, 'TK-1041', 'access', 'Jalan Burma',
            'The sign reads <script>test</script> beside the bus stop.', NULL,
            'submitted', '2026-12-09 10:15+08' FROM users WHERE full_name='Aina';
        INSERT INTO tickets
        SELECT gen_random_uuid(), id, 'TK-1043', 'dust', 'Komtar', 'Second resident', NULL,
            'submitted', now() FROM users WHERE full_name='Ben';
        INSERT INTO ticket_updates(ticket_id,status,message,created_at)
        SELECT id, 'under_review', 'We have asked the site supervisor to check the night shift schedule. We will post the revised hours here.',
            '2026-12-11 09:30+08' FROM tickets WHERE reference_no='TK-1042';
    `);
    const { app } = await import('../src/app.js');
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const url = 'http://127.0.0.1:' + server.address().port;
    async function login(name) {
        const token = await fetch(url + '/api/auth/csrf-token');
        const { csrfToken } = await token.json();
        const response = await fetch(url + '/api/auth/login', {
            method: 'POST', headers: {
                cookie: token.headers.get('set-cookie').split(';')[0],
                'X-CSRF-Token': csrfToken, 'Content-Type': 'application/json'
            },
            body: JSON.stringify({ email: name + '@example.org', password })
        });
        if (!response.ok) throw new Error(await response.text());
        return response.headers.get('set-cookie').split(';')[0];
    }
    return { db, url, login, password, async close() {
        server.close();
        await db.close();
    } };
}
