/**
 * Live map page (map.html).
 *  - every PUBLISHED announcement with a location becomes a pin
 *  - hover a pin: preview card (image, title, published date); click: open the announcement
 *  - sidebar: filters, colour legend and a list (clicking an item flies to its pin)
 *  - map.html?focus=<id> opens the map already zoomed to one announcement
 */
import { api } from '../core/api.js';
import { NOTICE_TYPES, typeInfo, getTiming, formatDateTime, announcementUrl } from '../core/format.js';
import { el, icon, renderState } from '../core/dom.js';
import { createAnnouncementMap } from '../components/announcement-map.js';
import { isMapAvailable, hasLocation } from '../components/map-base.js';

const typeFilter = document.getElementById('mapTypeFilter');
const timingFilter = document.getElementById('mapTimingFilter');
const listEl = document.getElementById('mapList');
const countEl = document.getElementById('mapCount');
const unmappedEl = document.getElementById('mapUnmapped');
const overlay = document.getElementById('mapOverlay');

let announcements = [];
let liveMap = null;

function showOverlay(options) {
    renderState(overlay, options);
    overlay.hidden = false;
}

function buildLegend() {
    const legend = document.getElementById('mapLegend');
    for (const [code, info] of Object.entries(NOTICE_TYPES)) {
        typeFilter.append(new Option(info.label, code));
        legend.append(el('li', {},
            el('span', { class: `legend-swatch pin-type-${code}` }, icon(info.icon)),
            info.label
        ));
    }
}

function filtered() {
    return announcements.filter(item =>
        hasLocation(item)
        && (typeFilter.value === 'ALL' || item.noticeType === typeFilter.value)
        && (timingFilter.value === 'ALL' || getTiming(item)?.key === timingFilter.value)
    );
}

function renderSidebarList(items) {
    listEl.replaceChildren(...items.map(item => {
        const info = typeInfo(item.noticeType);
        return el('li', {},
            el('button', {
                type: 'button',
                class: 'map-list-item',
                onclick: () => liveMap.focusAnnouncement(item.id)
            },
                el('span', { class: `legend-swatch pin-type-${info.code}` }, icon(info.icon)),
                el('span', { class: 'map-list-text' },
                    el('strong', { text: item.title }),
                    el('small', { text: formatDateTime(item.publishedAt) })
                )
            ),
            el('a', { class: 'map-list-link', href: announcementUrl(item.id), 'aria-label': `Open details: ${item.title}` }, icon('bi-box-arrow-up-right'))
        );
    }));
}

function render({ fit = true } = {}) {
    const items = filtered();
    const pinCount = liveMap.setAnnouncements(items);
    countEl.textContent = `${pinCount} announcement${pinCount === 1 ? '' : 's'} on the map`;
    renderSidebarList(items);
    if (fit) liveMap.fitToMarkers();

    overlay.hidden = pinCount > 0;
    if (!pinCount) {
        showOverlay({ kind: 'empty', title: announcements.length ? 'No announcements match these filters' : 'No published announcements yet' });
    }
}

/** Load (or reload after an error) the published announcements. */
async function loadAnnouncements() {
    showOverlay({ kind: 'loading', title: 'Loading announcements...' });

    try {
        announcements = await api.announcements.listPublished();
    } catch (error) {
        showOverlay({ kind: 'error', title: "We couldn't load the announcements.", text: error.message, action: { label: 'Try again', onClick: loadAnnouncements } });
        return;
    }

    const unmapped = announcements.filter(item => !hasLocation(item)).length;
    unmappedEl.hidden = !unmapped;
    if (unmapped) {
        unmappedEl.replaceChildren(`${unmapped} published announcement${unmapped === 1 ? ' has' : 's have'} no map location. `,
            el('a', { href: 'dashboard.html#announcements', text: 'See the full list' }));
    }

    render();

    // Opened from another page with ?focus=<id>: zoom straight to that pin.
    const focusId = new URLSearchParams(window.location.search).get('focus');
    if (focusId) liveMap.focusAnnouncement(focusId);
}

function init() {
    buildLegend();

    if (!isMapAvailable()) {
        showOverlay({ kind: 'error', title: 'The map could not be loaded.', text: 'Check your internet connection and refresh the page.' });
        return;
    }

    liveMap = createAnnouncementMap(document.getElementById('liveMap'), { variant: 'live' });
    typeFilter.addEventListener('change', () => render());
    timingFilter.addEventListener('change', () => render());
    loadAnnouncements();
}

init();
