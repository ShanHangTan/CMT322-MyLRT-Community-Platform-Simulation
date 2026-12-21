import { listTickets, findTicket } from '../repositories/tracking.repository.js';
import { HttpError } from '../utils/http-error.js';

export async function myTickets(req, res) {
    const tickets = await listTickets(req.session.user.id);
    res.json({ tickets });
}

export async function ticketDetails(req, res) {
    const reference = req.params.referenceNumber.toUpperCase();
    if (!/^TK-\d{1,10}$/.test(reference)) {
        throw new HttpError(400, 'Use a ticket number such as TK-1042.');
    }
    const ticket = await findTicket(reference, req.session.user.id);
    // A resident should not be able to tell whether someone else's ticket exists.
    if (!ticket) throw new HttpError(404, 'Ticket unavailable. Check the reference or choose one of your tickets.');
    res.json({ ticket });
}
