import { api } from '../core/api.js';
import { navbarReady } from '../core/navbar.js';
import { el, renderState } from '../core/dom.js';
import { formatDateTime, safeImageUrl } from '../core/format.js';
import { textBlock } from '../core/sanitize.js';
import { ticketBadge, addTicketOptions } from '../core/ticket.js';

const state = document.querySelector('#ticket-state');
const details = document.querySelector('.detail-layout');
const form = document.querySelector('#ticket-form');
const fields = form.querySelector('fieldset');
const statusField = document.querySelector('#ticket-status');
const categoryField = document.querySelector('#ticket-category');
const reply = document.querySelector('#ticket-reply');
const saveButton = document.querySelector('#save-ticket');
const saveMessage = document.querySelector('#save-message');
const reloadButton = document.querySelector('#reload-ticket');
const ids = new URLSearchParams(location.search).getAll('id');
const id = ids[0];
let currentTicket;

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

    currentTicket = ticket;
    statusField.value = ticket.status;
    categoryField.value = ticket.category;
    state.replaceChildren();
    details.hidden = false;
}

function showMessage(text, color = 'danger') {
    saveMessage.className = 'mt-2 mb-0 text-' + color;
    saveMessage.textContent = text;
}

function signIn() {
    document.querySelector('main').hidden = true;
    const next = encodeURIComponent('admin-ticket.html' + location.search);
    location.replace('login.html?next=' + next);
}

// Keep the draft readable while the administrator checks for a newer update.
function setConflict(active) {
    statusField.disabled = active;
    categoryField.disabled = active;
    saveButton.disabled = active;
    reply.readOnly = active;
    reloadButton.hidden = !active;
}

async function loadTicket() {
    const reloading = Boolean(currentTicket);
    if (reloading) {
        reloadButton.disabled = true;
        showMessage('Loading the latest ticket…', 'muted');
    } else {
        renderState(state, { kind: 'loading', title: 'Loading ticket…' });
    }
    try {
        showTicket(await api.adminTickets.details(id));
        fields.disabled = false;
        if (reloading) {
            setConflict(false);
            showMessage('Latest ticket loaded. Review the history and your changes before saving.', 'primary');
        }
    } catch (error) {
        if (error.status === 401) return signIn();
        if (error.status === 403) return location.replace('dashboard.html');
        if (error.status === 400 || error.status === 404) {
            details.hidden = true;
            renderState(state, { kind: 'error', title: error.status === 400 ? 'Invalid ticket ID.' : 'Ticket not found.' });
        } else if (reloading) {
            showMessage('Could not reload the latest ticket. Please try again.');
        } else {
            renderState(state, {
                kind: 'error', title: 'Could not load this ticket.',
                text: error.status === 0 ? error.message : 'Please try again.',
                action: { label: 'Retry', onClick: loadTicket }
            });
        }
    } finally {
        reloadButton.disabled = false;
    }
}

async function saveTicket(event) {
    event.preventDefault();
    if (fields.disabled || saveButton.disabled) return;

    const changes = { version: currentTicket.version };
    if (statusField.value !== currentTicket.status) changes.status = statusField.value;
    if (categoryField.value !== currentTicket.category) changes.category = categoryField.value;
    if (reply.value.trim()) changes.reply = reply.value.trim();
    if (!changes.status && !changes.category && !changes.reply) {
        showMessage('Change the status or category, or write a reply before saving.');
        return;
    }

    fields.disabled = true;
    showMessage('Saving changes…', 'muted');
    try {
        showTicket(await api.adminTickets.update(id, changes, user.id));
        reply.value = '';
        showMessage('Changes saved.', 'success');
    } catch (error) {
        if (error.status === 409) {
            setConflict(true);
            showMessage('This ticket has changed. Reload the latest status and category before saving. Your draft reply will be kept.');
        } else if (error.status === 401) {
            signIn();
        } else if (error.status === 403) {
            // A stale CSRF token can also cause a 403. Never retry a write automatically.
            const session = await api.auth.me().catch(() => null);
            if (session?.role !== 'admin' || session.id !== user.id) return signIn();
            showMessage('The session check failed. Please try saving again.');
        } else if (error.status === 404) {
            details.hidden = true;
            renderState(state, { kind: 'error', title: 'Ticket not found.' });
        } else {
            showMessage(error.status === 400 ? error.message : 'Could not confirm the save. Please try again.');
        }
    } finally {
        fields.disabled = false;
    }
}

const { user, allowed } = await navbarReady;
if (allowed) {
    if (!id?.trim()) {
        renderState(state, { title: 'No ticket selected.', text: 'Choose Review ticket from the monitoring dashboard.' });
    } else if (ids.length !== 1 || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) {
        renderState(state, { kind: 'error', title: 'Invalid ticket ID.' });
    } else {
        addTicketOptions(statusField, categoryField);
        reply.value = '';
        form.addEventListener('input', () => { saveMessage.textContent = ''; });
        form.addEventListener('submit', saveTicket);
        reloadButton.addEventListener('click', loadTicket);
        loadTicket();
    }
}

// Recheck the admin session before showing a cached page on Back.
window.addEventListener('pagehide', () => { document.querySelector('main').hidden = true; });
window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
});
