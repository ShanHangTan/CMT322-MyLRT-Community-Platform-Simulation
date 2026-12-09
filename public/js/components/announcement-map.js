/**
 * Map of published announcements, used in two ways:
 *
 *   variant 'live' (map.html)
 *     - hovering a pin shows a card: image (if any), type, title and published date
 *     - clicking a pin opens that announcement
 *     - on touch screens (no hover): first tap shows the card, second tap opens the announcement
 *
 *   variant 'mini' (bottom of announcement.html)
 *     - no hover card, the pin just grows slightly (CSS)
 *     - the announcement being viewed is highlighted and centred
 *     - clicking any other pin opens that announcement
 */
import { createBaseMap, createPinIcon, hasLocation, toCoord } from './map-base.js';
import { typeInfo, formatDateTime, safeImageUrl, announcementUrl, getTiming } from '../core/format.js';
import { el, icon } from '../core/dom.js';
import { CONFIG } from '../core/config.js';

// true on devices with a mouse/trackpad, false on most phones and tablets.
const canHover = window.matchMedia('(hover: hover)').matches;

/** Hover card for the live map. Built with DOM nodes, so titles are always treated as plain text. */
function buildTooltip(item) {
    const info = typeInfo(item.noticeType);
    const imageUrl = safeImageUrl(item.imageUrl);

    return el('div', { class: 'pin-tooltip' },
        imageUrl ? el('img', { class: 'pin-tooltip__image', src: imageUrl, alt: '', loading: 'lazy' }) : null,
        el('div', { class: 'pin-tooltip__body' },
            el('span', { class: `pin-tooltip__type pin-type-${info.code}` }, icon(info.icon), ` ${info.label}`),
            el('strong', { class: 'pin-tooltip__title', text: item.title || 'Untitled announcement' }),
            el('span', { class: 'pin-tooltip__date' }, icon('bi-clock'), ` Published ${formatDateTime(item.publishedAt)}`),
            canHover ? null : el('span', { class: 'pin-tooltip__hint', text: 'Tap the pin again to open' })
        )
    );
}

/**
 * @param {HTMLElement} container element that will hold the map
 * @param {{variant?: 'live'|'mini', currentId?: string|null}} options
 * @returns {{ map, setAnnouncements, fitToMarkers, focusAnnouncement }}
 */
export function createAnnouncementMap(container, { variant = 'live', currentId = null } = {}) {
    const isLive = variant === 'live';
    const map = createBaseMap(container, { scrollWheelZoom: isLive });
    const layer = L.featureGroup().addTo(map);
    const markers = new Map(); // announcement id -> Leaflet marker
    let armedId = null;        // touch screens: pin whose card is showing after the first tap

    function disarm() {
        if (armedId) markers.get(armedId)?.closeTooltip();
        armedId = null;
    }

    // Tapping empty map space closes the card and "disarms" the pin again.
    map.on('click', disarm);

    function openAnnouncement(id) {
        window.location.assign(announcementUrl(id));
    }

    function addMarker(item) {
        const isCurrent = item.id === currentId;
        const marker = L.marker([toCoord(item.latitude), toCoord(item.longitude)], {
            icon: createPinIcon(item.noticeType, { current: isCurrent, ended: getTiming(item)?.key === 'ended' }),
            keyboard: true,                       // pins can be reached with Tab and opened with Enter
            riseOnHover: true,
            zIndexOffset: isCurrent ? 1000 : 0
        });

        if (isLive) {
            marker.bindTooltip(buildTooltip(item), { direction: 'top', opacity: 1, className: 'pin-tooltip-wrap' });

            // Phones fire a "mouseout" at odd times; keep the card open until the user taps elsewhere.
            if (!canHover) marker.off('mouseout', marker.closeTooltip);

            // Touch screens have no hover: the first tap shows the card, a second tap on the same pin opens it.
            marker.on('click', () => {
                if (!canHover && armedId !== item.id) {
                    disarm();
                    armedId = item.id;
                    marker.openTooltip();
                    return;
                }
                openAnnouncement(item.id);
            });
        } else {
            marker.on('click', () => {
                if (!isCurrent) openAnnouncement(item.id);
            });
        }

        marker.addTo(layer);

        // Screen-reader label only (a title attribute would show a hover text, which the mini map must not do).
        marker.getElement()?.setAttribute('aria-label', isCurrent
            ? `${item.title} (this announcement)`
            : `Open announcement: ${item.title}`);

        markers.set(item.id, marker);
    }

    /** Replace all pins. Announcements without coordinates are skipped. Returns how many pins were drawn. */
    function setAnnouncements(items) {
        armedId = null;
        layer.clearLayers();
        markers.clear();
        items.filter(hasLocation).forEach(addMarker);
        return markers.size;
    }

    /** Zoom so every pin is visible (or show the whole of Penang when there are none). */
    function fitToMarkers({ maxZoom = 15 } = {}) {
        if (markers.size) {
            map.fitBounds(layer.getBounds(), { padding: [48, 48], maxZoom });
        } else {
            map.setView(CONFIG.penangCenter, 11);
        }
    }

    /** Move to one announcement and (optionally) open its hover card. */
    function focusAnnouncement(id, { openTooltip = true, zoom = 16 } = {}) {
        const marker = markers.get(id);
        if (!marker) return false;

        if (armedId !== id) disarm();
        armedId = id; // on touch screens the next tap on this pin opens it
        const target = marker.getLatLng();
        const alreadyThere = map.getCenter().distanceTo(target) < 5 && map.getZoom() >= zoom;
        const open = () => { if (openTooltip && marker.getTooltip()) marker.openTooltip(); };

        if (alreadyThere) {
            open();
        } else {
            map.once('moveend', open);
            map.flyTo(target, Math.max(map.getZoom(), zoom), { duration: 0.8 });
        }
        return true;
    }

    return { map, setAnnouncements, fitToMarkers, focusAnnouncement };
}
