/**
 * CSRF protection ("synchroniser token" pattern, library csrf-sync).
 *
 * The attack: while you are logged in to myLRT, an evil site makes your browser send
 * a POST to our API. The browser would attach your session cookie automatically.
 *
 * The defence:
 *  1. The page asks GET /api/auth/csrf-token; the server makes a random token and stores it in YOUR session.
 *  2. Every POST/PUT/DELETE must carry that token in the "X-CSRF-Token" header (api.js does this).
 *  3. The server compares the header with the token in the session. The evil site can't read
 *     our pages or our API, so it can't know the token, and its request is refused (403).
 */
import { csrfSync } from 'csrf-sync';

export const { generateToken, csrfSynchronisedProtection: csrfProtection } = csrfSync({
    // read the token from this header (sent by public/js/core/api.js)
    getTokenFromRequest: req => req.headers['x-csrf-token']
});
