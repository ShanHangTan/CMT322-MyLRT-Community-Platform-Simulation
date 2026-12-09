/**
 * Error thrown by both the real API client and the mock backend,
 * so pages can handle failures the same way (e.g. error.status === 404).
 */
export class ApiError extends Error {
    /**
     * @param {number} status   HTTP-style status code (0 = network failure)
     * @param {string} message  Safe, human-readable message that can be shown to the user
     * @param {object|null} details Optional extra data, e.g. { field: 'email' }
     */
    constructor(status, message, details = null) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.details = details;
    }
}
