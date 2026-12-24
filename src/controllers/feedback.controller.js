/**
 * CONTROLLER layer for community feedback submission.
 * Express 5 forwards rejected promises to middleware/error-handler.js automatically.
 */
import * as feedbackService from '../services/feedback.service.js';
import { feedbackSchema } from '../validators/feedback.validator.js';
import { parseOrThrow } from '../utils/validation.js';
import { HttpError } from '../utils/http-error.js';

/** GET /api/feedback/categories -> { categories: [{ code, label }, ...] } */
export function listCategories(req, res) {
    res.json({ categories: feedbackService.listCategories() });
}

/** POST /api/feedback (multipart/form-data) -> 201 { ticket } */
export async function submit(req, res) {
    const expectedUserId = typeof req.body?.expectedUserId === 'string' ? req.body.expectedUserId.trim() : '';
    if (expectedUserId && expectedUserId !== req.session.user.id) {
        throw new HttpError(409, 'Your signed-in account changed in another tab. Please refresh the page and try again.');
    }
    const input = parseOrThrow(feedbackSchema, req.body);
    const ticket = await feedbackService.submitFeedback(input, req.file, req.session.user);
    res.status(201).json({ ticket });
}
