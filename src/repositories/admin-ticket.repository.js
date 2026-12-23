import { query } from '../config/db.js';

// Count current tickets once, regardless of how many updates each ticket has.
export async function countTickets() {
    const { rows } = await query(`
        SELECT status, category, COUNT(*) AS count
        FROM public.tickets
        GROUP BY status, category
    `);
    return rows;
}

export async function listTickets() {
    const { rows } = await query(`
        SELECT id, reference_no, category, location, LEFT(description, 120) AS issue,
               status, created_at
        FROM public.tickets
        ORDER BY created_at DESC, ticket_number DESC
    `);
    return rows;
}
