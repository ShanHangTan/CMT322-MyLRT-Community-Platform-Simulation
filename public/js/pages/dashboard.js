/**
 * Dashboard page (dashboard.html), shared by visitors, members and admins.
 *  - loads PUBLISHED announcements from the API
 *  - search + type + period filters (client-side, the list is small)
 *  - interactive station route
 */
import { api } from '../core/api.js';
import { NOTICE_TYPES, typeInfo, getTiming } from '../core/format.js';
import { el, renderState, debounce } from '../core/dom.js';
import { createAnnouncementCard } from '../components/announcement-card.js';

const listEl = document.getElementById('announcementList');
const scrollEl = document.getElementById('announcementScroll');
const countEl = document.getElementById('announcementCount');
const searchInput = document.getElementById('announcementSearch');
const typeFilter = document.getElementById('typeFilter');
const timingFilter = document.getElementById('timingFilter');

let announcements = [];

/* ---------- announcements ---------- */

function fillTypeFilter() {
    for (const [code, info] of Object.entries(NOTICE_TYPES)) {
        typeFilter.append(new Option(info.label, code));
    }
}

function resetFilters() {
    searchInput.value = '';
    typeFilter.value = 'ALL';
    timingFilter.value = 'ALL';
    renderList();
}

function matchesFilters(item) {
    const query = searchInput.value.trim().toLowerCase();
    const type = typeFilter.value;
    const timing = timingFilter.value;

    if (type !== 'ALL' && item.noticeType !== type) return false;
    if (timing !== 'ALL' && getTiming(item)?.key !== timing) return false;
    if (query) {
        const text = `${item.title} ${item.affectedArea} ${typeInfo(item.noticeType).label}`.toLowerCase();
        if (!text.includes(query)) return false;
    }
    return true;
}

function renderList() {
    if (!announcements.length) {
        countEl.textContent = '';
        renderState(listEl, { kind: 'empty', title: 'No announcements yet', text: 'New construction updates will appear here once they are published.' });
        return;
    }

    const visible = announcements.filter(matchesFilters);
    countEl.textContent = `Showing ${visible.length} of ${announcements.length} published announcement${announcements.length === 1 ? '' : 's'}`;

    if (!visible.length) {
        renderState(listEl, {
            kind: 'empty',
            title: 'No announcements match your filters',
            action: { label: 'Clear filters', onClick: resetFilters }
        });
        return;
    }

    listEl.replaceChildren(el('ul', { class: 'announcement-list' }, visible.map(createAnnouncementCard)));
    scrollEl.scrollTop = 0;
}

async function loadAnnouncements() {
    renderState(listEl, {
        kind: 'loading',
        title: 'Loading announcements...',
        text: 'If the server has been idle, this can take up to a minute.'
    });
    countEl.textContent = '';

    try {
        announcements = await api.announcements.listPublished(); // already sorted newest first
        renderList();
    } catch (error) {
        renderState(listEl, {
            kind: 'error',
            title: "We couldn't load the announcements.",
            text: error.message,
            action: { label: 'Try again', onClick: loadAnnouncements }
        });
    }
}

/* ---------- station route ---------- */

function setupStations() {
    const stations = document.querySelectorAll('.station-node');
    const titleEl = document.getElementById('stationTitle');
    const descEl = document.getElementById('stationDesc');

    stations.forEach(station => {
        // Stations are <button>s, so Enter and Space already trigger "click".
        station.addEventListener('click', () => {
            stations.forEach(s => {
                s.classList.toggle('active', s === station);
                s.setAttribute('aria-pressed', String(s === station));
            });

            titleEl.classList.add('is-fading');
            descEl.classList.add('is-fading');
            setTimeout(() => {
                titleEl.textContent = station.dataset.title;
                descEl.textContent = station.dataset.desc;
                titleEl.classList.remove('is-fading');
                descEl.classList.remove('is-fading');
            }, 150);
        });
    });
}

/* ---------- start ---------- */

fillTypeFilter();
const onFilterChange = debounce(renderList, 150);
searchInput.addEventListener('input', onFilterChange);
typeFilter.addEventListener('change', renderList);
timingFilter.addEventListener('change', renderList);

setupStations();
loadAnnouncements();
