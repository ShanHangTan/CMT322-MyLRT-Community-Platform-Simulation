/**
 * The last stop for every error.
 *  - Errors we expect (HttpError, bad upload, bad CSRF token...) -> their own status and message.
 *  - Anything else -> 500 with a general message. The real details are only written to the
 *    server log, never sent to the browser (they could reveal table names or code).
 *
 * API requests get JSON { error, details } (what api.js reads); pages get plain text.
 */
import multer from 'multer';
import { HttpError } from '../utils/http-error.js';

export function notFound(req, res, next) {
    next(new HttpError(404, req.originalUrl.startsWith('/api/') ? 'This API route does not exist.' : 'Page not found.'));
}

/** Turn any error into { status, message, details } that is safe to show. */
function describe(error) {
    if (error instanceof HttpError) {
        return { status: error.status, message: error.message, details: error.details };
    }
    if (error instanceof multer.MulterError) {
        const message = error.code === 'LIMIT_FILE_SIZE'
            ? 'Please choose a photo smaller than 1 MB.'
            : 'The form could not be read. Please try again.';
        return { status: 400, message, details: { field: 'image' } };
    }
    if (error.code === 'EBADCSRFTOKEN') {
        return { status: 403, message: 'Your session has expired. Please refresh the page and try again.' };
    }
    if (error.type === 'entity.parse.failed') return { status: 400, message: 'The request body is not valid JSON.' };
    if (error.type === 'entity.too.large') return { status: 413, message: 'The request is too large.' };
    // Postgres refused the data because of a CHECK / NOT NULL rule (our second line of defence).
    if (error.code === '23514' || error.code === '23502') {
        return { status: 400, message: 'Some of the data is not allowed. Please check the form and try again.' };
    }
    return { status: 500, message: 'Something went wrong on our side. Please try again later.' };
}

// Express knows this is an error handler because it has FOUR parameters.
export function errorHandler(error, req, res, next) {
    if (res.headersSent) return next(error);

    const { status, message, details = null } = describe(error);
    // Unexpected errors: full details in the terminal (HttpErrors with 5xx already logged their own reason).
    if (status >= 500 && !(error instanceof HttpError)) console.error(`[${req.method} ${req.originalUrl}]`, error);

    if (req.originalUrl.startsWith('/api/')) {
        res.status(status).json(details ? { error: message, details } : { error: message });
    } else {
        res.status(status).type('text').send(message);
    }
}
