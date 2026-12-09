/**
 * Admin announcement management (admin-announcement.html).
 *  - create / edit announcements (DRAFT, PUBLISHED, ARCHIVED)
 *  - location picker: drop a pin, address is detected automatically (NEW)
 *  - photo upload with preview and "remove photo" (NEW)
 *  - library table with counts and filters: search, type, period, status (NEW: search/type/period)
 *
 * All data goes through api.adminAnnouncements (mock now, Express later).
 */
import { api, isMockBackend } from '../core/api.js';
import { CONFIG } from '../core/config.js';
import { navbarReady } from '../core/navbar.js';
// NEW: getTiming (Active now / Upcoming / Ended) and debounce are imported for the library filters
import { NOTICE_TYPES, typeInfo, formatDateTime, toMytInputs, fromMytInputs, safeImageUrl, announcementUrl, getTiming } from '../core/format.js';
import { el, icon, debounce } from '../core/dom.js';
import { createLocationPicker } from '../components/location-picker.js';
import { isMapAvailable, hasLocation } from '../components/map-base.js';

const $ = id => document.getElementById(id);

const form = $('announcementForm');
const statusInput = $('noticeStatus');
const typeInput = $('noticeType');
const photoInput = $('noticePhoto');
const photoPreview = $('photoPreview');
const photoPlaceholder = $('photoPlaceholder');
const removePhotoBtn = $('removePhotoBtn');
const saveButton = $('publishBtn');
const formError = $('formError');

const STATUS_SETTINGS = {
    DRAFT: {
        pill: 'status-draft', icon: 'bi-pencil-square',
        help: 'Saved in the admin library for later editing. It will not appear on the public website.',
        button: { icon: 'bi-save', create: 'Save as Draft', edit: 'Save Draft Changes' }
    },
    PUBLISHED: {
        pill: 'status-published', icon: 'bi-check-circle-fill',
        help: 'Visible on the public dashboard, announcement page and live map from the announcement date and time.',
        button: { icon: 'bi-send-fill', create: 'Publish Announcement', edit: 'Update & Publish' }
    },
    ARCHIVED: {
        pill: 'status-archived', icon: 'bi-archive-fill',
        help: 'Removed from public view but kept in the admin library for reference.',
        button: { icon: 'bi-archive-fill', create: 'Create as Archived', edit: 'Save as Archived' }
    }
};

let library = [];          // announcements loaded from the API
let editingItem = null;    // the record being edited, or null when creating
let removeExistingImage = false;
let previewObjectUrl = null;
let picker = null;

/* ---------- small helpers ---------- */

function showFormError(message) {
    formError.textContent = message;
    formError.hidden = !message;
    if (message) formError.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function setDefaultPublicationDateTime() {
    const now = toMytInputs(new Date().toISOString());
    $('publishedDate').value = now.date;
    $('publishedTime').value = now.time;
}

function populateTypeOptions() {
    for (const [code, info] of Object.entries(NOTICE_TYPES)) {
        typeInput.append(new Option(info.label, code));
    }
}

/* ---------- status pill and button label ---------- */

function setStatus(status) {
    const safeStatus = Object.hasOwn(STATUS_SETTINGS, status) ? status : 'DRAFT';
    const settings = STATUS_SETTINGS[safeStatus];
    statusInput.value = safeStatus;

    const pill = $('currentStatus');
    pill.className = `status-pill ${settings.pill}`;
    pill.replaceChildren(icon(settings.icon, 'me-1'), safeStatus);

    $('statusHelp').textContent = settings.help;

    const label = editingItem ? settings.button.edit : settings.button.create;
    saveButton.replaceChildren(icon(settings.button.icon, 'me-2'), label);
    saveButton.classList.toggle('archive-action', safeStatus === 'ARCHIVED');
}

/* ---------- photo ---------- */

function showPhotoPreview(url) {
    photoPreview.hidden = !url;
    photoPlaceholder.hidden = Boolean(url);
    if (url) photoPreview.src = url;
    else photoPreview.removeAttribute('src');
    removePhotoBtn.hidden = !url;
}

function clearPreviewObjectUrl() {
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = null;
}

function onPhotoSelected() {
    const file = photoInput.files[0];
    clearPreviewObjectUrl();
    if (!file) {
        showPhotoPreview(removeExistingImage ? '' : safeImageUrl(editingItem?.imageUrl));
        return;
    }

    // Check type and size early (the server checks again).
    let problem = '';
    if (!CONFIG.allowedPhotoTypes.includes(file.type)) problem = 'Please choose a PNG, JPG or WebP image.';
    else if (file.size > CONFIG.maxPhotoBytes) problem = 'Please choose an image smaller than 1 MB.';

    if (problem) {
        photoInput.value = '';
        alert(problem);
        showPhotoPreview(removeExistingImage ? '' : safeImageUrl(editingItem?.imageUrl));
        return;
    }

    previewObjectUrl = URL.createObjectURL(file); // local preview without reading the whole file into memory
    showPhotoPreview(previewObjectUrl);
}

function onRemovePhoto() {
    photoInput.value = '';
    clearPreviewObjectUrl();
    removeExistingImage = true;
    showPhotoPreview('');
}

/* ---------- validation ---------- */

function validateConstructionPeriod() {
    const parts = ['startDate', 'startTime', 'endDate', 'endTime'].map(id => $(id).value);
    if (!parts.some(Boolean)) return true;

    if (parts.some(value => !value)) {
        showFormError('For a construction period, complete all four date/time fields or leave all four blank.');
        return false;
    }
    const start = fromMytInputs(parts[0], parts[1]);
    const end = fromMytInputs(parts[2], parts[3]);
    if (Date.parse(start) >= Date.parse(end)) {
        showFormError('The end date and time must be later than the start date and time.');
        return false;
    }
    return true;
}

/** Returns true when the form can be sent for the chosen status. */
function validateForm(status) {
    // Remove leading/trailing spaces so "   " does not count as an answer.
    for (const field of form.querySelectorAll('input[type="text"], textarea')) {
        field.value = field.value.trim();
    }

    const titleInput = $('noticeTitle');
    if (!titleInput.value) {
        showFormError('Please enter an announcement title.');
        titleInput.focus();
        return false;
    }

    if (status !== 'DRAFT') {
        if (!form.checkValidity()) {
            form.reportValidity();
            return false;
        }
        const location = picker?.getLocation();
        if (!location) {
            picker?.showError('Please drop a pin on the map to show where this announcement applies.');
            return false;
        }
        if (!location.address) {
            showFormError('Please enter the address for the selected pin.');
            $('affectedArea').focus();
            return false;
        }
    }

    return validateConstructionPeriod();
}

/* ---------- collect / fill the form ---------- */

function collectPayload(status) {
    const location = picker?.getLocation();
    return {
        title: $('noticeTitle').value,
        noticeType: typeInput.value || null,
        priority: $('noticePriority').value,
        status,
        affectedArea: $('affectedArea').value.trim(),
        latitude: location ? location.latitude : null,
        longitude: location ? location.longitude : null,
        description: $('noticeDescription').value,
        highlight: $('noticeHighlight').value,
        advice: $('noticeAdvice').value,
        publishedAt: fromMytInputs($('publishedDate').value, $('publishedTime').value),
        startAt: fromMytInputs($('startDate').value, $('startTime').value),
        endAt: fromMytInputs($('endDate').value, $('endTime').value),
        imageFile: photoInput.files[0] || null,
        removeImage: removeExistingImage
    };
}

function fillDateInputs(dateId, timeId, iso) {
    const values = toMytInputs(iso);
    $(dateId).value = values.date;
    $(timeId).value = values.time;
}

function setEditMode(item) {
    editingItem = item;
    removeExistingImage = false;
    showFormError('');

    $('pageTitle').textContent = 'Edit announcement';
    $('formDescription').textContent = 'Saving will update this announcement rather than create a duplicate.';
    $('form-title').textContent = 'Edit announcement details';
    $('editingNoticeLabel').textContent = `You are editing: ${item.title || 'Untitled announcement'}`;
    $('editingNoticeBanner').hidden = false;

    $('noticeTitle').value = item.title || '';
    typeInput.value = item.noticeType || '';
    $('noticePriority').value = item.priority || 'MEDIUM';
    $('noticeDescription').value = item.description || '';
    $('noticeHighlight').value = item.highlight || '';
    $('noticeAdvice').value = item.advice || '';

    fillDateInputs('publishedDate', 'publishedTime', item.publishedAt);
    fillDateInputs('startDate', 'startTime', item.startAt);
    fillDateInputs('endDate', 'endTime', item.endAt);
    if (!item.publishedAt) setDefaultPublicationDateTime();

    picker?.setType(item.noticeType);
    picker?.setLocation({ latitude: item.latitude, longitude: item.longitude, address: item.affectedArea });
    if (!picker) $('affectedArea').value = item.affectedArea || '';

    photoInput.value = '';
    clearPreviewObjectUrl();
    showPhotoPreview(safeImageUrl(item.imageUrl));
    setStatus(item.status || 'DRAFT');

    $('form-title').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function resetForm() {
    form.reset();
    editingItem = null;
    removeExistingImage = false;
    showFormError('');
    clearPreviewObjectUrl();

    $('pageTitle').textContent = 'Create an announcement';
    $('formDescription').textContent = 'Complete the required fields before publishing.';
    $('form-title').textContent = 'Announcement details';
    $('editingNoticeBanner').hidden = true;

    picker?.clear();
    picker?.resetView();
    showPhotoPreview('');
    setStatus('DRAFT');
    setDefaultPublicationDateTime();
}

/* ---------- library ---------- */

function statusBadge(status) {
    const settings = STATUS_SETTINGS[status] || STATUS_SETTINGS.DRAFT;
    return el('span', { class: `status-pill ${settings.pill}`, text: status || 'DRAFT' });
}

function libraryRow(item) {
    const isScheduled = item.status === 'PUBLISHED' && Date.parse(item.publishedAt) > Date.now();

    const titleCell = el('td', {},
        el('div', { class: 'fw-semibold announcement-row-title', text: item.title || 'Untitled draft' }),
        el('small', { class: 'd-block text-muted mt-1' },
            hasLocation(item) ? icon('bi-geo-alt-fill', 'me-1') : icon('bi-exclamation-circle', 'me-1 text-warning'),
            item.affectedArea || 'No map location yet')
    );

    const dateCell = el('td', {},
        formatDateTime(item.publishedAt),
        isScheduled ? el('small', { class: 'd-block text-muted', text: 'Scheduled (not public yet)' }) : null
    );

    const actions = el('td', { class: 'text-end text-nowrap' },
        el('button', {
            type: 'button', class: 'btn btn-sm btn-outline-primary me-1',
            dataset: { action: 'edit', id: item.id }
        }, icon('bi-pencil-square', 'me-1'), 'Edit'),
        item.status === 'PUBLISHED' && !isScheduled
            ? el('a', { class: 'btn btn-sm btn-outline-secondary', href: announcementUrl(item.id) }, icon('bi-box-arrow-up-right', 'me-1'), 'View')
            : null
    );

    return el('tr', {},
        titleCell,
        el('td', { text: item.noticeType ? typeInfo(item.noticeType).label : '—' }),
        dateCell,
        el('td', {}, statusBadge(item.status)),
        actions
    );
}

/* ---------- NEW: library filters (search, type, period, status) ---------- */

/** NEW: fill the library's "All types" dropdown from the same list the form uses. */
function fillLibraryTypeFilter() {
    const select = $('libraryTypeFilter');
    for (const [code, info] of Object.entries(NOTICE_TYPES)) {
        select.append(new Option(info.label, code));
    }
}

/**
 * NEW: true if one announcement passes every filter the admin has chosen.
 * Same idea as matchesFilters() in dashboard.js, plus the status filter
 * and a "No period set" choice (drafts often have no dates yet).
 */
function matchesLibraryFilters(item) {
    const query = $('librarySearch').value.trim().toLowerCase();
    const type = $('libraryTypeFilter').value;
    const timing = $('libraryTimingFilter').value;
    const status = $('statusFilter').value;

    if (status !== 'ALL' && item.status !== status) return false;
    if (type !== 'ALL' && item.noticeType !== type) return false;
    if (timing !== 'ALL') {
        const key = getTiming(item)?.key ?? 'none'; // getTiming() gives null when there are no dates
        if (key !== timing) return false;
    }
    if (query) {
        // Search the title, the detected address and the type name (e.g. "closure")
        const text = `${item.title || ''} ${item.affectedArea || ''} ${typeInfo(item.noticeType).label}`.toLowerCase();
        if (!text.includes(query)) return false;
    }
    return true;
}

/** NEW: put every filter back to its default and redraw the table. */
function resetLibraryFilters() {
    $('librarySearch').value = '';
    $('libraryTypeFilter').value = 'ALL';
    $('libraryTimingFilter').value = 'ALL';
    $('statusFilter').value = 'ALL';
    renderLibrary();
}

/* ---------- END NEW: library filters ---------- */

function renderLibrary() {
    const tbody = $('announcementLibraryBody');
    const sorted = [...library].sort((a, b) => (Date.parse(b.updatedAt || b.createdAt) || 0) - (Date.parse(a.updatedAt || a.createdAt) || 0));
    // CHANGED: was "status only"; now every filter is checked by matchesLibraryFilters()
    const visible = sorted.filter(matchesLibraryFilters);

    // NEW: "Showing X of Y" under the filters (the coloured stat boxes below still count ALL records)
    $('libraryCount').textContent = library.length
        ? `Showing ${visible.length} of ${library.length} announcement${library.length === 1 ? '' : 's'}`
        : '';

    $('totalCount').textContent = library.length;
    $('draftCount').textContent = library.filter(item => item.status === 'DRAFT').length;
    $('publishedCount').textContent = library.filter(item => item.status === 'PUBLISHED').length;
    $('archivedCount').textContent = library.filter(item => item.status === 'ARCHIVED').length;

    if (!visible.length) {
        // CHANGED: when filters hide everything, offer a "Clear filters" button inside the empty row
        const cell = el('td', { colspan: '5', class: 'text-center text-muted py-4' },
            library.length ? 'No announcements match your filters. ' : 'No announcements have been created yet.',
            library.length ? el('button', { type: 'button', class: 'btn btn-link btn-sm p-0 align-baseline', text: 'Clear filters', onclick: resetLibraryFilters }) : null
        );
        tbody.replaceChildren(el('tr', {}, cell));
        return;
    }
    tbody.replaceChildren(...visible.map(libraryRow));
}

async function loadLibrary() {
    const tbody = $('announcementLibraryBody');
    tbody.replaceChildren(el('tr', {}, el('td', { colspan: '5', class: 'text-center text-muted py-4', text: 'Loading announcements...' })));
    try {
        library = await api.adminAnnouncements.list();
        renderLibrary();
    } catch (error) {
        tbody.replaceChildren(el('tr', {}, el('td', { colspan: '5', class: 'text-center text-danger py-4', text: `Could not load the library: ${error.message}` })));
    }
}

/* ---------- saving ---------- */

const CONFIRMATIONS = {
    DRAFT: { create: 'Draft saved successfully!', edit: 'Draft changes saved successfully!', text: 'It stays in the admin library and is not visible on the public website.' },
    PUBLISHED: { create: 'Announcement published successfully!', edit: 'Announcement updated and published!', text: 'It appears on the public dashboard and live map from its announcement date and time.' },
    ARCHIVED: { create: 'Notice created as archived!', edit: 'Announcement archived successfully!', text: 'It is hidden from the public website but remains in the admin library.' }
};

function showConfirmation(status, wasEditing) {
    const text = CONFIRMATIONS[status];
    $('publishSuccessTitle').textContent = wasEditing ? text.edit : text.create;
    // Built with DOM nodes instead of innerHTML.
    $('publishSuccessMessage').replaceChildren('This announcement is marked as ', el('strong', { text: status }), `. ${text.text}`);

    if (window.bootstrap) {
        bootstrap.Modal.getOrCreateInstance($('publishSuccessModal')).show();
    } else {
        alert($('publishSuccessTitle').textContent);
        resetForm();
    }
}

async function onSubmit(event) {
    event.preventDefault();
    showFormError('');

    const status = statusInput.value;
    if (!validateForm(status)) return;

    const wasEditing = Boolean(editingItem);
    saveButton.disabled = true;
    try {
        const payload = collectPayload(status);
        if (wasEditing) await api.adminAnnouncements.update(editingItem.id, payload);
        else await api.adminAnnouncements.create(payload);

        await loadLibrary();
        showConfirmation(status, wasEditing);
    } catch (error) {
        if (error.status === 401) {
            window.location.href = 'login.html?next=admin-announcement.html';
            return;
        }
        showFormError(error.message || 'The announcement could not be saved.');
    } finally {
        saveButton.disabled = false;
    }
}

/* ---------- start ---------- */

function setupLocationPicker() {
    if (!isMapAvailable()) {
        // Map library failed to load: let the admin type the address instead.
        $('locationMap').hidden = true;
        $('affectedArea').readOnly = false;
        $('locationStatus').textContent = 'The map could not be loaded. Type the address instead (the announcement will have no map pin).';
        return;
    }
    picker = createLocationPicker({
        mapEl: $('locationMap'),
        latInput: $('latitude'),
        lngInput: $('longitude'),
        addressInput: $('affectedArea'),
        statusEl: $('locationStatus'),
        editAddressBtn: $('editAddressBtn'),
        clearBtn: $('clearPinBtn'),
        searchInput: $('locationSearch'),
        searchBtn: $('locationSearchBtn'),
        resultsEl: $('locationResults')
    });
}

async function init() {
    const { allowed } = await navbarReady;
    if (!allowed) return; // navbar.js is already redirecting to the login page

    $('mockNotice').hidden = !isMockBackend;
    populateTypeOptions();
    setupLocationPicker();
    resetForm();

    photoInput.addEventListener('change', onPhotoSelected);
    removePhotoBtn.addEventListener('click', onRemovePhoto);
    statusInput.addEventListener('change', () => setStatus(statusInput.value));
    typeInput.addEventListener('change', () => picker?.setType(typeInput.value));
    form.addEventListener('submit', onSubmit);

    $('cancelEditBtn').addEventListener('click', resetForm);
    $('refreshListBtn').addEventListener('click', loadLibrary);
    // NEW: library filters. Dropdowns redraw straight away; typing in the search box waits
    // 200 ms after the last key (debounce) so the table isn't redrawn on every single letter.
    fillLibraryTypeFilter();
    $('librarySearch').addEventListener('input', debounce(renderLibrary, 200));
    $('libraryTypeFilter').addEventListener('change', renderLibrary);
    $('libraryTimingFilter').addEventListener('change', renderLibrary);
    $('statusFilter').addEventListener('change', renderLibrary);
    $('clearLibraryFiltersBtn').addEventListener('click', resetLibraryFilters);
    $('publishSuccessModal').addEventListener('hidden.bs.modal', resetForm);

    $('announcementLibraryBody').addEventListener('click', event => {
        const button = event.target.closest('[data-action="edit"]');
        if (!button) return;
        const item = library.find(record => record.id === button.dataset.id);
        if (item) setEditMode(item);
        else loadLibrary();
    });

    loadLibrary();
}

init();
