import { Router } from 'express';
import { getSlots, getSlotById, createSlot, getSlotsByDate } from './slot.controller';
import { authenticate, requireAdmin } from '../../middleware/auth.middleware';

const router: Router = Router();
router.use(authenticate);
router.get('/', getSlots);
router.get('/by-date', getSlotsByDate);
router.get('/:id', getSlotById);
router.post('/', requireAdmin, createSlot);
export default router;
