/**
 * Community Feedback Submission page (feedback.html).
 *  - Pre-fills the member's name and email from the authenticated session.
 *  - Loads issue categories from GET /api/feedback/categories.
 *  - Validates inputs and optional photo client-side (repeated on server via Zod + multer + magic bytes).
 *  - Submits multipart FormData to POST /api/feedback with X-CSRF-Token via api.js.
 */
import { api } from '../core/api.js';
import { CONFIG } from '../core/config.js';
import { navbarReady } from '../core/navbar.js';
import { icon } from '../core/dom.js';

const STORAGE_KEY = 'mylrt.lastSubmittedTicket';
const MIN_LOCATION_LEN = 2;
const MAX_LOCATION_LEN = 200;
const MIN_DESCRIPTION_LEN = 10;
const MAX_DESCRIPTION_LEN = 2000;

const form = document.getElementById('feedback-form');
const errorBox = document.getElementById('feedbackError');
const fullNameInput = document.getElementById('full-name');
const emailInput = document.getElementById('email');
const categorySelect = document.getElementById('issue-category');
const locationInput = document.getElementById('issue-location');
const descriptionInput = document.getElementById('description');
const descriptionCount = document.getElementById('descriptionCount');
const photoInput = document.getElementById('formFile');
const photoPreviewBox = document.getElementById('photoPreviewBox');
const photoPreviewImg = document.getElementById('photoPreviewImg');
const photoPreviewName = document.getElementById('photoPreviewName');
const photoPreviewSize = document.getElementById('photoPreviewSize');
const removePhotoBtn = document.getElementById('removePhotoBtn');
const submitBtn = document.getElementById('submitBtn');

const FIELD_MAP = {
    category: { input: categorySelect, errorEl: document.getElementById('categoryError') },
    location: { input: locationInput, errorEl: document.getElementById('locationError') },
    description: { input: descriptionInput, errorEl: document.getElementById('descriptionError') },
    photo: { input: photoInput, errorEl: document.getElementById('photoError') },
    image: { input: photoInput, errorEl: document.getElementById('photoError') }
};

let previewObjectUrl = null;
let activeUser = null;

function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = !message;
    if (message) errorBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function setBusy(busy) {
    submitBtn.disabled = busy;
    if (busy) {
        submitBtn.replaceChildren(
            Object.assign(document.createElement('span'), {
                className: 'spinner-border spinner-border-sm me-2',
                role: 'status'
            }),
            'Submitting report...'
        );
    } else {
        submitBtn.replaceChildren(icon('bi-send', 'me-2'), 'Submit report');
    }
}

function clearPreview() {
    if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
        previewObjectUrl = null;
    }
    photoPreviewImg.removeAttribute('src');
    photoPreviewBox.hidden = true;
}

function formatFileSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function validatePhoto() {
    const file = photoInput.files[0];
    if (!file) {
        photoInput.setCustomValidity('');
        clearPreview();
        return true;
    }

    let message = '';
    if (!CONFIG.allowedPhotoTypes.includes(file.type)) {
        message = 'Photos must be PNG, JPG or WebP images.';
    } else if (file.size > CONFIG.maxPhotoBytes) {
        message = 'Please choose a photo smaller than 1 MB.';
    }

    photoInput.setCustomValidity(message);
    document.getElementById('photoError').textContent = message || 'Please choose a PNG, JPG or WebP image smaller than 1 MB.';

    if (message) {
        clearPreview();
        return false;
    }

    clearPreview();
    previewObjectUrl = URL.createObjectURL(file);
    photoPreviewImg.src = previewObjectUrl;
    photoPreviewName.textContent = file.name;
    photoPreviewSize.textContent = formatFileSize(file.size);
    photoPreviewBox.hidden = false;
    return true;
}

function updateDescriptionCounter() {
    descriptionCount.textContent = `${descriptionInput.value.length} / ${MAX_DESCRIPTION_LEN}`;
}

function validateFields() {
    categorySelect.setCustomValidity(categorySelect.value ? '' : 'required');

    const loc = locationInput.value.trim();
    const locValid = loc.length >= MIN_LOCATION_LEN && loc.length <= MAX_LOCATION_LEN;
    locationInput.setCustomValidity(locValid ? '' : 'invalid');
    document.getElementById('locationError').textContent = 'Please enter the location (2 to 200 characters).';

    const desc = descriptionInput.value.trim();
    const descValid = desc.length >= MIN_DESCRIPTION_LEN && desc.length <= MAX_DESCRIPTION_LEN;
    descriptionInput.setCustomValidity(descValid ? '' : 'invalid');
    document.getElementById('descriptionError').textContent = 'Please describe the issue (at least 10 characters).';

    const photoValid = validatePhoto();
    return form.checkValidity() && photoValid;
}

async function loadCategories() {
    try {
        const categories = await api.feedback.categories();
        if (!Array.isArray(categories) || !categories.length) return;
        const placeholder = new Option('Select type...', '', true, true);
        placeholder.disabled = true;
        categorySelect.replaceChildren(
            placeholder,
            ...categories.map(({ code, label }) => new Option(label, code))
        );
    } catch {
        // Keep the built-in static fallback options if the categories lookup fails transiently.
    }
}

async function onSubmit(event) {
    event.preventDefault();
    if (!activeUser) return;
    showError('');

    locationInput.value = locationInput.value.trim();
    descriptionInput.value = descriptionInput.value.trim();
    updateDescriptionCounter();

    form.classList.add('was-validated');
    if (!validateFields()) {
        form.querySelector(':invalid')?.focus();
        return;
    }

    setBusy(true);
    try {
        const ticket = await api.feedback.submit({
            category: categorySelect.value,
            location: locationInput.value,
            description: descriptionInput.value,
            photoFile: photoInput.files[0] || null,
            expectedUserId: activeUser.id
        });

        try {
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
                referenceNo: ticket.referenceNo,
                categoryLabel: ticket.categoryLabel,
                location: ticket.location,
                createdAt: ticket.createdAt
            }));
        } catch {
            // Ignore storage quota / privacy mode issues; the URL query param still carries ?ref=.
        }

        window.location.href = `confirmation.html?ref=${encodeURIComponent(ticket.referenceNo)}`;
    } catch (error) {
        if (error.status === 401) {
            window.location.replace('login.html?next=feedback.html');
            return;
        }
        const fieldTarget = error.details?.field ? FIELD_MAP[error.details.field] : null;
        if (fieldTarget) {
            fieldTarget.input.setCustomValidity('server');
            fieldTarget.errorEl.textContent = error.message;
            fieldTarget.input.focus();
        } else {
            showError(error.status === 429
                ? 'You have submitted too many reports recently. Please wait a few minutes and try again.'
                : error.message || 'Could not submit your report. Please try again.');
        }
        setBusy(false);
    }
}

async function init() {
    const { user, allowed } = await navbarReady;
    if (!allowed || !user) return;

    activeUser = user;
    fullNameInput.value = user.fullName || '';
    emailInput.value = user.email || '';
    updateDescriptionCounter();

    await loadCategories();

    categorySelect.addEventListener('change', () => {
        categorySelect.setCustomValidity(categorySelect.value ? '' : 'required');
    });
    locationInput.addEventListener('input', () => {
        locationInput.setCustomValidity('');
    });
    descriptionInput.addEventListener('input', () => {
        descriptionInput.setCustomValidity('');
        updateDescriptionCounter();
    });
    photoInput.addEventListener('change', validatePhoto);
    removePhotoBtn.addEventListener('click', () => {
        photoInput.value = '';
        photoInput.setCustomValidity('');
        clearPreview();
    });
    window.addEventListener('pagehide', clearPreview);
    submitBtn.disabled = false;
}

form.addEventListener('submit', onSubmit);
init();
