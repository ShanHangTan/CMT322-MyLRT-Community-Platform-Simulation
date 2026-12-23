import { pool, query } from '../config/db.js';

// Count current tickets once, regardless of how many updates each ticket has.
export async function countTickets() {
    const { rows } = await query(`
        SELECT status, category, COUNT(*) AS count
        FROM public.tickets
        GROUP BY status, category
    `);
    return rows;
}

export async function listTickets({ search = '', status = null, category = null } = {}, { forExport = false } = {}) {
    // Only the selected columns differ. Both views share the filters and ordering.
    const columns = forExport ? 'description, updated_at' : 'id, LEFT(description, 120) AS issue';
    // Remove the display prefix only for references. A lone '#' must not match every reference.
    const reference = search.replace(/^#/, '') || null;
    // strpos matches literal text, including '%' and '_'.
    const { rows } = await query(`
        SELECT reference_no, category, location, status, created_at, ${columns}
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

export async function findTicket(id, client = pool) {
    const { rows } = await client.query(`
        SELECT t.id, t.reference_no, t.category, t.status, t.location, t.description,
               t.image_url, t.created_at, t.updated_at,
               COALESCE(MAX(u.id), 0)::text AS version,
               COALESCE(json_agg(json_build_object(
                   'status', u.status, 'message', u.message,
                   'createdAt', u.created_at, 'authorRole', author.role
               ) ORDER BY u.created_at DESC, u.id DESC)
               FILTER (WHERE u.id IS NOT NULL), '[]'::json) AS updates
        FROM public.tickets t
        LEFT JOIN public.ticket_updates u ON u.ticket_id = t.id
        LEFT JOIN public.users author ON author.id = u.updated_by
        WHERE t.id = $1
        GROUP BY t.id
    `, [id]);
    return rows[0];
}

export async function lockTicket(client, id) {
    const { rows } = await client.query(
        'SELECT status, category FROM public.tickets WHERE id = $1 FOR UPDATE', [id]
    );
    if (!rows[0]) return null;

    // Read after taking the lock so we see any save we had to wait for.
    const history = await client.query(
        'SELECT COALESCE(MAX(id), 0)::text AS version FROM public.ticket_updates WHERE ticket_id = $1', [id]
    );
    return { ...rows[0], version: history.rows[0].version };
}

export async function saveTicket(client, id, { status, category, reply }, adminId) {
    // The existing trigger refreshes updated_at, including for a reply-only save.
    await client.query(
        'UPDATE public.tickets SET status = $2, category = $3 WHERE id = $1',
        [id, status, category]
    );
    await client.query(`
        INSERT INTO public.ticket_updates (ticket_id, status, message, updated_by)
        VALUES ($1, $2, $3, $4)
    `, [id, status, reply, adminId]);
    return findTicket(id, client);
}
