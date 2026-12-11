import { Router } from 'express';
import { getSections, getSectionById, getOccupancy, getEquipment } from './gym.controller';
import { authenticate } from '../../middleware/auth.middleware';

const router: Router = Router();
router.use(authenticate);
router.get('/sections', getSections);
router.get('/sections/:id', getSectionById);
router.get('/occupancy', getOccupancy);
router.get('/equipment', getEquipment);
export default router;
