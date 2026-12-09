/**
 * Admin location picker: click the map (or search) to drop a pin, and the address is filled in automatically.
 *
 *   - Click anywhere on the map    -> pin is placed, address detected (reverse geocoding)
 *   - Drag the pin                 -> address detected again
 *   - Search box                   -> keyboard-friendly alternative to clicking the map
 *   - "Edit address" button        -> lets the admin correct a vague detected address
 *   - Pins outside Penang are rejected
 *
 * The coordinates go into hidden inputs (latitude / longitude) and the address into a read-only field.
 */
import { createBaseMap, createPinIcon, toCoord } from './map-base.js';
import { reverseGeocode, searchPlaces } from '../core/geocode.js';
import { el } from '../core/dom.js';
import { CONFIG } from '../core/config.js';

const DEFAULT_STATUS = 'Click the map to drop a pin, or search for a road or landmark.';

export function createLocationPicker({
    mapEl, latInput, lngInput, addressInput, statusEl,
    editAddressBtn, clearBtn, searchInput, searchBtn, resultsEl,
    typeCode = 'GENERAL_ANNOUNCEMENT'
}) {
    const map = createBaseMap(mapEl, { scrollWheelZoom: true });
    let marker = null;
    let currentType = typeCode;
    let geocodeController = null;

    function setStatus(message, kind = 'info') {
        statusEl.textContent = message;
        statusEl.dataset.kind = kind; // styled in css/admin-announcement.css
    }

    function lockAddress(locked) {
        addressInput.readOnly = locked;
        editAddressBtn.hidden = !locked || !marker;
    }

    function placeMarker(latlng) {
        if (!marker) {
            marker = L.marker(latlng, { icon: createPinIcon(currentType), draggable: true, keyboard: true, autoPan: true }).addTo(map);
            marker.getElement()?.setAttribute('aria-label', 'Selected location pin (drag to adjust)');
            marker.on('dragend', () => updateFromPoint(marker.getLatLng()));
        } else {
            marker.setLatLng(latlng);
        }
        latInput.value = latlng.lat.toFixed(6);
        lngInput.value = latlng.lng.toFixed(6);
        clearBtn.hidden = false;
    }

    /** Pin moved to a new point: place it, then look up the address (unless we already know it). */
    async function updateFromPoint(latlng, knownAddress = null) {
        placeMarker(latlng);
        lockAddress(true);

        if (knownAddress) {
            addressInput.value = knownAddress;
            setStatus('Location selected. Drag the pin to fine-tune it.', 'success');
            return;
        }

        // Cancel an older lookup that has not finished yet.
        geocodeController?.abort();
        geocodeController = new AbortController();

        addressInput.value = '';
        addressInput.placeholder = 'Detecting address...';
        setStatus('Detecting the address of this pin...', 'info');

        try {
            const result = await reverseGeocode(latlng.lat, latlng.lng, { signal: geocodeController.signal });
            if (!result.inPenang) {
                clear();
                setStatus('That point is outside Penang. Please drop the pin inside Penang.', 'error');
                return;
            }
            addressInput.value = result.address;
            setStatus('Address detected automatically. Use "Edit address" if it needs adjusting.', 'success');
        } catch (error) {
            if (error.name === 'AbortError') return;
            lockAddress(false);
            setStatus(error.code === 'NOT_FOUND'
                ? 'No road was found at this point (it may be in the sea). Move the pin or type the address.'
                : 'The address could not be detected automatically. Please type it in.', 'warning');
        } finally {
            addressInput.placeholder = 'Drop a pin on the map';
        }
    }

    async function runSearch() {
        const query = searchInput.value.trim();
        resultsEl.replaceChildren();
        if (query.length < 3) {
            setStatus('Type at least 3 characters to search.', 'warning');
            return;
        }

        searchBtn.disabled = true;
        setStatus('Searching...', 'info');
        try {
            const results = await searchPlaces(query);
            if (!results.length) {
                setStatus('No places in Penang matched your search.', 'warning');
                return;
            }
            setStatus(`${results.length} result(s) found. Choose one below.`, 'info');
            for (const result of results) {
                resultsEl.append(el('button', {
                    type: 'button',
                    class: 'list-group-item list-group-item-action small',
                    text: result.label,
                    onclick: () => {
                        resultsEl.replaceChildren();
                        const latlng = L.latLng(result.lat, result.lng);
                        map.setView(latlng, 17);
                        updateFromPoint(latlng, result.address);
                    }
                }));
            }
        } catch {
            setStatus('Search is unavailable right now. Click the map instead.', 'warning');
        } finally {
            searchBtn.disabled = false;
        }
    }

    /** Remove the pin and empty the fields. */
    function clear() {
        geocodeController?.abort();
        if (marker) {
            marker.remove();
            marker = null;
        }
        latInput.value = '';
        lngInput.value = '';
        addressInput.value = '';
        clearBtn.hidden = true;
        lockAddress(true);
        setStatus(DEFAULT_STATUS, 'info');
    }

    /* ---------- events ---------- */
    map.on('click', event => updateFromPoint(event.latlng));
    searchBtn.addEventListener('click', runSearch);
    searchInput.addEventListener('keydown', event => {
        // Enter would otherwise submit the whole announcement form.
        if (event.key === 'Enter') {
            event.preventDefault();
            runSearch();
        }
    });
    editAddressBtn.addEventListener('click', () => {
        lockAddress(false);
        editAddressBtn.hidden = true;
        addressInput.focus();
    });
    clearBtn.addEventListener('click', clear);

    clear();

    return {
        /** Used when editing an existing announcement. */
        setLocation({ latitude, longitude, address }) {
            const lat = toCoord(latitude);
            const lng = toCoord(longitude);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
                clear();
                addressInput.value = address || '';
                return;
            }
            const latlng = L.latLng(lat, lng);
            placeMarker(latlng);
            addressInput.value = address || '';
            lockAddress(true);
            map.setView(latlng, 16);
            setStatus('Existing location loaded. Click the map or drag the pin to change it.', 'info');
        },

        /** Returns { latitude, longitude, address } or null when no pin is placed. */
        getLocation() {
            const latitude = toCoord(latInput.value);
            const longitude = toCoord(lngInput.value);
            if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
            return { latitude, longitude, address: addressInput.value.trim() };
        },

        /** Pin colour follows the selected announcement type. */
        setType(code) {
            currentType = code || 'GENERAL_ANNOUNCEMENT';
            marker?.setIcon(createPinIcon(currentType));
            marker?.getElement()?.setAttribute('aria-label', 'Selected location pin (drag to adjust)');
        },

        showError(message) {
            setStatus(message, 'error');
            mapEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        },

        clear,
        resetView() {
            map.setView(CONFIG.penangCenter, 11);
        }
    };
}
