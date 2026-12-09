/**
 * /api/auth/...
 */
import { Router } from 'express';
import * as auth from '../controllers/auth.controller.js';
import {
    loginLimiter, registerLimiter,
    forgotQuestionLimiter, resetPerIpLimiter, resetPerAccountLimiter
} from '../middleware/rate-limit.js';

const router = Router();

router.get('/csrf-token', auth.csrfToken);
router.get('/me', auth.me);
router.post('/login', loginLimiter, auth.login);
router.post('/register', registerLimiter, auth.register);
router.post('/logout', auth.logout);

// NEW: forgot password (security question), for people who are NOT logged in
router.post('/forgot-password/question', forgotQuestionLimiter, auth.forgotPasswordQuestion);
router.post('/forgot-password/reset', resetPerIpLimiter, resetPerAccountLimiter, auth.resetPassword);

export default router;
