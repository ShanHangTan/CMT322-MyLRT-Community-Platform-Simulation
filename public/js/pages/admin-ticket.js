import { api } from '../core/api.js';
import { navbarReady } from '../core/navbar.js';
import { el, renderState } from '../core/dom.js';
import { formatDateTime, safeImageUrl } from '../core/format.js';
import { textBlock } from '../core/sanitize.js';
import { ticketBadge, addTicketOptions } from '../core/ticket.js';

const state = document.querySelector('#ticket-state');
const details = document.querySelector('.detail-layout');
const ids = new URLSearchParams(location.search).getAll('id');
const id = ids[0];

function date(value) {
    return el('time', { datetime: value, text: formatDateTime(value) });
}

function showPhoto(ticket) {
    const photo = document.querySelector('#ticket-photo');
    const url = safeImageUrl(ticket.imageUrl);
    const unavailable = 'The attached photo could not be loaded.';
    if (!url) {
        photo.textContent = ticket.imageUrl ? unavailable : 'No photo attached.';
        return;
    }

    const image = el('img', { alt: 'Photo submitted with ' + ticket.referenceNo, referrerpolicy: 'no-referrer' });
    image.addEventListener('error', () => { photo.textContent = unavailable; });
    photo.replaceChildren(image);
    image.src = url;
}

function showHistory(updates) {
    const history = document.querySelector('#ticket-history');
    if (!updates.length) {
        history.textContent = 'No updates recorded for this ticket.';
        return;
    }

    const authors = { member: 'Community member', admin: 'Administrator' };
    const list = el('ol', { class: 'ticket-timeline', 'aria-label': 'Updates, newest first' });
    for (const update of updates) {
        const author = authors[update.authorRole] || 'Author unavailable';
        list.append(el('li', {},
            el('div', { class: 'd-flex gap-2 flex-wrap align-items-center' },
                ticketBadge(update.status), el('strong', { text: author }), date(update.createdAt)
            ),
            update.message?.trim() ? textBlock(update.message) : null
        ));
    }
    history.replaceChildren(list);
}

function showTicket(ticket) {
    document.title = 'Ticket #' + ticket.referenceNo + ' | myLRT Admin';
    document.querySelector('#ticket-heading').textContent = 'Ticket #' + ticket.referenceNo;
    document.querySelector('#current-status').replaceChildren(ticketBadge(ticket.status));
    document.querySelector('#category-label').textContent = ticket.categoryLabel;
    document.querySelector('#ticket-location').textContent = ticket.location;
    document.querySelector('#ticket-description').textContent = ticket.description;
    document.querySelector('#submitted-at').replaceChildren(date(ticket.createdAt));
    document.querySelector('#updated-at').replaceChildren(date(ticket.updatedAt));
    showPhoto(ticket);
    showHistory(ticket.updates);

    const status = document.querySelector('#ticket-status');
    const category = document.querySelector('#ticket-category');
    addTicketOptions(status, category);
    status.value = ticket.status;
    category.value = ticket.category;

    state.replaceChildren();
    details.hidden = false;
}

async function loadTicket() {
    renderState(state, { kind: 'loading', title: 'Loading ticket…' });
    try {
        showTicket(await api.adminTickets.details(id));
    } catch (error) {
        if (error.status === 401 || error.status === 403) {
            const next = encodeURIComponent('admin-ticket.html' + location.search);
            location.replace(error.status === 401 ? 'login.html?next=' + next : 'dashboard.html');
        } else if (error.status === 400 || error.status === 404) {
            renderState(state, { kind: 'error', title: error.status === 400 ? 'Invalid ticket ID.' : 'Ticket not found.' });
        } else {
            renderState(state, {
                kind: 'error', title: 'Could not load this ticket.',
                text: error.status === 0 ? error.message : 'Please try again.',
                action: { label: 'Retry', onClick: loadTicket }
            });
        }
    }
}

if ((await navbarReady).allowed) {
    if (!id?.trim()) {
        renderState(state, { title: 'No ticket selected.', text: 'Choose Review ticket from the monitoring dashboard.' });
    } else if (ids.length !== 1 || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) {
        renderState(state, { kind: 'error', title: 'Invalid ticket ID.' });
    } else {
        loadTicket();
    }
}

// Recheck the admin session before showing a cached page on Back.
window.addEventListener('pagehide', () => { document.querySelector('main').hidden = true; });
window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
});
