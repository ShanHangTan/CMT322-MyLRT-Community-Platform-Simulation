import { TICKET_CATEGORY_CODES } from '../config/constants.js';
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

export async function getTicket(id) {
    const row = await tickets.findTicket(id);
    if (!row) throw new HttpError(404, 'Ticket not found.');
    return { ...toTicket(row), updatedAt: row.updated_at, updates: row.updates };
}
