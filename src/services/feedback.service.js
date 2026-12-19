/**
 * SERVICE layer for community feedback submission.
 * Coordinates optional photo storage, database persistence, and orphan cleanup.
 */
import * as feedbackRepo from '../repositories/feedback.repository.js';
import { uploadImage, deleteImage } from './storage.service.js';
import { TICKET_CATEGORIES } from '../config/constants.js';
import { env } from '../config/env.js';
import { toTicket } from '../utils/mappers.js';

const STORAGE_OPTIONS = { folder: 'tickets', bucket: env.ticketStorageBucket };

/** Return the list of allowed issue categories for the feedback form dropdown. */
export function listCategories() {
    return Object.entries(TICKET_CATEGORIES).map(([code, label]) => ({ code, label }));
}

/**
 * Persist a new community feedback ticket (and optional photo).
 * @param {{ category: string, location: string, description: string }} input
 * @param {{ buffer: Buffer } | undefined} file  uploaded photo from multer, if provided
 * @param {{ id: string }} user                  logged-in community member from session
 */
export async function submitFeedback(input, file, user) {
    const imageUrl = file ? await uploadImage(file, STORAGE_OPTIONS) : null;
    try {
        const row = await feedbackRepo.create({ ...input, imageUrl }, user.id);
        return toTicket(row);
    } catch (error) {
        await deleteImage(imageUrl, STORAGE_OPTIONS); // don't leave an orphan photo if DB insert fails
        throw error;
    }
}
