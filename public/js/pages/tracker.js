import { api } from '../core/api.js';
import { navbarReady } from '../core/navbar.js';
import { el } from '../core/dom.js';
import { formatDateTime, safeImageUrl } from '../core/format.js';
import { textBlock } from '../core/sanitize.js';

const categories = {
    noise: 'Excessive noise', dust: 'Dust and air quality',
    access: 'Blocked access', safety: 'Safety hazard'
};
const stages = { submitted: 'Submitted', under_review: 'Under review', resolved: 'Resolved' };
const list = document.querySelector('#tickets');
const details = document.querySelector('#details');
const workspace = document.querySelector('#workspace');
const notice = document.querySelector('#notice');

const search = document.querySelector('#search');
const statusFilter = document.querySelector('#status');
const clear = document.querySelector('#clear');
const overview = document.querySelector('#overview');
const sync = document.querySelector('#sync');
const params = new URLSearchParams(location.search);
search.value = params.get('q') || '';
statusFilter.value = params.get('status') || '';

let tickets = [];
let selected = params.get('ref')?.toUpperCase();
let currentTicket = null;
let loading = false;

function badge(status) {
    return el('span', { class: 'stage ' + status, text: stages[status] });
}

function date(value) {
    return el('time', { datetime: value, text: formatDateTime(value) });
}

// Totals always describe the entire account, even when the list is filtered.
function showTotals() {
    overview.hidden = false;
    document.querySelector('#total').textContent = tickets.length;
    for (const status of Object.keys(stages)) {
        document.getElementById(status).textContent = tickets.filter(t => t.status === status).length;
    }
}

function ticketLink(ref) {
    const query = new URLSearchParams({ ref });
    if (search.value) query.set('q', search.value);
    if (statusFilter.value) query.set('status', statusFilter.value);
    return '?' + query;
}

function showList() {
    const number = search.value.trim().toUpperCase().replace(/^#/, '');
    const status = statusFilter.value;
    const matches = tickets.filter(ticket =>
        ticket.reference_no.includes(number) && (!status || ticket.status === status)
    );
    clear.hidden = !search.value && !status;
    document.querySelector('#no-results').hidden = matches.length > 0;
    document.querySelector('#count').textContent = '(' + matches.length + ')';
    list.replaceChildren(...matches.map(ticket => {
        const ref = ticket.reference_no;
        return el('a', {
            href: ticketLink(ref),
            'aria-current': ref === selected ? 'page' : null
        },
        el('div', { class: 'summary' }, '#' + ref, badge(ticket.status)),
        el('strong', { text: categories[ticket.category] }),
        el('small', { text: ticket.location }), date(ticket.created_at));
    }));
    const current = list.querySelector('[aria-current]');
    if (current) list.scrollTop = current.offsetTop - list.firstChild.offsetTop;
}

function progress(status) {
    const steps = el('ol', { class: 'steps', 'aria-label': 'Ticket progress' });
    const codes = Object.keys(stages);
    for (const code of codes) {
        steps.append(el('li', {
            text: stages[code],
            class: codes.indexOf(code) <= codes.indexOf(status) ? 'done' : '',
            'aria-current': code === status ? 'step' : null
        }));
    }
    return steps;
}

function showTicket(ticket) {
    // Updates arrive newest first. A status change may have no written reply.
    const latest = ticket.updates.find(update => update.message?.trim());
    const reply = el('section', { class: 'reply' },
        el('h3', { text: 'Latest reply from the project team' }),
        textBlock(latest?.message || 'The project team has not replied yet.'),
        latest ? date(latest.created_at) : null);

    details.replaceChildren(
        el('div', { class: 'summary' }, el('strong', { text: '#' + ticket.reference_no }), badge(ticket.status)),
        el('h2', { text: categories[ticket.category] }),
        el('p', { class: 'place' }, ticket.location, ' · ', date(ticket.created_at)),
        progress(ticket.status), reply,
        el('h3', { text: 'Your report' }), textBlock(ticket.description)
    );

    const photo = safeImageUrl(ticket.image_url);
    if (photo) {
        const image = el('img', { alt: 'Photo submitted with ' + ticket.reference_no });
        image.onerror = () => image.replaceWith(textBlock('The attached photo could not be loaded.'));
        image.src = photo;
        details.append(image);
    }

    showTimeline(ticket);
}

function showTimeline(ticket) {
    const history = el('ol', { class: 'history' });
    // Compare each entry with the older one to distinguish a reply from a status change.
    ticket.updates.forEach((update, index) => {
        const older = ticket.updates[index + 1];
        const sameStage = older?.status === update.status;
        const message = update.message?.trim();
        let title = 'Status changed to ' + stages[update.status];
        if (!older && update.status === 'submitted') title = 'Report submitted';
        if (sameStage) title = message ? 'Project team replied' : 'Ticket updated';
        history.append(el('li', {}, el('strong', { text: title }), date(update.created_at),
            message ? textBlock(message) : null));
    });
    if (ticket.updates.at(-1)?.status !== 'submitted') {
        history.append(el('li', {}, el('strong', { text: 'Report submitted' }), date(ticket.created_at)));
    }
    details.append(el('h3', { text: 'Activity timeline' }), history);
}

async function load() {
    if (loading || document.hidden) return;
    loading = true;
    try {
        const fresh = await api.tickets.mine();
        selected ||= fresh[0]?.reference_no;
        // Avoid rebuilding the list on every check. Keep keyboard focus and scroll position.
        if (overview.hidden || JSON.stringify(fresh) !== JSON.stringify(tickets)) {
            tickets = fresh;
            showTotals();
            showList();
        }
        workspace.hidden = !selected;
        sync.textContent = 'Checks for updates every 15 seconds while active';
        if (!selected) {
            notice.textContent = 'You have no reports yet. Your first report will appear here.';
            return;
        }
        history.replaceState(null, '', ticketLink(selected));
        notice.textContent = '';
        if (!currentTicket) details.textContent = 'Loading ticket…';
        const ticket = await api.tickets.details(selected);
        if (JSON.stringify(ticket) !== JSON.stringify(currentTicket)) {
            showTicket(ticket);
            if (currentTicket) notice.textContent = 'Ticket #' + selected + ' has been updated.';
            currentTicket = ticket;
        }
    } catch (error) {
        if (error.status === 401 || error.status === 403) {
            workspace.hidden = overview.hidden = true;
            location.replace('login.html?next=' + encodeURIComponent('tracker.html' + location.search));
        } else if (error.status === 400 || error.status === 404) {
            currentTicket = null;
            details.textContent = error.message;
        } else {
            notice.textContent = 'Could not refresh. Retrying automatically.';
        }
    } finally {
        loading = false;
    }
}

search.addEventListener('input', showList);
statusFilter.addEventListener('change', showList);
clear.addEventListener('click', () => {
    search.value = statusFilter.value = '';
    showList();
    search.focus();
});
document.querySelector('#refresh').addEventListener('click', load);

// The server renews the session on each request. Stop polling unattended tabs.
const idleLimit = 5 * 60 * 1000; // Five minutes in milliseconds
let lastActivity = Date.now();
function resume() {
    const wasIdle = Date.now() - lastActivity >= idleLimit;
    lastActivity = Date.now();
    if (wasIdle) load();
}
for (const event of ['pointerdown', 'keydown', 'scroll']) {
    window.addEventListener(event, resume);
}
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
        lastActivity = Date.now();
        load();
    }
});
if ((await navbarReady).allowed) {
    load();
    setInterval(() => {
        if (Date.now() - lastActivity < idleLimit) load();
        else sync.textContent = 'Updates paused while idle. Select Refresh to resume.';
    }, 15000);
}

// Clear private details before leaving and recheck the session on Back.
window.addEventListener('pagehide', () => {
    workspace.hidden = overview.hidden = true;
    details.replaceChildren();
    list.replaceChildren();
});
window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
});
