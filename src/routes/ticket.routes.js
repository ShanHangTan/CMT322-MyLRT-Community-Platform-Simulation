import { Router } from 'express';
import { requireRole } from '../middleware/auth.js';
import { myTickets, ticketDetails } from '../controllers/tracking.controller.js';

const router = Router();
router.get('/my', requireRole('member'), myTickets);
router.get('/:referenceNumber', requireRole('member'), ticketDetails);
export default router;
