/**
 * Rules for the admin announcement form (the same rules as admin-announcement.js and the mock backend).
 *
 * The form is sent as multipart/form-data (because of the photo), so EVERY field arrives
 * as text: "" means empty, "5.4172" must become a number, "true" must become true.
 * The helpers below do those conversions.
 */
import { z } from 'zod';
import { NOTICE_TYPES, PRIORITIES, STATUSES, PENANG_BOUNDS } from '../config/constants.js';

/** Optional text with a maximum length; missing becomes "". */
const text = (max, label) => z.string().trim().max(max, `${label} must be ${max} characters or fewer.`).default('');

/** "" -> null, otherwise must be one of `values`. */
const optionalChoice = (values, message) => z.string().trim().default('')
    .transform(value => value || null)
    .refine(value => value === null || values.includes(value), message);

/** "" -> null, otherwise a real number. */
const optionalNumber = label => z.string().trim().default('').transform((value, ctx) => {
    if (!value) return null;
    const number = Number(value);
    if (!Number.isFinite(number)) {
        ctx.addIssue({ code: 'custom', message: `${label} is not a valid number.` });
        return z.NEVER;
    }
    return number;
});

/** "" -> null, otherwise a valid date/time (the page sends ISO text such as 2026-12-09T02:00:00.000Z). */
const optionalDate = label => z.string().trim().default('').transform((value, ctx) => {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        ctx.addIssue({ code: 'custom', message: `${label} is not a valid date and time.` });
        return z.NEVER;
    }
    return date;
});

function inPenang(lat, lng) {
    const [[south, west], [north, east]] = PENANG_BOUNDS;
    return lat >= south && lat <= north && lng >= west && lng <= east;
}

export const announcementSchema = z.object({
    title: z.string('A title is required.').trim()
        .min(1, 'A title is required.')
        .max(150, 'The title must be 150 characters or fewer.'),
    noticeType: optionalChoice(NOTICE_TYPES, 'Please choose a valid notice type.'),
    priority: z.string().trim().default('')
        .transform(value => value || 'MEDIUM')
        .refine(value => PRIORITIES.includes(value), 'Please choose a valid priority.'),
    status: z.enum(STATUSES, 'Invalid status.'),
    affectedArea: text(200, 'The affected area'),
    latitude: optionalNumber('Latitude'),
    longitude: optionalNumber('Longitude'),
    description: text(2000, 'The description'),
    highlight: text(800, 'The highlights'),
    advice: text(800, 'The advice'),
    publishedAt: optionalDate('The publication date'),
    startAt: optionalDate('The start of the construction period'),
    endAt: optionalDate('The end of the construction period'),
    removeImage: z.string().default('').transform(value => value === 'true')
})
    // Rules that compare SEVERAL fields. One message at a time, like the mock backend.
    .superRefine((data, ctx) => {
        const fail = (message, field) => ctx.addIssue({ code: 'custom', message, path: field ? [field] : [] });
        const hasPin = data.latitude !== null && data.longitude !== null;

        if ((data.latitude === null) !== (data.longitude === null)) {
            return fail('The map pin needs both a latitude and a longitude.', 'location');
        }
        if (hasPin && !inPenang(data.latitude, data.longitude)) {
            return fail('The map pin must be inside Penang.', 'location');
        }

        // Only drafts may be incomplete.
        if (data.status !== 'DRAFT') {
            const required = ['noticeType', 'affectedArea', 'description', 'highlight', 'advice', 'publishedAt'];
            const missing = required.find(field => !data[field]);
            if (missing) return fail('Please complete all required fields before publishing.', missing);
            if (!hasPin) return fail('Please drop a pin on the map.', 'location');
        }

        if ((data.startAt === null) !== (data.endAt === null)) {
            return fail('Construction period needs both a start and an end.');
        }
        if (data.startAt && data.startAt >= data.endAt) {
            return fail('The end of the construction period must be after the start.');
        }
    });
