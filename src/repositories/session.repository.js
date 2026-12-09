/**
 * NEW: REPOSITORY for the "session" table. express-session manages its own rows;
 * this file only does the extra job below.
 */
import { query } from '../config/db.js';

/**
 * Sign a user out EVERYWHERE by deleting all their session rows
 * (used after "forgot password", so whoever was logged in as them loses access).
 * The user id sits inside the JSON column "sess", so ->'user'->>'id' digs it out.
 */
export async function deleteAllSessionsOfUser(userId) {
    await query(
        `delete from public.session
          where sess -> 'user' ->> 'id' = $1`,
        [userId]
    );
}
