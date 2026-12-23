/**
 * All API routes, mounted at /api in app.js.
 *
 * Every API request passes through these steps, in this order:
 *   rate limit -> no-cache header -> session (who are you?) -> read JSON body
 *   -> CSRF check (POST/PUT/DELETE only) -> the route itself
 */
import express, { Router } from 'express';
import adminTicketRoutes from './admin-ticket.routes.js';
import ticketRoutes from './ticket.routes.js';
import authRoutes from './auth.routes.js';
import feedbackRoutes from './feedback.routes.js';
import { publicAnnouncementRoutes, adminAnnouncementRoutes } from './announcement.routes.js';
import { apiLimiter } from '../middleware/rate-limit.js';
import { sessionMiddleware } from '../middleware/session.js';
import { csrfProtection } from '../middleware/csrf.js';
import { notFound } from '../middleware/error-handler.js';

const api = Router();

api.use(apiLimiter);
api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store'); // API answers can be private: never store them in a cache
    next();
});
api.use(sessionMiddleware);
api.use(express.json({ limit: '20kb' }));  // login/register bodies are tiny; refuse huge ones
api.use(csrfProtection);                    // GET/HEAD/OPTIONS are skipped automatically

api.use('/tickets', ticketRoutes);
api.use('/auth', authRoutes);
api.use('/announcements', publicAnnouncementRoutes);
api.use('/admin/announcements', adminAnnouncementRoutes);
api.use('/admin', adminTicketRoutes);
api.use('/feedback', feedbackRoutes);

api.use(notFound); // any other /api/... address

export default api;
