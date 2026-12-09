/**
 * Shared Leaflet setup used by the live map, the mini map and the admin location picker.
 * Leaflet is loaded from a CDN <script> tag in the HTML page, so it is available as window.L.
 */
import { CONFIG } from '../core/config.js';
import { typeInfo } from '../core/format.js';

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/** False when the Leaflet script failed to load (offline, CDN blocked). Pages then show a message instead. */
export function isMapAvailable() {
    return typeof window.L !== 'undefined';
}

/** Coordinates may arrive as numbers or strings (Postgres numeric). Returns a number or NaN. */
export function toCoord(value) {
    return value === null || value === undefined || value === '' ? NaN : Number(value);
}

export function hasLocation(item) {
    return Number.isFinite(toCoord(item?.latitude)) && Number.isFinite(toCoord(item?.longitude));
}

/** Create a map that stays inside Penang. */
export function createBaseMap(container, { scrollWheelZoom = true, zoom = 11 } = {}) {
    const bounds = L.latLngBounds(CONFIG.penangBounds);

    const map = L.map(container, {
        maxBounds: bounds.pad(0.05),   // cannot be dragged far away from Penang
        maxBoundsViscosity: 1,
        minZoom: 10,
        scrollWheelZoom,
        zoomSnap: 0.5
    }).setView(CONFIG.penangCenter, zoom);

    L.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION }).addTo(map);

    // The container may still be changing size when the page first lays out.
    setTimeout(() => map.invalidateSize(), 0);
    return map;
}

/**
 * Map pin icon. The shape and colour come from CSS (css/map.css):
 *   .map-pin             base pin
 *   .pin-type-<CODE>     colour per announcement type
 *   .map-pin--current    the announcement being viewed (mini map)
 *   .map-pin--ended      construction period already finished (faded)
 * Only fixed constants go into the HTML string, never user-entered text.
 */
export function createPinIcon(typeCode, { current = false, ended = false } = {}) {
    const info = typeInfo(typeCode);
    const classes = ['map-pin', `pin-type-${info.code}`];
    if (current) classes.push('map-pin--current');
    if (ended) classes.push('map-pin--ended');

    return L.divIcon({
        className: classes.join(' '),
        html: `<span class="map-pin__inner"><span class="map-pin__body"><i class="bi ${info.icon}" aria-hidden="true"></i></span></span>`,
        iconSize: [32, 40],
        iconAnchor: [16, 38],     // the tip of the pin sits on the location
        tooltipAnchor: [0, -38]
    });
}