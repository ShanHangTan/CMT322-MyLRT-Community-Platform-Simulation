import { api } from '../core/api.js';
import { navbarReady } from '../core/navbar.js';
import { el, icon, renderState } from '../core/dom.js';
import { formatDateTime } from '../core/format.js';
import { categories, ticketBadge, addTicketOptions } from '../core/ticket.js';

const categoryState = document.querySelector('#category-state');
const ticketState = document.querySelector('#ticket-state');
const table = document.querySelector('#ticket-table');
const filterForm = document.querySelector('#ticketFilters');
const searchInput = document.querySelector('#ticketSearch');
const statusFilter = document.querySelector('#ticketStatusFilter');
const categoryFilter = document.querySelector('#ticketCategoryFilter');
const exportButton = document.querySelector('#exportCsv');
const exportState = document.querySelector('#export-state');
let latestRequest = 0;
let appliedFilters = null;

function updateActiveSection() {
    const hash = location.hash === '#reports-heading' ? location.hash : '';
    for (const link of document.querySelectorAll('#site-navbar .nav-link')) {
        if (link.pathname !== location.pathname) continue;
        const active = link.hash === hash;
        link.classList.toggle('active', active);
        if (active) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    }
}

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
    const review = el('a', {
        class: 'review-link',
        href: 'admin-ticket.html?id=' + encodeURIComponent(ticket.id),
        'aria-label': 'Review ticket ' + ticket.referenceNo,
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
        el('td', {}, ticketBadge(ticket.status))
    );
}

async function loadTickets() {
    const filters = {};
    const search = searchInput.value.trim();
    if (search) filters.search = search;
    if (statusFilter.value) filters.status = statusFilter.value;
    if (categoryFilter.value) filters.category = categoryFilter.value;

    const requestId = ++latestRequest;
    appliedFilters = null;
    exportButton.disabled = true;
    exportState.replaceChildren();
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
        appliedFilters = filters;
        exportButton.disabled = false;
    } catch (error) {
        if (requestId !== latestRequest) return;
        showError(ticketState, 'Could not load tickets.', error, loadTickets);
    }
}

async function exportTickets(event) {
    // Use the filters that produced the visible rows, even if the search box has changed.
    const filters = appliedFilters;
    if (!filters || exportButton.disabled || event.detail > 1) return;

    exportButton.disabled = true;
    exportState.textContent = 'Preparing CSV…';
    try {
        const { blob, filename, count } = await api.adminTickets.exportCsv(filters);
        // Discard a download if another search started while it was being prepared.
        if (filters !== appliedFilters) return;
        if (count === 0) {
            exportState.textContent = 'No tickets match the applied filters now. Run the search again to refresh the list.';
            return;
        }

        const url = URL.createObjectURL(blob);
        const link = el('a', { href: url, download: filename });
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        exportState.textContent = 'CSV download started for ' + count + (count === 1 ? ' ticket.' : ' tickets.');
    } catch (error) {
        if (filters !== appliedFilters) return;
        showError(exportState, 'Could not export tickets.', error, exportTickets);
    } finally {
        if (filters === appliedFilters) exportButton.disabled = false;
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
    updateActiveSection();
    window.addEventListener('hashchange', updateActiveSection);
    addTicketOptions(statusFilter, categoryFilter);

    filterForm.addEventListener('submit', event => {
        event.preventDefault();
        loadTickets();
    });
    statusFilter.addEventListener('change', loadTickets);
    categoryFilter.addEventListener('change', loadTickets);
    exportButton.addEventListener('click', exportTickets);
    document.querySelector('#clearTicketFilters').addEventListener('click', () => {
        filterForm.reset();
        loadTickets();
    });

    filterForm.inert = false;
    loadAnalytics();
    loadTickets();
}

// Recheck the session before showing private data on browser Back.
window.addEventListener('pagehide', () => {
    appliedFilters = null;
    document.querySelector('main').hidden = true;
});
window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
});
