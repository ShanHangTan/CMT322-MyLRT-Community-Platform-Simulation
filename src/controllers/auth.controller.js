/**
 * CONTROLLER layer: reads the request, calls the service, sends the response.
 * Express 5 passes any error thrown in an async function to the error handler by itself,
 * so there is no try/catch here.
 */
import * as authService from '../services/auth.service.js';
import { loginSchema, registerSchema, forgotQuestionSchema, resetPasswordSchema } from '../validators/auth.validator.js';
import { parseOrThrow } from '../utils/validation.js';
import { regenerateSession, destroySession } from '../utils/session.js';
import { generateToken } from '../middleware/csrf.js';
import { env } from '../config/env.js';

/** GET /api/auth/csrf-token -> { csrfToken } */
export function csrfToken(req, res) {
    res.json({ csrfToken: generateToken(req) });
}

/**
 * GET /api/auth/me -> { user } or { user: null } for a visitor.
 * A visitor is normal, not an error, so this answers 200 (a 401 would show a red error
 * in the browser console on every public page).
 */
export function me(req, res) {
    res.json({ user: req.session.user ?? null });
}

/** Start a fresh session for this user (shared by login and register). */
async function startSession(req, user) {
    await regenerateSession(req);  // new session ID (prevents session fixation)
    req.session.user = user;       // { id, fullName, email, role }, never the password hash
}

/** POST /api/auth/login { email, password } -> { user } */
export async function login(req, res) {
    const credentials = parseOrThrow(loginSchema, req.body);
    const user = await authService.login(credentials);
    await startSession(req, user);
    res.json({ user });
}

/** POST /api/auth/register { fullName, email, password } -> 201 { user } (logged in straight away) */
export async function register(req, res) {
    const details = parseOrThrow(registerSchema, req.body);
    const user = await authService.register(details);
    await startSession(req, user);
    res.status(201).json({ user });
}

/**
 * NEW: POST /api/auth/forgot-password/question { email } -> { question }
 * (POST, not GET, so the email doesn't end up in web addresses and server logs.)
 */
export async function forgotPasswordQuestion(req, res) {
    const { email } = parseOrThrow(forgotQuestionSchema, req.body);
    res.json({ question: await authService.getSecurityQuestion(email) });
}

/**
 * NEW: POST /api/auth/forgot-password/reset { email, answer, newPassword } -> { message }
 * The user is NOT logged in afterwards: they log in with the new password.
 */
export async function resetPassword(req, res) {
    const input = parseOrThrow(resetPasswordSchema, req.body);
    await authService.resetPasswordWithAnswer(input);
    res.json({ message: 'Your password has been reset. You can now log in with your new password.' });
}

/** POST /api/auth/logout -> 204. Deletes the session row and the cookie. */
export async function logout(req, res) {
    await destroySession(req);
    res.clearCookie('mylrt.sid', {
        httpOnly: true,
        secure: env.isProduction,
        sameSite: 'lax',
        path: '/'
    });
    res.status(204).end();
}
