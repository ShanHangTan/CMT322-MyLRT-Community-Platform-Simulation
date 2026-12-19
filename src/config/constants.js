/**
 * Fixed values shared by the server.
 * They are the same as in public/js/core/config.js and format.js and as the CHECK rules in db/schema.sql.
 * If you change one, change the others too.
 */

export const NOTICE_TYPES = [
    'ROAD_CONDITION', 'ROAD_CLOSURE', 'SCHEDULED_DISRUPTION',
    'SAFETY_WARNING', 'PEDESTRIAN_ACCESS', 'GENERAL_ANNOUNCEMENT'
];
export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
export const STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];

// Feedback ticket categories (codes match the CHECK constraint on public.tickets.category).
export const TICKET_CATEGORIES = Object.freeze({
    noise: 'Excessive Noise',
    dust: 'Dust & Air Quality',
    access: 'Blocked Access',
    safety: 'Safety Hazard'
});
export const TICKET_CATEGORY_CODES = Object.keys(TICKET_CATEGORIES);

// A box around Penang: [[south, west], [north, east]]
export const PENANG_BOUNDS = [[5.10, 100.15], [5.62, 100.57]];

export const MAX_PHOTO_BYTES = 1024 * 1024; // 1 MB
export const ALLOWED_PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

// bcrypt "cost": each +1 doubles the time needed to check a password (12 takes about 0.25 s).
// Slow on purpose: it makes guessing millions of passwords impractical.
export const BCRYPT_COST = 12;

// Where each role lands after logging in (same as HOME_BY_ROLE in auth-shared.js).
export const HOME_BY_ROLE = { admin: 'admin-monitoring.html', member: 'dashboard.html' };

// NEW: security questions for "Forgot password?" (code -> text shown to the user).
// The codes are what the database stores (see the CHECK rule in db/schema.sql);
// the same list is in public/js/core/security-questions.js for the register page.
export const SECURITY_QUESTIONS = Object.freeze({
    FIRST_SCHOOL: 'What was the name of your first primary school?',
    FIRST_PET: 'What was the name of your first pet?',
    CHILDHOOD_NICKNAME: 'What was your childhood nickname?',
    MOTHER_MAIDEN_NAME: "What is your mother's maiden name?",
    CHILDHOOD_STREET: 'What was the name of the street you grew up on?'
});

/**
 * NEW: answers are compared in a forgiving way: "  SK  Bayan Lepas " and "sk bayan lepas" are the same.
 * (Same as lower(regexp_replace(trim(...), '\s+', ' ', 'g')) in db/account-tools.sql.)
 */
export const normaliseAnswer = answer => answer.trim().toLowerCase().replace(/\s+/g, ' ');
