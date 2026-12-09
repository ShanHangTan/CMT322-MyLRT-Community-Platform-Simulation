/**
 * express-session's functions use callbacks; these wrappers let us write `await`.
 */

/**
 * Give the user a brand-new session ID (call it right after login / registration).
 * Prevents "session fixation": an attacker who planted a session ID in the victim's
 * browser BEFORE login can't use it, because it is thrown away at login.
 */
export function regenerateSession(req) {
    return new Promise((resolve, reject) => {
        req.session.regenerate(error => (error ? reject(error) : resolve()));
    });
}

/** Delete the session from the database (logout). */
export function destroySession(req) {
    return new Promise((resolve, reject) => {
        req.session.destroy(error => (error ? reject(error) : resolve()));
    });
}
