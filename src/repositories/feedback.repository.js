/**
 * REPOSITORY layer: the only place that writes SQL for feedback ticket creation.
 * Every user value goes in as $1, $2... (parameterised query = SQL injection defence).
 */
import { query } from '../config/db.js';

/**
 * Create a new ticket and its initial "submitted" timeline entry atomically
 * in a single PostgreSQL writable CTE statement.
 *
 * - user_id is always taken from the authenticated session (never from the form).
 * - reference_no (e.g. "TK-1052") and status ("submitted") are assigned by PostgreSQL.
 */
export async function create({ category, location, description, imageUrl }, userId) {
    const { rows } = await query(
        `with inserted_ticket as (
            insert into public.tickets (user_id, category, location, description, image_url)
            values ($1, $2, $3, $4, $5)
            returning id, reference_no, category, location, description, image_url, status, created_at
         ),
         initial_update as (
            insert into public.ticket_updates (ticket_id, status, message, updated_by)
            select id, status, '', $1
              from inserted_ticket
         )
         select id, reference_no, category, location, description, image_url, status, created_at
           from inserted_ticket`,
        [userId, category, location, description, imageUrl]
    );
    return rows[0];
}
