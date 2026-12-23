import * as adminTickets from '../services/admin-ticket.service.js';

export async function analytics(req, res) {
    res.json({ analytics: await adminTickets.getAnalytics() });
}

export async function list(req, res) {
    res.json({ tickets: await adminTickets.listTickets() });
}
