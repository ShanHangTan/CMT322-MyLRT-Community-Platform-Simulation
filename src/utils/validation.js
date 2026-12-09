/**
 * Small helpers used by the validators.
 */
import { HttpError } from './http-error.js';

/**
 * Check `input` against a zod schema.
 * Returns the cleaned data (trimmed, converted) or throws a 400 HttpError with the
 * first problem's message and the field name, e.g. { field: 'email' }, so the page
 * can highlight the right box.
 */
export function parseOrThrow(schema, input) {
    const result = schema.safeParse(input ?? {});
    if (result.success) return result.data;

    const issue = result.error.issues[0];
    const field = issue.path.length ? String(issue.path[0]) : undefined;
    throw new HttpError(400, issue.message, field ? { field } : null);
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True if `value` looks like a database id. Anything else can't exist, so we answer 404 straight away. */
export const isUuid = value => typeof value === 'string' && UUID_PATTERN.test(value);
