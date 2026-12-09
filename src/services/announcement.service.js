/**
 * SERVICE layer for announcements: the steps for each action, in order.
 */
import * as announcements from '../repositories/announcement.repository.js';
import { uploadImage, deleteImage } from './storage.service.js';
import { toAnnouncement, toAdminAnnouncement } from '../utils/mappers.js';
import { HttpError } from '../utils/http-error.js';
import { isUuid } from '../utils/validation.js';

const notFound = () => new HttpError(404, 'This announcement could not be found.');

/* ---------- public ---------- */

export async function listPublished() {
    const rows = await announcements.listPublic();
    return rows.map(toAnnouncement);
}

/** Drafts, archived and scheduled announcements answer 404, exactly as if they didn't exist. */
export async function getPublished(id) {
    if (!isUuid(id)) throw notFound();
    const row = await announcements.findPublicById(id);
    if (!row) throw notFound();
    return toAnnouncement(row);
}

/* ---------- admin ---------- */

export async function listAll() {
    const rows = await announcements.listAll();
    return rows.map(toAdminAnnouncement);
}

/**
 * @param {object} input   validated form data (validators/announcement.validator.js)
 * @param {object} [file]  the uploaded photo from multer, if any
 * @param {object} user    the logged-in admin (from the session)
 */
export async function create(input, file, user) {
    const imageUrl = file ? await uploadImage(file) : null;
    try {
        const row = await announcements.create({ ...input, imageUrl }, user.id);
        return toAdminAnnouncement(row);
    } catch (error) {
        await deleteImage(imageUrl); // saving failed: don't leave an orphan photo behind
        throw error;
    }
}

export async function update(id, input, file, user) {
    if (!isUuid(id)) throw notFound();
    const existing = await announcements.findById(id);
    if (!existing) throw notFound();

    // Photo: keep the old one, unless it was removed or replaced.
    let imageUrl = existing.image_url;
    if (input.removeImage) imageUrl = null;
    if (file) imageUrl = await uploadImage(file);

    let row;
    try {
        row = await announcements.update(id, { ...input, imageUrl }, user.id);
    } catch (error) {
        if (file) await deleteImage(imageUrl);
        throw error;
    }
    if (!row) throw notFound(); // deleted by someone else in the meantime

    // Only after the save worked: delete the photo that is no longer used.
    if (existing.image_url && existing.image_url !== imageUrl) await deleteImage(existing.image_url);

    return toAdminAnnouncement(row);
}
