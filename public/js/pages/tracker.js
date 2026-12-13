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

function badge(status) {
    return el('span', { class: 'stage ' + status, text: stages[status] });
}

function date(value) {
    return el('time', { datetime: value, text: formatDateTime(value) });
}

function showList(tickets, selected) {
    document.querySelector('#count').textContent = '(' + tickets.length + ')';
    list.replaceChildren(...tickets.map(ticket => {
        const ref = ticket.reference_no;
        return el('a', {
            href: '?ref=' + encodeURIComponent(ref),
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

    const history = el('ol', { class: 'history' });
    for (const update of ticket.updates) {
        history.append(el('li', {}, el('strong', { text: stages[update.status] }),
            date(update.created_at), update !== latest && update.message ? textBlock(update.message) : null));
    }
    if (!ticket.updates.some(update => update.status === 'submitted')) {
        history.append(el('li', {}, 'Submitted', date(ticket.created_at)));
    }
    details.append(el('h3', { text: 'Update history' }), history);
}

async function load() {
    if (!(await navbarReady).allowed) return;
    try {
        const tickets = await api.tickets.mine();
        const ref = new URLSearchParams(location.search).get('ref')?.toUpperCase() || tickets[0]?.reference_no;
        if (!ref) {
            notice.textContent = 'You have no reports yet. Your first report will appear here.';
            return;
        }
        // Keep the chosen reference on refresh, even if a newer report arrives.
        history.replaceState(null, '', '?ref=' + encodeURIComponent(ref));
        showList(tickets, ref);
        workspace.hidden = false;
        notice.textContent = '';
        details.textContent = 'Loading ticket…';
        showTicket(await api.tickets.details(ref));
    } catch (error) {
        if (error.status === 401) {
            location.replace('login.html?next=' + encodeURIComponent('tracker.html' + location.search));
        } else {
            const target = workspace.hidden ? notice : details;
            target.textContent = [400, 404].includes(error.status)
                ? error.message : 'Unable to load your tickets. Please refresh to try again.';
        }
    }
}

document.querySelector('#refresh').addEventListener('click', () => location.reload());
// Clear private details before leaving and recheck the session on Back.
window.addEventListener('pagehide', () => {
    workspace.hidden = true;
    details.replaceChildren();
    list.replaceChildren();
});
window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
});
load();
