import { api } from '../core/api.js';
import { navbarReady } from '../core/navbar.js';
import { el, icon, renderState } from '../core/dom.js';
import { formatDateTime } from '../core/format.js';

const categories = {
    noise:  { label: 'Excessive Noise', color: '#0F4C81' },
    dust:   { label: 'Dust & Air Quality', color: '#FFB703' },
    access: { label: 'Blocked Access', color: '#6c757d' },
    safety: { label: 'Safety Hazard', color: '#dc3545' }
};
const statuses = { submitted: 'Submitted', under_review: 'Under Review', resolved: 'Resolved' };

const categoryState = document.querySelector('#category-state');
const ticketState = document.querySelector('#ticket-state');
const table = document.querySelector('#ticket-table');
const filterForm = document.querySelector('#ticketFilters');
const searchInput = document.querySelector('#ticketSearch');
const statusFilter = document.querySelector('#ticketStatusFilter');
const categoryFilter = document.querySelector('#ticketCategoryFilter');
let latestRequest = 0;

function showAnalytics({ total, byStatus, byCategory }) {
    document.querySelector('#total-count').textContent = total;
    for (const count of document.querySelectorAll('[data-status-count]')) {
        count.textContent = byStatus[count.dataset.statusCount];
    }

    const labels = [];
    const colors = [];
    const counts = [];
    const list = document.querySelector('.category-list');
    for (const [code, { label, color }] of Object.entries(categories)) {
        const count = byCategory[code] ?? 0;
        labels.push(label);
        colors.push(color);
        counts.push(count);

        const marker = icon('bi-circle-fill', 'me-2');
        marker.style.color = color;
        list.append(el('div', {}, el('dt', {}, marker, label), el('dd', { text: count })));
    }

    if (total === 0) {
        categoryState.textContent = 'No tickets to chart yet.';
        return;
    }
    if (!window.Chart) {
        categoryState.textContent = 'Chart unavailable. Category counts are shown below.';
        return;
    }

    categoryState.replaceChildren();
    const canvas = document.querySelector('#categoryChart');
    canvas.parentElement.hidden = false;
    new Chart(canvas, {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{ data: counts, backgroundColor: colors, borderWidth: 0, hoverOffset: 4 }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: 10 },
            plugins: { legend: { display: false } }
        }
    });
}

function ticketRow(ticket) {
    const badge = el('span', {
        class: 'ticket-badge',
        dataset: { status: ticket.status },
        text: statuses[ticket.status]
    });
    // The current detail page still shows a demo ticket. Keep review disabled until it accepts an ID.
    const review = el('button', {
        type: 'button', class: 'review-link', disabled: true,
        dataset: { ticketId: ticket.id },
        'aria-label': 'Review ticket ' + ticket.referenceNo,
        title: 'Ticket review is not available yet',
        text: 'Review ticket'
    });

    return el('tr', {},
        el('td', {},
            el('span', { class: 'reference', text: '#' + ticket.referenceNo }),
            el('strong', { class: 'issue', text: ticket.issue }),
            el('span', { class: 'location', text: ticket.location }),
            el('time', { datetime: ticket.createdAt, text: 'Submitted ' + formatDateTime(ticket.createdAt) }),
            review
        ),
        el('td', { text: categories[ticket.category]?.label ?? 'Category unavailable' }),
        el('td', {}, badge)
    );
}

async function loadTickets() {
    const filters = {};
    const search = searchInput.value.trim();
    if (search) filters.search = search;
    if (statusFilter.value) filters.status = statusFilter.value;
    if (categoryFilter.value) filters.category = categoryFilter.value;

    const requestId = ++latestRequest;
    table.hidden = true;
    table.tBodies[0].replaceChildren();
    renderState(ticketState, { kind: 'loading', title: 'Loading tickets…' });

    try {
        const tickets = await api.adminTickets.list(filters);
        // A newer search may have finished while this request was in flight.
        if (requestId !== latestRequest) return;

        if (!tickets.length) {
            renderState(ticketState, {
                title: Object.keys(filters).length ? 'No tickets match these filters.' : 'No tickets have been submitted yet.'
            });
            return;
        }

        ticketState.replaceChildren();
        table.tBodies[0].append(...tickets.map(ticketRow));
        table.hidden = false;
    } catch (error) {
        if (requestId !== latestRequest) return;
        showError(ticketState, 'Could not load tickets.', error, loadTickets);
    }
}

function showError(container, title, error, retry) {
    if (error.status === 401 || error.status === 403) {
        document.querySelector('main').hidden = true;
        location.replace(error.status === 401 ? 'login.html?next=admin-monitoring.html' : 'dashboard.html');
        return;
    }
    renderState(container, {
        kind: 'error', title,
        text: error.status === 0 ? error.message : 'Please try again.',
        action: { label: 'Retry', onClick: retry }
    });
}

function loadAnalytics() {
    renderState(categoryState, { kind: 'loading', title: 'Loading statistics…' });
    api.adminTickets.analytics().then(showAnalytics)
        .catch(error => showError(categoryState, 'Could not load statistics.', error, loadAnalytics));
}

if ((await navbarReady).allowed) {
    for (const [code, label] of Object.entries(statuses)) {
        statusFilter.append(el('option', { value: code, text: label }));
    }
    for (const [code, { label }] of Object.entries(categories)) {
        categoryFilter.append(el('option', { value: code, text: label }));
    }

    filterForm.addEventListener('submit', event => {
        event.preventDefault();
        loadTickets();
    });
    statusFilter.addEventListener('change', loadTickets);
    categoryFilter.addEventListener('change', loadTickets);
    document.querySelector('#clearTicketFilters').addEventListener('click', () => {
        filterForm.reset();
        loadTickets();
    });

    filterForm.inert = false;
    loadAnalytics();
    loadTickets();
}

// Recheck the session before showing private data on browser Back.
window.addEventListener('pagehide', () => { document.querySelector('main').hidden = true; });
window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
});
