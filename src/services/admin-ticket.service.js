import { TICKET_CATEGORIES, TICKET_CATEGORY_CODES } from '../config/constants.js';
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

const statusLabels = { submitted: 'Submitted', under_review: 'Under Review', resolved: 'Resolved' };
const timeZone = 'Asia/Kuala_Lumpur';
const reportTime = new Intl.DateTimeFormat('en-MY', {
    timeZone, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit'
});

function csvCell(value) {
    let text = String(value ?? '');
    // Keep formulas and leading control characters as text, even after spaces.
    if (/^\s*[\p{Cc}\p{Cf}=+\-@＝＋－＠]/u.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
}

export async function exportCsv(filters) {
    const rows = await tickets.listTickets(filters, { forExport: true });
    const report = [
        ['Ticket Reference', 'Category', 'Location', 'Description', 'Status', 'Submitted Date', 'Last Updated Date']
    ];
    for (const row of rows) {
        report.push([
            row.reference_no, TICKET_CATEGORIES[row.category], row.location, row.description,
            statusLabels[row.status],
            row.created_at ? reportTime.format(row.created_at) : '',
            row.updated_at ? reportTime.format(row.updated_at) : ''
        ]);
    }

    const csv = '\uFEFF' + report.map(fields => fields.map(csvCell).join(',')).join('\r\n') + '\r\n';
    const today = new Date().toLocaleDateString('en-CA', { timeZone });
    return { csv, filename: `myLRT-tickets-${today}.csv`, count: rows.length };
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
