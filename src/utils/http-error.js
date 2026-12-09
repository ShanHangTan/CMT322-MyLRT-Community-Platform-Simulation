/**
 * An error that is SAFE to show to the user, with the HTTP status code to send.
 *
 *   throw new HttpError(404, 'Announcement not found.');
 *   throw new HttpError(409, 'An account with this email already exists.', { field: 'email' });
 *
 * The error handler (middleware/error-handler.js) turns it into the JSON the front end
 * expects: { error: message, details }. Any OTHER error is hidden behind a general
 * message, so database details are never shown to visitors.
 */
export class HttpError extends Error {
    constructor(status, message, details = null) {
        super(message);
        this.name = 'HttpError';
        this.status = status;
        this.details = details;
    }
}
