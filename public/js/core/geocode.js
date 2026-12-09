/**
 * Address lookup for the admin location picker, using OpenStreetMap's free Nominatim service.
 *   reverseGeocode(lat, lng) -> address of a dropped pin
 *   searchPlaces(text)       -> places in Penang matching a search
 *
 * Nominatim usage policy: at most 1 request per second, light use only, show OSM attribution.
 * Only admins use this (when dropping a pin), so traffic stays very low.
 *
 * BACKEND (optional improvement): proxy these calls through Express (/api/geocode/...)
 * so the server can cache results and send a proper User-Agent header.
 */
import { CONFIG } from './config.js';

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org';
let nextAllowedAt = 0;

/** Wait so that requests are at least 1.1 seconds apart. */
async function respectRateLimit() {
    const waitMs = Math.max(0, nextAllowedAt - Date.now());
    nextAllowedAt = Date.now() + waitMs + 1100;
    if (waitMs) await new Promise(resolve => setTimeout(resolve, waitMs));
}

async function callNominatim(path, params, signal) {
    await respectRateLimit();
    const url = new URL(path, NOMINATIM_URL);
    url.search = new URLSearchParams({ format: 'jsonv2', addressdetails: '1', 'accept-language': 'en', ...params });

    const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`Address service error (${response.status})`);
    return response.json();
}

/** True when an address returned by Nominatim belongs to Penang state. */
function isPenangAddress(address = {}) {
    return /penang|pinang/i.test(address.state || '');
}

/** Build a short, readable address such as "Jalan Macalister, George Town, 10400 George Town, Penang". */
function formatAddress(result) {
    const a = result.address || {};
    const road = a.road || a.pedestrian || a.footway || a.path || a.highway;
    const area = a.neighbourhood || a.suburb || a.quarter || a.village || a.hamlet;
    const city = a.city || a.town || a.municipality || a.city_district;
    const place = result.name && result.name !== road ? result.name : null;
    const postcodeCity = [a.postcode, city].filter(Boolean).join(' ');

    const parts = [place, road, area, postcodeCity, 'Penang'].filter(Boolean);
    const unique = parts.filter((part, index) => parts.indexOf(part) === index);
    return unique.length > 1 ? unique.join(', ') : (result.display_name || '');
}

/**
 * Address of a point.
 * Resolves to { address, inPenang }. Rejects with error.code === 'NOT_FOUND' when no address exists
 * there (for example a pin dropped in the sea).
 */
export async function reverseGeocode(lat, lng, { signal } = {}) {
    const data = await callNominatim('/reverse', { lat: String(lat), lon: String(lng), zoom: '18' }, signal);
    if (data.error) {
        const error = new Error('No address found at this point.');
        error.code = 'NOT_FOUND';
        throw error;
    }
    return { address: formatAddress(data), inPenang: isPenangAddress(data.address) };
}

/** Search places inside Penang. Resolves to [{ lat, lng, address, label }]. */
export async function searchPlaces(query, { signal } = {}) {
    const [[south, west], [north, east]] = CONFIG.penangBounds;
    const results = await callNominatim('/search', {
        q: query,
        countrycodes: 'my',
        viewbox: `${west},${north},${east},${south}`,
        bounded: '1',
        limit: '6'
    }, signal);

    return results
        .filter(result => isPenangAddress(result.address))
        .map(result => ({
            lat: Number(result.lat),
            lng: Number(result.lon),
            address: formatAddress(result),
            label: result.display_name
        }));
}
