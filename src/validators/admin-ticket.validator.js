import { z } from 'zod';
import { TICKET_CATEGORY_CODES } from '../config/constants.js';
import { isUuid } from '../utils/validation.js';

export const ticketIdSchema = z.object({
    id: z.string().refine(isUuid, 'Invalid ticket ID.')
});

const status = z.enum(['submitted', 'under_review', 'resolved'], 'Invalid ticket status.').optional();
const category = z.enum(TICKET_CATEGORY_CODES, 'Invalid ticket category.').optional();

export const ticketFiltersSchema = z.strictObject({
    search: z.string('Search must be a single text value.')
        .trim()
        .max(200, 'Search must be 200 characters or fewer.')
        .refine(value => !value.includes('\0'), 'Search cannot contain a null character.')
        .optional(),
    status,
    category
});

export const ticketUpdateSchema = z.strictObject({
    version: z.string('Ticket version is required.').regex(/^(0|[1-9]\d{0,18})$/, 'Invalid ticket version.'),
    status,
    category,
    reply: z.string('Reply must be text.')
        .trim()
        .max(1000, 'Reply must be 1000 characters or fewer.')
        .refine(value => !value.includes('\0'), 'Reply cannot contain a null character.')
        .default('')
});
