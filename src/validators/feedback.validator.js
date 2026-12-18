/**
 * Validation rules for community feedback submissions (feedback.html).
 *
 * The form is sent as multipart/form-data (to support an optional photo),
 * so every text field arrives as a string. z.object(...) drops unknown fields
 * automatically (e.g. an attacker cannot inject status="resolved" or userId).
 */
import { z } from 'zod';
import { TICKET_CATEGORY_CODES } from '../config/constants.js';

export const feedbackSchema = z.object({
    category: z.enum(TICKET_CATEGORY_CODES, 'Please select a valid issue category.'),
    location: z.string('Please enter the affected location.')
        .trim()
        .min(2, 'Location must be at least 2 characters.')
        .max(200, 'Location must be 200 characters or fewer.'),
    description: z.string('Please describe the issue you observed.')
        .trim()
        .min(10, 'Please provide at least 10 characters describing the issue.')
        .max(2000, 'Description must be 2000 characters or fewer.')
});
