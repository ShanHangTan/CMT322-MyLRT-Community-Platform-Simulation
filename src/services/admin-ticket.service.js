import { TICKET_CATEGORY_CODES } from '../config/constants.js';
import { pool } from '../config/db.js';
import * as tickets from '../repositories/admin-ticket.repository.js';
import { HttpError } from '../utils/http-error.js';
import { toTicket } from '../utils/mappers.js';

export async function getAnalytics() {
    const byStatus = { submitted: 0, under_review: 0, resolved: 0 };
    const byCategory = {};
    for (const code of TICKET_CATEGORY_CODES) byCategory[code] = 0;

    let total = 0;
    const groups = await tickets.countTickets();
    for (const group of groups) {
        // PostgreSQL returns COUNT as a string.
        const count = Number(group.count);
        total += count;
        byStatus[group.status] += count;
        byCategory[group.category] += count;
    }
    return { total, byStatus, byCategory };
}

export async function listTickets(filters) {
    const rows = await tickets.listTickets(filters);
    return rows.map(row => ({
        id: row.id,
        referenceNo: row.reference_no,
        category: row.category,
        location: row.location,
        issue: row.issue,
        status: row.status,
        createdAt: row.created_at
    }));
}

function ticketDetails(row) {
    if (!row) throw new HttpError(404, 'Ticket not found.');
    return { ...toTicket(row), updatedAt: row.updated_at, version: row.version, updates: row.updates };
}

export async function getTicket(id) {
    return ticketDetails(await tickets.findTicket(id));
}

export async function updateTicket(id, changes, adminId) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const current = await tickets.lockTicket(client, id);
        if (!current) throw new HttpError(404, 'Ticket not found.');
        if (changes.version !== current.version) {
            throw new HttpError(409, 'This ticket has changed. Reload the latest ticket before saving again.');
        }

        const { status = current.status, category = current.category, reply } = changes;
        if (status === current.status && category === current.category && !reply) {
            throw new HttpError(400, 'Change the status or category, or enter a reply.');
        }

        const saved = await tickets.saveTicket(client, id, { status, category, reply }, adminId);
        const result = ticketDetails(saved);
        await client.query('COMMIT');
        return result;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}
