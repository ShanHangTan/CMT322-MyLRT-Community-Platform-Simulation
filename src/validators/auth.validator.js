/**
 * Rules for the login and register forms (the same rules as register.js).
 *
 * The browser checks them first for a quick message, but anyone can skip the browser
 * (for example with a tool like curl), so the server ALWAYS checks again.
 *
 * zod: we describe what valid data looks like; z.object(...) also DROPS any field
 * we didn't list. So sending { role: 'admin' } to /register does nothing.
 */
import { z } from 'zod';
import { SECURITY_QUESTIONS } from '../config/constants.js';

const NAME_PATTERN = /^[\p{L}][\p{L} .'-]{1,79}$/u;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const email = z.string('Please enter your email address.')
    .trim()
    .toLowerCase()                      // "Aisyah@Mail.com" and "aisyah@mail.com" are the same account
    .min(1, 'Please enter your email address.')
    .max(254, 'This email address is too long.')
    .regex(EMAIL_PATTERN, 'Please enter a valid email address.');

export const loginSchema = z.object({
    email,
    // Only "is it there?" for login: the real check is bcrypt. 128 stops huge inputs.
    password: z.string('Please enter your password.')
        .min(1, 'Please enter your password.')
        .max(128, 'Incorrect email or password.')
});

// The password rules, shared by register AND reset-password (forgot password).
const newPassword = z.string('Please enter a password.')
    .min(8, 'The password must be 8 to 64 characters long.')
    .max(64, 'The password must be 8 to 64 characters long.')
    .regex(/\p{L}/u, 'The password needs at least one letter.')
    .regex(/\d/, 'The password needs at least one number.')
    .regex(/[^\p{L}\d\s]/u, 'The password needs at least one symbol.');

// NEW: the answer to the security question (2 to 100 characters after trimming).
const securityAnswer = z.string('Please enter your answer.')
    .trim()
    .min(2, 'Please enter your answer (2 to 100 characters).')
    .max(100, 'Please enter your answer (2 to 100 characters).');

export const registerSchema = z.object({
    fullName: z.string('Please enter your full name.')
        .trim()
        .regex(NAME_PATTERN, 'Please enter your full name using letters only (2 to 80 characters).'),
    email,
    password: newPassword,
    // NEW: security question for "Forgot password?"
    securityQuestion: z.enum(Object.keys(SECURITY_QUESTIONS), 'Please choose a security question.'),
    securityAnswer
});

// NEW: forgot password, step 1 (which question?)
export const forgotQuestionSchema = z.object({ email });

// NEW: forgot password, step 2 (answer + new password)
export const resetPasswordSchema = z.object({
    email,
    answer: securityAnswer,
    newPassword
});

