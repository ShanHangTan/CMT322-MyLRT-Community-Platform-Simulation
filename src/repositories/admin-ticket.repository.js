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

export async function listTickets({ search = '', status = null, category = null } = {}) {
    // Remove the display prefix only for references. A lone '#' must not match every reference.
    const reference = search.replace(/^#/, '') || null;
    // strpos matches literal text, including '%' and '_'.
    const { rows } = await query(`
        SELECT id, reference_no, category, location, LEFT(description, 120) AS issue,
               status, created_at
        FROM public.tickets
        WHERE (
            $1::text = ''
            OR strpos(lower(reference_no), lower($2)) > 0
            OR strpos(lower(location), lower($1)) > 0
            OR strpos(lower(description), lower($1)) > 0
        )
        AND ($3::text IS NULL OR status = $3)
        AND ($4::text IS NULL OR category = $4)
        ORDER BY created_at DESC, ticket_number DESC
    `, [search, reference, status, category]);
    return rows;
}

export async function findTicket(id) {
    const { rows } = await query(`
        SELECT t.id, t.reference_no, t.category, t.status, t.location, t.description,
               t.image_url, t.created_at, t.updated_at,
               COALESCE((
                   SELECT json_agg(json_build_object(
                       'status', u.status, 'message', u.message,
                       'createdAt', u.created_at, 'authorRole', author.role
                   ) ORDER BY u.created_at DESC, u.id DESC)
                   FROM public.ticket_updates u
                   LEFT JOIN public.users author ON author.id = u.updated_by
                   WHERE u.ticket_id = t.id
               ), '[]'::json) AS updates
        FROM public.tickets t
        WHERE t.id = $1
    `, [id]);
    return rows[0];
}
