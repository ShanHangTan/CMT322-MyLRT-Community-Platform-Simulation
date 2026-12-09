/**
 * TEMPORARY mock backend (front-end demonstration only).
 *
 * It behaves like the planned Express API but keeps data in this browser:
 *   - localStorage   -> announcements and registered demo users
 *   - sessionStorage -> who is logged in (cleared when the browser tab closes)
 *
 * It copies the server rules on purpose (only PUBLISHED announcements are public,
 * only admins can manage announcements, the same validation), so pages behave the
 * same before and after the real backend is connected.
 *
 * BACKEND: delete this file once CONFIG.useMockBackend is false.
 * Do not treat it as real security: anything in the browser can be changed by the user.
 */
import { CONFIG } from './config.js';
import { ApiError } from './api-error.js';
import { SECURITY_QUESTIONS } from './security-questions.js';

const KEYS = {
    announcements: 'mylrt.mock.announcements.v2',
    users: 'mylrt.mock.users.v2', // CHANGED v1 -> v2: demo users now have security questions
    session: 'mylrt.mock.session.v1'
};

/** Demo accounts shown on the login page while in mock mode. */
export const DEMO_ACCOUNTS = Object.freeze([
    { role: 'admin', fullName: 'Project Admin', email: 'admin@mylrt.demo', password: 'Admin@123' },
    { role: 'member', fullName: 'Aisyah Rahman', email: 'member@mylrt.demo', password: 'Member@123' }
]);

/* ---------- helpers ---------- */

// Small delay so loading states can be seen, like a real network request.
const wait = (ms = 250) => new Promise(resolve => setTimeout(resolve, ms));
const hoursFromNow = hours => new Date(Date.now() + hours * 3600000).toISOString();

function readJson(storage, key, fallback) {
    try {
        const value = JSON.parse(storage.getItem(key));
        return value ?? fallback;
    } catch {
        return fallback;
    }
}

function writeJson(storage, key, value) {
    try {
        storage.setItem(key, JSON.stringify(value));
    } catch {
        throw new ApiError(507, 'Browser storage is full. Try a smaller photo.');
    }
}

/**
 * Mock-only password hashing (SHA-256 via the Web Crypto API).
 * BACKEND: the real server uses bcrypt (salted, slow hash). SHA-256 alone is NOT enough for real passwords.
 */
async function sha256(text) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

const normaliseAnswer = answer => String(answer).trim().toLowerCase().replace(/\s+/g, ' ');

const publicUser = user => ({ id: user.id, fullName: user.fullName, email: user.email, role: user.role });

/* ---------- sample data ---------- */

/**
 * Sample announcements (demonstration content, coordinates are approximate).
 * BACKEND: the same rows go into db/seed.sql.
 */
function sampleAnnouncements() {
    const base = { createdAt: hoursFromNow(-200), updatedAt: hoursFromNow(-30) };
    return [
        {
            ...base,
            id: 'night-work-macalister',
            title: 'Night Construction Works Along Jalan Macalister',
            noticeType: 'SCHEDULED_DISRUPTION', priority: 'HIGH', status: 'PUBLISHED',
            affectedArea: 'Jalan Macalister, George Town, 10400 George Town, Penang',
            latitude: 5.4172, longitude: 100.3238,
            imageUrl: 'images/jalan_mac.jpg',
            publishedAt: hoursFromNow(-30), startAt: hoursFromNow(-6), endAt: hoursFromNow(24 * 14),
            description: 'Night construction activities are scheduled along a section of Jalan Macalister as part of the Penang LRT Mutiara Line works. Activities may include equipment movement, material delivery and other construction operations. The work is planned to take place during the night to reduce disruption to daytime traffic.',
            highlight: 'Work is provisionally scheduled from 10:00 PM to 5:00 AM.\nNearby residents may experience temporary construction noise during these hours.',
            advice: 'Residents are advised to keep windows closed if noise becomes disruptive. Motorists should follow temporary traffic signs and directions from on-site personnel.'
        },
        {
            ...base,
            id: 'lane-closure-komtar',
            title: 'Temporary Lane Closure Near Komtar',
            noticeType: 'ROAD_CONDITION', priority: 'MEDIUM', status: 'PUBLISHED',
            affectedArea: 'Jalan Penang, near Komtar, 10000 George Town, Penang',
            latitude: 5.4141, longitude: 100.3305,
            imageUrl: 'images/komtar.jpeg',
            publishedAt: hoursFromNow(-52), startAt: hoursFromNow(-24), endAt: hoursFromNow(24 * 6),
            description: 'A temporary lane closure is in place near the Komtar area to support planned construction activities. Motorists may experience slower traffic and should allow additional travel time when passing through the affected section.',
            highlight: 'One lane closed near Komtar.\nExpect slower traffic during peak hours.',
            advice: 'Please follow the temporary traffic signs, observe instructions from traffic personnel and consider using an alternative route where appropriate.'
        },
        {
            ...base,
            id: 'pedestrian-access-burma',
            title: 'Pedestrian Access Update Near Jalan Burma',
            noticeType: 'PEDESTRIAN_ACCESS', priority: 'LOW', status: 'PUBLISHED',
            affectedArea: 'Jalan Burma, Pulau Tikus, 10350 George Town, Penang',
            latitude: 5.4276, longitude: 100.3141,
            imageUrl: 'images/jalan_burma.jpg',
            publishedAt: hoursFromNow(-100), startAt: null, endAt: null,
            description: 'Pedestrian access arrangements near a section of Jalan Burma have been adjusted to provide a safer route around the construction area. Pedestrians may be directed to a temporary walkway while works are taking place.',
            highlight: 'A temporary covered walkway is in use.\nSome kerb crossings have moved.',
            advice: 'Use the designated pedestrian walkway, avoid entering barricaded construction zones and take extra care when crossing roads near the work area.'
        },
        {
            ...base,
            id: 'slip-road-gelugor',
            title: 'Temporary Slip Road Closure Near Gelugor',
            noticeType: 'ROAD_CLOSURE', priority: 'HIGH', status: 'PUBLISHED',
            affectedArea: 'Jalan Sultan Azlan Shah, Gelugor, 11700 Gelugor, Penang',
            latitude: 5.3610, longitude: 100.3060,
            imageUrl: '',
            publishedAt: hoursFromNow(-20), startAt: hoursFromNow(48), endAt: hoursFromNow(24 * 9),
            description: 'A slip road near Gelugor will be closed temporarily so that piling equipment can be moved into the work zone safely.',
            highlight: 'Slip road closed for about one week.\nDetour signs will be placed before the junction.',
            advice: 'Motorists heading towards the university area should use the signed detour and allow an extra 10 to 15 minutes.'
        },
        {
            ...base,
            id: 'heavy-vehicles-bayan-baru',
            title: 'Safety Warning: Heavy Vehicle Movement Near Bayan Baru',
            noticeType: 'SAFETY_WARNING', priority: 'CRITICAL', status: 'PUBLISHED',
            affectedArea: 'Persiaran Mahsuri, Bayan Baru, 11950 Bayan Lepas, Penang',
            latitude: 5.3255, longitude: 100.2870,
            imageUrl: '',
            publishedAt: hoursFromNow(-6), startAt: hoursFromNow(-6), endAt: hoursFromNow(24 * 30),
            description: 'Heavy construction vehicles will enter and exit the work site frequently throughout the day.',
            highlight: 'Frequent heavy vehicle crossings.\nFlag personnel on site from 8:00 AM to 6:00 PM.',
            advice: 'Pedestrians and motorcyclists should stay alert, keep to marked paths and follow instructions from flag personnel.'
        },
        {
            ...base,
            id: 'draft-station-entrance',
            title: 'Station Entrance Relocation',
            noticeType: 'PEDESTRIAN_ACCESS', priority: 'MEDIUM', status: 'DRAFT',
            affectedArea: 'Gelugor, 11700 Gelugor, Penang',
            latitude: 5.3695, longitude: 100.3080,
            imageUrl: '', publishedAt: null, startAt: null, endAt: null,
            description: '', highlight: '', advice: ''
        },
        {
            ...base,
            id: 'archived-water-pipe',
            title: 'Resolved: Water Pipe Relocation Complete',
            noticeType: 'GENERAL_ANNOUNCEMENT', priority: 'LOW', status: 'ARCHIVED',
            affectedArea: 'Bayan Lepas, 11900 Bayan Lepas, Penang',
            latitude: 5.2970, longitude: 100.2610,
            imageUrl: '',
            publishedAt: hoursFromNow(-24 * 20), startAt: hoursFromNow(-24 * 19), endAt: hoursFromNow(-24 * 8),
            description: 'Water pipe relocation works have been completed.',
            highlight: 'All lanes have reopened.',
            advice: 'No further action is needed.'
        }
    ];
}

/** Seed only when nothing is stored yet (fixes the old bug that wiped saved announcements). */
function readAnnouncements() {
    const stored = readJson(localStorage, KEYS.announcements, null);
    if (Array.isArray(stored)) return stored;

    const seeded = sampleAnnouncements();
    writeJson(localStorage, KEYS.announcements, seeded);
    return seeded;
}

async function readUsers() {
    const stored = readJson(localStorage, KEYS.users, null);
    if (Array.isArray(stored)) return stored;

    const seeded = await Promise.all(DEMO_ACCOUNTS.map(async (account, index) => ({
        id: `demo-user-${index + 1}`,
        fullName: account.fullName,
        email: account.email,
        role: account.role,
        passwordHash: await sha256(account.password),
        // NEW: only the demo MEMBER gets a question (Comel); admins are reset by the team
        securityQuestion: account.role === 'member' ? 'FIRST_PET' : null,
        securityAnswerHash: account.role === 'member' ? await sha256('comel') : null
    })));
    writeJson(localStorage, KEYS.users, seeded);
    return seeded;
}

const currentUser = () => readJson(sessionStorage, KEYS.session, null);

function requireAdmin() {
    const user = currentUser();
    if (!user) throw new ApiError(401, 'Please log in first.');
    if (user.role !== 'admin') throw new ApiError(403, 'Only administrators can manage announcements.');
}

/* Same public rule as the server: PUBLISHED and the publication time has arrived. */
const isPublic = item => item.status === 'PUBLISHED' && Date.parse(item.publishedAt) <= Date.now();
const byNewest = (a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0);

/* ---------- validation (mirrors the server-side rules) ---------- */

function inPenang(lat, lng) {
    const [[south, west], [north, east]] = CONFIG.penangBounds;
    return lat >= south && lat <= north && lng >= west && lng <= east;
}

function validateAnnouncement(payload) {
    const title = String(payload.title || '').trim();
    if (!title) throw new ApiError(400, 'A title is required.', { field: 'title' });
    if (title.length > 150) throw new ApiError(400, 'The title must be 150 characters or fewer.', { field: 'title' });
    if (!['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(payload.status)) throw new ApiError(400, 'Invalid status.');

    const hasPin = payload.latitude !== null && payload.longitude !== null;
    if (hasPin && !inPenang(payload.latitude, payload.longitude)) {
        throw new ApiError(400, 'The map pin must be inside Penang.', { field: 'location' });
    }

    if (payload.status !== 'DRAFT') {
        const required = ['noticeType', 'affectedArea', 'description', 'highlight', 'advice', 'publishedAt'];
        const missing = required.find(field => !String(payload[field] || '').trim());
        if (missing) throw new ApiError(400, 'Please complete all required fields before publishing.', { field: missing });
        if (!hasPin) throw new ApiError(400, 'Please drop a pin on the map.', { field: 'location' });
    }

    if ((payload.startAt && !payload.endAt) || (!payload.startAt && payload.endAt)) {
        throw new ApiError(400, 'Construction period needs both a start and an end.');
    }
    if (payload.startAt && Date.parse(payload.startAt) >= Date.parse(payload.endAt)) {
        throw new ApiError(400, 'The end of the construction period must be after the start.');
    }
}

function readImage(file) {
    return new Promise((resolve, reject) => {
        if (!CONFIG.allowedPhotoTypes.includes(file.type)) {
            reject(new ApiError(400, 'Photos must be PNG, JPG or WebP images.'));
            return;
        }
        if (file.size > CONFIG.maxPhotoBytes) {
            reject(new ApiError(400, 'Please choose a photo smaller than 1 MB.'));
            return;
        }
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new ApiError(400, 'The selected photo could not be read.'));
        reader.readAsDataURL(file);
    });
}

async function buildRecord(payload, existing = null) {
    validateAnnouncement(payload);

    let imageUrl = existing?.imageUrl || '';
    if (payload.removeImage) imageUrl = '';
    if (payload.imageFile) imageUrl = await readImage(payload.imageFile);

    const now = new Date().toISOString();
    return {
        id: existing?.id || crypto.randomUUID(),
        title: payload.title.trim(),
        noticeType: payload.noticeType || null,
        priority: payload.priority || 'MEDIUM',
        status: payload.status,
        affectedArea: payload.affectedArea || '',
        latitude: payload.latitude,
        longitude: payload.longitude,
        description: payload.description || '',
        highlight: payload.highlight || '',
        advice: payload.advice || '',
        imageUrl,
        publishedAt: payload.publishedAt || null,
        startAt: payload.startAt || null,
        endAt: payload.endAt || null,
        createdAt: existing?.createdAt || now,
        updatedAt: now
    };
}

/* ---------- the mock API (same shape as httpBackend in api.js) ---------- */

export const mockBackend = {
    auth: {
        async me() {
            await wait(60);
            return currentUser();
        },

        async login({ email, password }) {
            await wait();
            const users = await readUsers();
            const user = users.find(u => u.email === String(email).trim().toLowerCase());
            // Same message for "no such email" and "wrong password", so attackers cannot discover accounts.
            if (!user || user.passwordHash !== await sha256(password)) {
                throw new ApiError(401, 'Incorrect email or password.');
            }
            writeJson(sessionStorage, KEYS.session, publicUser(user));
            return publicUser(user);
        },

        async register({ fullName, email, password, securityQuestion, securityAnswer }) {
            await wait();
            const users = await readUsers();
            const normalisedEmail = String(email).trim().toLowerCase();
            if (users.some(u => u.email === normalisedEmail)) {
                throw new ApiError(409, 'An account with this email already exists.', { field: 'email' });
            }
            // Public registration always creates a community member, never an admin.
            const user = {
                id: crypto.randomUUID(),
                fullName: String(fullName).trim(),
                email: normalisedEmail,
                role: 'member',
                passwordHash: await sha256(password),
                securityQuestion,                                         // NEW
                securityAnswerHash: await sha256(normaliseAnswer(securityAnswer || ''))
            };
            writeJson(localStorage, KEYS.users, [...users, user]);
            writeJson(sessionStorage, KEYS.session, publicUser(user));
            return publicUser(user);
        },

        async logout() {
            await wait(80);
            sessionStorage.removeItem(KEYS.session);
        },

        // NEW: forgot password (same behaviour as the server, including the "decoy" question)
        async forgotPasswordQuestion(email) {
            await wait();
            const normalised = String(email).trim().toLowerCase();
            const user = (await readUsers()).find(u => u.email === normalised);
            const codes = Object.keys(SECURITY_QUESTIONS);
            const decoy = codes[(await sha256(normalised)).charCodeAt(0) % codes.length];
            return SECURITY_QUESTIONS[user?.securityQuestion || decoy];
        },

        async resetPassword({ email, answer, newPassword }) {
            await wait();
            const users = await readUsers();
            const user = users.find(u => u.email === String(email).trim().toLowerCase());
            if (!user?.securityAnswerHash || user.securityAnswerHash !== await sha256(normaliseAnswer(answer))) {
                throw new ApiError(400, "That answer doesn't match our records. Check it and try again, or contact the myLRT team.", { field: 'answer' });
            }
            user.passwordHash = await sha256(newPassword);
            writeJson(localStorage, KEYS.users, users);
        }
    },

    announcements: {
        async listPublished() {
            await wait();
            return readAnnouncements().filter(isPublic).sort(byNewest);
        },

        async getPublished(id) {
            await wait();
            const item = readAnnouncements().find(record => record.id === id);
            if (!item || !isPublic(item)) throw new ApiError(404, 'Announcement not found.');
            return item;
        }
    },

    adminAnnouncements: {
        async list() {
            await wait();
            requireAdmin();
            return readAnnouncements();
        },

        async create(payload) {
            await wait();
            requireAdmin();
            const record = await buildRecord(payload);
            writeJson(localStorage, KEYS.announcements, [record, ...readAnnouncements()]);
            return record;
        },

        async update(id, payload) {
            await wait();
            requireAdmin();
            const items = readAnnouncements();
            const existing = items.find(item => item.id === id);
            if (!existing) throw new ApiError(404, 'This announcement no longer exists. Refresh the page.');
            const record = await buildRecord(payload, existing);
            writeJson(localStorage, KEYS.announcements, items.map(item => (item.id === id ? record : item)));
            return record;
        }
    }
};
