/**
 * CONTROLLER layer for announcements (public + admin).
 */
import * as announcementService from '../services/announcement.service.js';
import { announcementSchema } from '../validators/announcement.validator.js';
import { parseOrThrow } from '../utils/validation.js';

/* ---------- public ---------- */

/** GET /api/announcements -> { announcements } */
export async function listPublished(req, res) {
    res.json({ announcements: await announcementService.listPublished() });
}

/** GET /api/announcements/:id -> { announcement } or 404 */
export async function getPublished(req, res) {
    res.json({ announcement: await announcementService.getPublished(req.params.id) });
}

/* ---------- admin (the router already checked the admin role) ---------- */

/** GET /api/admin/announcements -> { announcements } */
export async function listAll(req, res) {
    res.json({ announcements: await announcementService.listAll() });
}

/** POST /api/admin/announcements (multipart) -> 201 { announcement } */
export async function create(req, res) {
    const input = parseOrThrow(announcementSchema, req.body);
    const announcement = await announcementService.create(input, req.file, req.session.user);
    res.status(201).json({ announcement });
}

/** PUT /api/admin/announcements/:id (multipart) -> { announcement } */
export async function update(req, res) {
    const input = parseOrThrow(announcementSchema, req.body);
    const announcement = await announcementService.update(req.params.id, input, req.file, req.session.user);
    res.json({ announcement });
}
