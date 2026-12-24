/**
 * REPOSITORY layer: the only place that writes SQL for the "users" table.
 * Every value from the user goes in as $1, $2... (parameterised query = no SQL injection).
 */
import { query } from '../config/db.js';

/**
 * Used by login and "forgot password". Includes the hashes, so the result must never be sent to the browser.
 * CHANGED: also reads the security question columns.
 */
export async function findByEmail(email) {
    const { rows } = await query(
        `select id, full_name, email, role, password_hash, security_question, security_answer_hash
           from public.users
          where email = $1`,
        [email]
    );
    return rows[0] || null;
}

/** Save a new password hash (used by "forgot password"). updated_at is set by the database trigger. */
export async function updatePasswordHash(id, passwordHash) {
    await query(
        `update public.users
            set password_hash = $2
          where id = $1`,
        [id, passwordHash]
    );
}

/**
 * Atomically update a user's password hash and revoke all of their active sessions
 * in one PostgreSQL statement so a failure cannot leave a partial reset.
 */
export async function updatePasswordAndRevokeSessions(id, passwordHash) {
    await query(
        `with updated_user as (
            update public.users
               set password_hash = $2
             where id = $1
            returning id
         ),
         revoked_sessions as (
            delete from public.session
             where sess -> 'user' ->> 'id' = (select id::text from updated_user)
         )
         select id from updated_user`,
        [id, passwordHash]
    );
}

/**
 * Used by registration. "role" is NOT in the insert, so the database default ('member')
 * is always used: nobody can make themselves an admin by registering.
 * A duplicate email makes Postgres throw error code 23505 (unique_violation).
 */
export async function create({ fullName, email, passwordHash, securityQuestion, securityAnswerHash }) {
    // CHANGED: also saves the security question and the HASH of its answer
    const { rows } = await query(
        `insert into public.users (full_name, email, password_hash, security_question, security_answer_hash)
         values ($1, $2, $3, $4, $5)
         returning id, full_name, email, role`,
        [fullName, email, passwordHash, securityQuestion, securityAnswerHash]
    );
    return rows[0];
}
