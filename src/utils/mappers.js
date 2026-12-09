/**
 * Turn database rows (snake_case) into the JSON shape the front end uses (camelCase).
 * Doing it in one place means a renamed column only needs fixing here.
 */

/** The ONLY user fields that ever leave the server. The password hash is never included. */
export function toPublicUser(row) {
    return {
        id: row.id,
        fullName: row.full_name,
        email: row.email,
        role: row.role
    };
}

export function toAnnouncement(row) {
    return {
        id: row.id,
        title: row.title,
        noticeType: row.notice_type,
        priority: row.priority,
        status: row.status,
        affectedArea: row.affected_area,
        latitude: row.latitude,
        longitude: row.longitude,
        description: row.description,
        highlight: row.highlight,
        advice: row.advice,
        imageUrl: row.image_url || '',
        publishedAt: row.published_at,   // Date objects become ISO text ("2026-12-09T02:00:00.000Z") in JSON
        startAt: row.start_at,
        endAt: row.end_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at
    };
}

/** Admin version: also says who last edited it (comes from the JOIN with users). */
export function toAdminAnnouncement(row) {
    return { ...toAnnouncement(row), updatedByName: row.updated_by_name ?? null };
}
