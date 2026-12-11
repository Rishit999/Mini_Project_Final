import { Router } from 'express';
import { getMemberships, createMembership, updateMembership } from './membership.controller';
import { authenticate, requireAdmin } from '../../middleware/auth.middleware';

const router: Router = Router();
router.use(authenticate);
router.get('/', getMemberships);
router.post('/', createMembership);
router.put('/:id', requireAdmin, updateMembership);
export default router;
