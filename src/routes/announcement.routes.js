/**
 * /api/announcements/...        public: anyone, logged in or not
 * /api/admin/announcements/...  admins only
 */
import { Router } from 'express';
import * as announcements from '../controllers/announcement.controller.js';
import { requireRole } from '../middleware/auth.js';
import { announcementUpload } from '../middleware/upload.js';

export const publicAnnouncementRoutes = Router();
publicAnnouncementRoutes.get('/', announcements.listPublished);
publicAnnouncementRoutes.get('/:id', announcements.getPublished);

export const adminAnnouncementRoutes = Router();
// Checked FIRST, for every admin route: a non-admin is stopped before any upload is even read.
adminAnnouncementRoutes.use(requireRole('admin'));
adminAnnouncementRoutes.get('/', announcements.listAll);
adminAnnouncementRoutes.post('/', announcementUpload, announcements.create);
adminAnnouncementRoutes.put('/:id', announcementUpload, announcements.update);
