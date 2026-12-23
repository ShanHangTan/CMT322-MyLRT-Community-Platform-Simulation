import { el } from './dom.js';

export const categories = {
    noise:  { label: 'Excessive Noise', color: '#0F4C81' },
    dust:   { label: 'Dust & Air Quality', color: '#FFB703' },
    access: { label: 'Blocked Access', color: '#6c757d' },
    safety: { label: 'Safety Hazard', color: '#dc3545' }
};
const statuses = { submitted: 'Submitted', under_review: 'Under Review', resolved: 'Resolved' };

export function ticketBadge(status) {
    return el('span', {
        class: 'ticket-badge',
        dataset: { status },
        text: statuses[status]
    });
}

export function addTicketOptions(statusField, categoryField) {
    for (const [code, label] of Object.entries(statuses)) {
        statusField.append(el('option', { value: code, text: label }));
    }
    for (const [code, { label }] of Object.entries(categories)) {
        categoryField.append(el('option', { value: code, text: label }));
    }
}
