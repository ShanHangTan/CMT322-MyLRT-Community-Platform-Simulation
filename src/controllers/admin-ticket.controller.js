import * as adminTickets from '../services/admin-ticket.service.js';
import { ticketFiltersSchema } from '../validators/admin-ticket.validator.js';
import { parseOrThrow } from '../utils/validation.js';

export async function analytics(req, res) {
    res.json({ analytics: await adminTickets.getAnalytics() });
}

export async function list(req, res) {
    const filters = parseOrThrow(ticketFiltersSchema, req.query);
    res.json({ tickets: await adminTickets.listTickets(filters) });
}
