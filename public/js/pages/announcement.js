/**
 * Announcement details page (announcement.html?id=...).
 *  - shows one PUBLISHED announcement (drafts/archived return 404 from the API)
 *  - shows the address detected from the admin's map pin
 *  - mini map at the bottom with every published announcement (this one highlighted)
 */
import { api } from '../core/api.js';
import { typeInfo, formatDate, formatTime, getTiming, safeImageUrl } from '../core/format.js';
import { el, icon, renderState, setMultilineText } from '../core/dom.js';
import { createAnnouncementMap } from '../components/announcement-map.js';
import { isMapAvailable, hasLocation } from '../components/map-base.js';

const id = new URLSearchParams(window.location.search).get('id');
const stateEl = document.getElementById('announcementState');
const contentEl = document.getElementById('announcementContent');

function showNotFound() {
    document.title = 'Announcement not found | myLRT';
    renderState(stateEl, {
        kind: 'empty',
        title: 'Announcement not found',
        text: 'It may be a draft, archived, removed or linked incorrectly.'
    });
    stateEl.hidden = false;
}

function renderTags(item) {
    const info = typeInfo(item.noticeType);
    const timing = getTiming(item);
    const tags = document.getElementById('noticeTags');

    tags.replaceChildren(
        el('span', { class: `notice-type pin-type-${info.code}` }, icon(info.icon), ` ${info.label}`),
        item.priority === 'HIGH' || item.priority === 'CRITICAL'
            ? el('span', { class: `priority-badge priority-${item.priority.toLowerCase()}`, text: item.priority === 'CRITICAL' ? 'Critical' : 'High priority' })
            : null,
        timing ? el('span', { class: `timing-badge timing-${timing.key}`, text: timing.label }) : null
    );
}

function renderSchedule(item) {
    const schedule = document.getElementById('noticeSchedule');
    if (!item.startAt || !item.endAt) return;

    schedule.replaceChildren(
        el('strong', {}, icon('bi-calendar-range', 'me-2'), 'Construction / disruption period'),
        el('span', { text: `Starts: ${formatDate(item.startAt)} at ${formatTime(item.startAt)}` }),
        el('span', { text: `Ends: ${formatDate(item.endAt)} at ${formatTime(item.endAt)}` })
    );
    schedule.hidden = false;
}

function renderImage(item) {
    const container = document.getElementById('noticeImage');
    const url = safeImageUrl(item.imageUrl);
    if (!url) return;

    const image = el('img', { src: url, alt: `Photo for: ${item.title}`, decoding: 'async' });
    image.addEventListener('error', () => container.replaceChildren(icon('bi-image'), el('span', { text: 'Photo unavailable' })));
    container.replaceChildren(image);
    container.classList.add('has-image');
}

function renderAnnouncement(item) {
    document.title = `${item.title} | myLRT`;
    document.getElementById('breadcrumbCurrent').textContent = item.title;
    document.getElementById('noticeTitle').textContent = item.title;
    document.getElementById('noticeDate').textContent = formatDate(item.publishedAt);
    document.getElementById('noticeTime').textContent = formatTime(item.publishedAt);

    if (item.affectedArea) {
        document.getElementById('noticeArea').textContent = item.affectedArea;
        document.getElementById('noticeAreaWrap').hidden = false;
        document.getElementById('noticeMapLink').hidden = !hasLocation(item);
    }

    renderTags(item);
    renderSchedule(item);
    renderImage(item);

    setMultilineText(document.getElementById('noticeDescription'), item.description || 'No additional details provided.');
    setMultilineText(document.getElementById('noticeHighlight'), item.highlight || 'No highlights provided.');
    setMultilineText(document.getElementById('noticeAdvice'), item.advice || 'Please follow the latest instructions from the project team.');

    stateEl.hidden = true;
    contentEl.hidden = false;
}

/** Mini map: every published pin, this announcement highlighted and centred. */
async function renderMiniMap(current) {
    const section = document.getElementById('nearbyMap');
    if (!isMapAvailable()) return; // map library could not load: simply leave the section hidden

    let all = [];
    try {
        all = await api.announcements.listPublished();
    } catch {
        all = [current]; // still show this announcement's own pin
    }

    section.hidden = false; // must be visible before Leaflet measures the container
    const miniMap = createAnnouncementMap(document.getElementById('miniMap'), { variant: 'mini', currentId: current.id });
    miniMap.setAnnouncements(all);

    if (hasLocation(current)) {
        miniMap.map.setView([Number(current.latitude), Number(current.longitude)], 15);
    } else {
        miniMap.fitToMarkers();
        document.getElementById('minimapNote').textContent = 'This announcement has no map location. Select a pin to open another announcement.';
    }
}

async function init() {
    if (!id) {
        showNotFound();
        return;
    }

    renderState(stateEl, { kind: 'loading', title: 'Loading announcement...' });
    try {
        const item = await api.announcements.getPublished(id);
        renderAnnouncement(item);
        renderMiniMap(item);
    } catch (error) {
        if (error.status === 404) {
            showNotFound();
        } else {
            renderState(stateEl, {
                kind: 'error',
                title: "We couldn't load this announcement.",
                text: error.message,
                action: { label: 'Try again', onClick: init }
            });
        }
    }
}

init();
