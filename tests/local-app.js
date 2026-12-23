// Run the real Express application against disposable PostgreSQL tables.
// No Supabase account or network database is used by the tests.
import { PGlite } from '@electric-sql/pglite';
import bcrypt from 'bcrypt';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';

export async function startLocalApp({ withTrackerTickets = true } = {}) {
    Object.assign(process.env, {
        NODE_ENV: 'test', SESSION_SECRET: randomUUID(), DATABASE_URL: 'postgres://localhost:1/unused',
        SUPABASE_URL: '', SUPABASE_SECRET_KEY: ''
    });
    const { pool } = await import('../src/config/db.js');
    const { env } = await import('../src/config/env.js');
    if (env.supabaseUrl || env.supabaseSecretKey) throw new Error('Tests require local photo storage.');
    const db = new PGlite();
    // PGlite has one connection. Keep other requests out until the transaction releases it.
    let available = Promise.resolve();
    pool.connect = async () => {
        const previous = available;
        const { promise, resolve } = Promise.withResolvers();
        available = promise;
        await previous;
        return { query: db.query.bind(db), release: resolve };
    };
    pool.query = async (sql, params) => {
        const client = await pool.connect();
        try {
            return await client.query(sql, params);
        } finally {
            client.release();
        }
    };
    await db.exec(`
        CREATE TABLE session(sid text PRIMARY KEY, sess json, expire timestamp);
        CREATE TABLE users(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text,
            email text UNIQUE, role text DEFAULT 'member', password_hash text,
            security_question text, security_answer_hash text);
        CREATE TABLE tickets (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            ticket_number integer GENERATED ALWAYS AS IDENTITY (START WITH 1001) UNIQUE,
            reference_no text GENERATED ALWAYS AS ('TK-' || ticket_number::text) STORED UNIQUE,
            user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            category text NOT NULL CHECK (category IN ('noise', 'dust', 'access', 'safety')),
            location varchar(200) NOT NULL CHECK (length(trim(location)) > 0),
            description varchar(2000) NOT NULL CHECK (length(trim(description)) > 0),
            image_url text,
            status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'under_review', 'resolved')),
            created_at timestamptz NOT NULL DEFAULT now(),
            updated_at timestamptz NOT NULL DEFAULT now()
        );
        CREATE FUNCTION touch_ticket() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            NEW.updated_at = now();
            RETURN NEW;
        END;
        $$;
        CREATE TRIGGER touch_ticket BEFORE UPDATE ON tickets
            FOR EACH ROW EXECUTE FUNCTION touch_ticket();
        CREATE TABLE ticket_updates (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            ticket_id uuid NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
            status text NOT NULL CHECK (status IN ('submitted', 'under_review', 'resolved')),
            message varchar(1000),
            updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
            created_at timestamptz NOT NULL DEFAULT now()
        );
    `);
    const password = randomUUID();
    const hash = await bcrypt.hash(password, 4);
    for (const name of ['Aina', 'Ben', 'Admin']) {
        await db.query('INSERT INTO users(full_name,email,role,password_hash) VALUES ($1,$2,$3,$4)',
            [name, name.toLowerCase() + '@example.org', name === 'Admin' ? 'admin' : 'member', hash]);
    }
    // Keep the references used by the tracker walkthrough and tests.
    if (withTrackerTickets) await db.exec(`
        INSERT INTO tickets (user_id, ticket_number, category, location, description, image_url, status, created_at)
        OVERRIDING SYSTEM VALUE
        SELECT id, 1042, 'noise', 'Jalan Macalister',
            'Drilling continued after 10 pm near the pedestrian crossing. Can the crew check the evening schedule?',
            '/images/jalan_mac.jpg', 'under_review', '2026-12-10 22:08+08' FROM users WHERE full_name='Aina';
        INSERT INTO tickets (user_id, ticket_number, category, location, description, image_url, status, created_at)
        OVERRIDING SYSTEM VALUE
        SELECT id, 1041, 'access', 'Jalan Burma',
            'The sign reads <script>test</script> beside the bus stop.', NULL,
            'submitted', '2026-12-09 10:15+08' FROM users WHERE full_name='Aina';
        INSERT INTO tickets (user_id, ticket_number, category, location, description, image_url, status, created_at)
        OVERRIDING SYSTEM VALUE
        SELECT id, 1043, 'dust', 'Komtar', 'Second resident', NULL,
            'submitted', now() FROM users WHERE full_name='Ben';
        -- Continue automatic numbering after the fixed examples.
        SELECT setval(pg_get_serial_sequence('tickets', 'ticket_number'), max(ticket_number)) FROM tickets;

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
