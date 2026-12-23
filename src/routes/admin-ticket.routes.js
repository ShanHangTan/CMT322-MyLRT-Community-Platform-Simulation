import { Router } from 'express';
import { requireRole } from '../middleware/auth.js';
import * as adminTickets from '../controllers/admin-ticket.controller.js';

const router = Router();
const adminOnly = requireRole('admin');

router.get('/analytics', adminOnly, adminTickets.analytics);
router.get('/export-csv', adminOnly, adminTickets.exportCsv);
router.get('/tickets', adminOnly, adminTickets.list);
router.get('/tickets/:id', adminOnly, adminTickets.details);
router.patch('/tickets/:id', adminOnly, adminTickets.update);

export default router;
