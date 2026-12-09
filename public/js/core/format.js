/**
 * Shared constants and formatting helpers for announcements.
 * Keeping labels here means the admin form, dashboard, detail page and maps
 * always use the same wording (single source of truth).
 */
import { CONFIG } from './config.js';

/**
 * Announcement types: code stored in the database -> label and Bootstrap icon.
 * Pin colours live in css/map.css (.pin-type-<CODE>) so no inline styles are needed (CSP friendly).
 */
export const NOTICE_TYPES = Object.freeze({
    ROAD_CONDITION:       { label: 'Road condition',       icon: 'bi-cone-striped' },
    ROAD_CLOSURE:         { label: 'Road closure',         icon: 'bi-sign-stop-fill' },
    SCHEDULED_DISRUPTION: { label: 'Scheduled disruption', icon: 'bi-calendar-event-fill' },
    SAFETY_WARNING:       { label: 'Safety warning',       icon: 'bi-exclamation-triangle-fill' },
    PEDESTRIAN_ACCESS:    { label: 'Pedestrian access',    icon: 'bi-person-walking' },
    GENERAL_ANNOUNCEMENT: { label: 'General announcement', icon: 'bi-megaphone-fill' }
});

export const PRIORITIES = Object.freeze({
    LOW: { label: 'Low' },
    MEDIUM: { label: 'Medium' },
    HIGH: { label: 'High priority' },
    CRITICAL: { label: 'Critical' }
});

export const STATUSES = Object.freeze(['DRAFT', 'PUBLISHED', 'ARCHIVED']);

/** Type info for a code. Unknown codes fall back to "General announcement". */
export function typeInfo(code) {
    const safeCode = Object.hasOwn(NOTICE_TYPES, code) ? code : 'GENERAL_ANNOUNCEMENT';
    return { code: safeCode, ...NOTICE_TYPES[safeCode] };
}

/* ---------- Dates (always displayed in Malaysia time) ---------- */

const dateFormat = new Intl.DateTimeFormat(CONFIG.locale, { timeZone: CONFIG.timeZone, day: 'numeric', month: 'long', year: 'numeric' });
const timeFormat = new Intl.DateTimeFormat(CONFIG.locale, { timeZone: CONFIG.timeZone, hour: 'numeric', minute: '2-digit' });
const shortFormat = new Intl.DateTimeFormat(CONFIG.locale, { timeZone: CONFIG.timeZone, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

function toDate(value) {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value) {
    const date = toDate(value);
    return date ? dateFormat.format(date) : 'Date unavailable';
}

export function formatTime(value) {
    const date = toDate(value);
    return date ? timeFormat.format(date) : '';
}

/** e.g. "8 Nov 2026, 10:30 am" */
export function formatDateTime(value) {
    const date = toDate(value);
    return date ? shortFormat.format(date) : 'Not set';
}

/**
 * ISO timestamp -> values for <input type="date"> and <input type="time">, in Malaysia time.
 * Returns { date: 'YYYY-MM-DD', time: 'HH:mm' } or empty strings.
 */
export function toMytInputs(value) {
    const date = toDate(value);
    if (!date) return { date: '', time: '' };

    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
        timeZone: CONFIG.timeZone,
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(date).map(part => [part.type, part.value]));

    return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/**
 * Date + time typed by the admin (Malaysia time) -> ISO string in UTC, or null.
 * Malaysia does not use daylight saving, so the offset is always +08:00.
 */
export function fromMytInputs(dateValue, timeValue) {
    if (!dateValue || !timeValue) return null;
    const date = new Date(`${dateValue}T${timeValue}:00+08:00`);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * Is the construction period happening now?
 * Returns { key, label } with key 'upcoming' | 'active' | 'ended', or null if no period is set.
 */
export function getTiming(announcement, now = Date.now()) {
    const start = Date.parse(announcement?.startAt);
    const end = Date.parse(announcement?.endAt);
    if (Number.isNaN(start) || Number.isNaN(end)) return null;
    if (now < start) return { key: 'upcoming', label: 'Upcoming' };
    if (now > end) return { key: 'ended', label: 'Ended' };
    return { key: 'active', label: 'Active now' };
}

/* ---------- Links and images ---------- */

export function announcementUrl(id) {
    return `announcement.html?id=${encodeURIComponent(id)}`;
}

/**
 * Only allow image sources we expect: our own images folder, uploaded data URLs (mock mode),
 * same-origin paths or https URLs (e.g. Supabase Storage). Anything else (javascript:, http:) is dropped.
 */
export function safeImageUrl(url) {
    if (typeof url !== 'string' || !url) return '';
    if (url.startsWith('data:image/')) return url;

    try {
        const parsed = new URL(url, window.location.href);
        if (parsed.origin === window.location.origin || parsed.protocol === 'https:') return parsed.href;
    } catch {
        // Invalid URL: fall through.
    }
    return '';
}
