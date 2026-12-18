/**
 * /api/feedback/...  community members only
 *
 * Protected upstream by apiLimiter, sessionMiddleware, and csrfProtection in routes/index.js.
 * requireRole('member') runs first so visitors (401) and admins (403) are rejected
 * before multer reads any uploaded file.
 */
import { Router } from 'express';
import * as feedback from '../controllers/feedback.controller.js';
import { requireRole } from '../middleware/auth.js';
import { feedbackLimiter } from '../middleware/rate-limit.js';
import { feedbackUpload } from '../middleware/upload.js';

const router = Router();

router.use(requireRole('member'));
router.get('/categories', feedback.listCategories);
router.post('/', feedbackLimiter, feedbackUpload, feedback.submit);

export default router;
