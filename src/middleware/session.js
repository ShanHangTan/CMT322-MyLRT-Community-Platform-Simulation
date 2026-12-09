/**
 * Server-side sessions (how the server remembers who is logged in).
 *
 *  1. At login the server creates a session row in the "session" table
 *     (sid = a long random ID, sess = { user: { id, fullName, email, role } }).
 *  2. The browser only receives the random ID, inside a cookie called "mylrt.sid".
 *  3. On every request the browser sends the cookie back; the server looks the ID up
 *     in the table and knows who it is. The browser never holds the user data or the role,
 *     so it can't change them.
 */
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { pool } from '../config/db.js';
import { env } from '../config/env.js';

const PgStore = connectPgSimple(session);

export const sessionMiddleware = session({
    store: new PgStore({
        pool,                          // reuse our database connections
        tableName: 'session',          // the table created in db/schema.sql
        createTableIfMissing: false,
        pruneSessionInterval: 60 * 15  // every 15 min, delete expired sessions
    }),
    name: 'mylrt.sid',                 // a neutral name (the default "connect.sid" reveals the library)
    secret: env.sessionSecret,         // signs the cookie, so a changed or made-up ID is rejected
    resave: false,                     // don't re-save a session that didn't change
    saveUninitialized: false,          // don't create sessions for visitors who never log in
    rolling: true,                     // every request restarts the 2-hour timer (log out after 2 h idle)
    cookie: {
        httpOnly: true,                // JavaScript in the page can't read the cookie (protects it from XSS)
        secure: env.isProduction,      // only sent over https on the live site
        sameSite: 'lax',               // not sent with form posts from other sites (extra CSRF protection)
        maxAge: 2 * 60 * 60 * 1000     // 2 hours
    }
});
