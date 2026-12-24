import * as adminTickets from '../services/admin-ticket.service.js';
import { ticketFiltersSchema, ticketIdSchema, ticketUpdateSchema } from '../validators/admin-ticket.validator.js';
import { parseOrThrow } from '../utils/validation.js';

export async function analytics(req, res) {
    res.json({ analytics: await adminTickets.getAnalytics() });
}

export async function list(req, res) {
    const filters = parseOrThrow(ticketFiltersSchema, req.query);
    res.json({ tickets: await adminTickets.listTickets(filters) });
}

export async function exportCsv(req, res) {
    const filters = parseOrThrow(ticketFiltersSchema, req.query);
    const { csv, filename, count } = await adminTickets.exportCsv(filters);
    res.attachment(filename).set('X-Ticket-Count', String(count)).send(csv);
}

export async function details(req, res) {
    const { id } = parseOrThrow(ticketIdSchema, req.params);
    res.json({ ticket: await adminTickets.getTicket(id) });
}

export async function update(req, res) {
    const { id } = parseOrThrow(ticketIdSchema, req.params);
    const changes = parseOrThrow(ticketUpdateSchema, req.body);
    res.json({ ticket: await adminTickets.updateTicket(id, changes, req.session.user.id) });
}
