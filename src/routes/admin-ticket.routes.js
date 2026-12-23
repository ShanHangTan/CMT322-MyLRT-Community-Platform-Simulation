import { Router } from 'express';
import { requireRole } from '../middleware/auth.js';
import * as adminTickets from '../controllers/admin-ticket.controller.js';

const router = Router();
const adminOnly = requireRole('admin');

router.get('/analytics', adminOnly, adminTickets.analytics);
router.get('/tickets', adminOnly, adminTickets.list);
router.get('/tickets/:id', adminOnly, adminTickets.details);

export default router;
