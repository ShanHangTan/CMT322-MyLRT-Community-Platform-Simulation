/**
 * REPOSITORY layer: the only place that writes SQL for the "announcements" table.
 * It does not decide WHO may do something (that's middleware) or WHETHER the data
 * is valid (that's the validator + service). It only reads and writes rows.
 */
import { query } from '../config/db.js';

// Columns listed by name ("select *" would also send any column added later, even private ones).
const COLUMNS = `
    a.id, a.title, a.notice_type, a.priority, a.status, a.affected_area,
    a.latitude, a.longitude, a.description, a.highlight, a.advice, a.image_url,
    a.published_at, a.start_at, a.end_at, a.created_at, a.updated_at`;

// The public rule: PUBLISHED, and the publication time has arrived (future = scheduled, still hidden).
const IS_PUBLIC = `a.status = 'PUBLISHED' and a.published_at <= now()`;

export async function listPublic() {
    const { rows } = await query(
        `select ${COLUMNS}
           from public.announcements a
          where ${IS_PUBLIC}
          order by a.published_at desc`
    );
    return rows;
}

export async function findPublicById(id) {
    const { rows } = await query(
        `select ${COLUMNS}
           from public.announcements a
          where a.id = $1 and ${IS_PUBLIC}`,
        [id]
    );
    return rows[0] || null;
}

/**
 * Admin library: every status, newest change first.
 * LEFT JOIN with users adds the name of the admin who last edited each one.
 * LEFT (not inner) so an announcement is still listed if that admin account was deleted.
 */
export async function listAll() {
    const { rows } = await query(
        `select ${COLUMNS}, u.full_name as updated_by_name
           from public.announcements a
           left join public.users u on u.id = a.updated_by
          order by a.updated_at desc`
    );
    return rows;
}

export async function findById(id) {
    const { rows } = await query(
        `select ${COLUMNS}
           from public.announcements a
          where a.id = $1`,
        [id]
    );
    return rows[0] || null;
}

// The values in the same order as $1...$14 below.
function valuesOf(data) {
    return [
        data.title, data.noticeType, data.priority, data.status, data.affectedArea,
        data.latitude, data.longitude, data.description, data.highlight, data.advice,
        data.imageUrl, data.publishedAt, data.startAt, data.endAt
    ];
}

/** created_by and updated_by are set from the logged-in admin's id ($15), never from the form. */
export async function create(data, userId) {
    const { rows } = await query(
        `insert into public.announcements
             (title, notice_type, priority, status, affected_area,
              latitude, longitude, description, highlight, advice,
              image_url, published_at, start_at, end_at,
              created_by, updated_by)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $15)
         returning *`,
        [...valuesOf(data), userId]
    );
    return rows[0];
}

/** Returns null if no announcement has this id. updated_at is set by the database trigger. */
export async function update(id, data, userId) {
    const { rows } = await query(
        `update public.announcements
            set title = $1, notice_type = $2, priority = $3, status = $4, affected_area = $5,
                latitude = $6, longitude = $7, description = $8, highlight = $9, advice = $10,
                image_url = $11, published_at = $12, start_at = $13, end_at = $14,
                updated_by = $15
          where id = $16
         returning *`,
        [...valuesOf(data), userId, id]
    );
    return rows[0] || null;
}
