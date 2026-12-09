/**
 * Database connection (PostgreSQL on Supabase).
 *
 * A "pool" keeps a few connections open and lends one to each query,
 * which is much faster than opening a new connection every time.
 */
import pg from 'pg';
import { env } from './env.js';

function sslSettings() {
    if (!env.databaseSsl) return false;
    // With the certificate: encrypted AND checked that the server is really Supabase.
    if (env.databaseCaCert) return { ca: env.databaseCaCert, rejectUnauthorized: true };
    // Without it: still encrypted, but the server's identity is not checked.
    return { rejectUnauthorized: false };
}

export const pool = new pg.Pool({
    connectionString: env.databaseUrl,
    ssl: sslSettings(),
    max: 5,                        // the free Supabase plan allows a limited number of connections
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000
});

// A connection that breaks while it is idle must not crash the whole server.
pool.on('error', error => {
    console.error('Unexpected database error:', error.message);
});

/**
 * Run one SQL query.
 * ALWAYS pass user input in `params` and write $1, $2... in the SQL.
 * The database then treats the input as plain data, never as SQL code:
 * this is a "parameterised query", which prevents SQL injection.
 *
 *   query('select * from users where email = $1', [email])
 */
export function query(text, params = []) {
    return pool.query(text, params);
}
