/**
 * SERVICE layer for login and registration: the "business rules".
 * Controllers call these; these call the repository. No req/res in here.
 */
import { createHmac } from 'node:crypto';
import bcrypt from 'bcrypt';
import * as users from '../repositories/user.repository.js';
import { deleteAllSessionsOfUser } from '../repositories/session.repository.js';
import { env } from '../config/env.js';
import { toPublicUser } from '../utils/mappers.js';
import { HttpError } from '../utils/http-error.js';
import { BCRYPT_COST, SECURITY_QUESTIONS, normaliseAnswer } from '../config/constants.js';

// A hash of a random password, used when the email doesn't exist (see login below).
const DUMMY_HASH = bcrypt.hashSync(`no-such-user-${Math.random()}`, BCRYPT_COST);

export async function login({ email, password }) {
    const user = await users.findByEmail(email);

    // bcrypt.compare hashes the typed password with the salt stored inside the hash and compares.
    // If the email doesn't exist we STILL run a compare (against DUMMY_HASH), so the answer
    // takes the same time either way: an attacker can't tell which emails have accounts.
    const passwordOk = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);

    // Same message for "no such email" and "wrong password", for the same reason.
    if (!user || !passwordOk) throw new HttpError(401, 'Incorrect email or password.');

    return toPublicUser(user);
}

export async function register({ fullName, email, password, securityQuestion, securityAnswer }) {
    // bcrypt adds a random "salt" automatically, so two people with the same password get different hashes.
    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    // NEW: the security answer is hashed too (in its normalised form), never stored as typed.
    const securityAnswerHash = await bcrypt.hash(normaliseAnswer(securityAnswer), BCRYPT_COST);
    try {
        const user = await users.create({ fullName, email, passwordHash, securityQuestion, securityAnswerHash });
        return toPublicUser(user);
    } catch (error) {
        // 23505 = "unique_violation": the UNIQUE rule on users.email was broken.
        if (error.code === '23505') {
            throw new HttpError(409, 'An account with this email already exists.', { field: 'email' });
        }
        throw error;
    }
}

/* ---------- NEW: forgot password (security question) ---------- */

const QUESTION_CODES = Object.keys(SECURITY_QUESTIONS);

/**
 * For an email with no account (or no question, e.g. an admin), pick a question that LOOKS real.
 * It's always the same question for the same email (an HMAC "fingerprint" of the email, keyed with
 * our secret), so trying the email twice can't reveal it's fake. Result: the page never tells
 * anyone whether an email has an account (no "user enumeration").
 */
function decoyQuestion(email) {
    const fingerprint = createHmac('sha256', env.sessionSecret).update(email).digest();
    return QUESTION_CODES[fingerprint[0] % QUESTION_CODES.length];
}

/** Step 1: which question should this email answer? Returns the question TEXT. */
export async function getSecurityQuestion(email) {
    const user = await users.findByEmail(email);
    const code = user?.security_question || decoyQuestion(email);
    return SECURITY_QUESTIONS[code];
}

/**
 * Step 2: check the answer and set the new password.
 * One message for every failure (unknown email, no question, wrong answer),
 * so the reply never gives away which part was wrong.
 */
export async function resetPasswordWithAnswer({ email, answer, newPassword }) {
    const user = await users.findByEmail(email);
    const answerHash = user?.security_answer_hash;

    // Always run one bcrypt check (against DUMMY_HASH if needed), so every reply takes the same time.
    const answerOk = await bcrypt.compare(normaliseAnswer(answer), answerHash || DUMMY_HASH);
    if (!user || !answerHash || !answerOk) {
        throw new HttpError(400,
            "That answer doesn't match our records. Check it and try again, or contact the myLRT team.",
            { field: 'answer' });
    }

    await users.updatePasswordHash(user.id, await bcrypt.hash(newPassword, BCRYPT_COST));
    await deleteAllSessionsOfUser(user.id); // sign out everywhere: whoever was using the old password is out
}
