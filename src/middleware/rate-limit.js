/**
 * Rate limiting: how many requests one IP address may make in a time window.
 * Stops password guessing (brute force) and mass fake registrations.
 * When the limit is hit the server answers 429 "Too Many Requests"
 * (login.js already shows a friendly message for 429).
 */
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';

const common = {
    standardHeaders: 'draft-8', // tells the client how long to wait (RateLimit header)
    legacyHeaders: false
};

// 10 failed logins per 15 minutes per IP. Successful logins don't count.
export const loginLimiter = rateLimit({
    ...common,
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    message: { error: 'Too many login attempts. Please wait 15 minutes and try again.' }
});

// 5 new accounts per hour per IP.
export const registerLimiter = rateLimit({
    ...common,
    windowMs: 60 * 60 * 1000,
    limit: 5,
    message: { error: 'Too many accounts created from this connection. Please try again later.' }
});

// NEW (forgot password, step 1): 20 lookups per 15 minutes per IP.
export const forgotQuestionLimiter = rateLimit({
    ...common,
    windowMs: 15 * 60 * 1000,
    limit: 20,
    message: { error: 'Too many requests. Please wait 15 minutes and try again.' }
});

// NEW (forgot password, step 2): wrong answers are limited TWICE, so answers can't be guessed:
//  - per connection (IP): 10 wrong answers per 15 minutes
//  - per account (email): 5 wrong answers per hour, even if the guesses come from many IPs
export const resetPerIpLimiter = rateLimit({
    ...common,
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    message: { error: 'Too many attempts. Please wait 15 minutes and try again.' }
});

export const resetPerAccountLimiter = rateLimit({
    ...common,
    windowMs: 60 * 60 * 1000,
    limit: 5,
    skipSuccessfulRequests: true,
    // count by the email typed (falls back to the IP if there is none)
    keyGenerator: req => String(req.body?.email || '').trim().toLowerCase() || ipKeyGenerator(req.ip),
    message: { error: 'Too many attempts for this account. Please wait an hour or contact the myLRT team.' }
});

// Feedback ticket submissions: 20 per 15 minutes per IP (stops spam without blocking normal use).
export const feedbackLimiter = rateLimit({
    ...common,
    windowMs: 15 * 60 * 1000,
    limit: 20,
    message: { error: 'Too many feedback submissions. Please wait a few minutes and try again.' }
});

// A general ceiling for the whole API.
export const apiLimiter = rateLimit({
    ...common,
    windowMs: 15 * 60 * 1000,
    limit: 500,
    message: { error: 'Too many requests. Please slow down and try again in a few minutes.' }
});
