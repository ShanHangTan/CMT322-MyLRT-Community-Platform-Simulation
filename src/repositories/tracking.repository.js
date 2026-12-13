import { query } from '../config/db.js';

// The list needs just enough information to tell two reports apart.
export async function listTickets(userId) {
    const { rows } = await query(`
        SELECT reference_no, category, location, status, created_at
        FROM tickets
        WHERE user_id = $1
        ORDER BY created_at DESC, reference_no DESC
    `, [userId]);
    return rows;
}

export async function findTicket(reference, userId) {
    // Start from the member's ticket. Only updates linked to that row can appear.
    const { rows } = await query(`
        SELECT t.reference_no, t.category, t.location, t.description, t.image_url,
               t.status, t.created_at,
               COALESCE((
                   SELECT json_agg(json_build_object(
                       'status', u.status, 'message', u.message, 'created_at', u.created_at
                   ) ORDER BY u.created_at DESC, u.id DESC)
                   FROM ticket_updates u
                   WHERE u.ticket_id = t.id
               ), '[]'::json) AS updates
        FROM tickets t
        WHERE t.reference_no = $1 AND t.user_id = $2
    `, [reference, userId]);
    return rows[0];
}
