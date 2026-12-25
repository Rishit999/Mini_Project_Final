import { Router } from 'express';
import { getMembers, getMember, updateMember, getMemberStats } from './member.controller';
import { authenticate, requireAdmin } from '../../middleware/auth.middleware';

const router: Router = Router();

router.use(authenticate);
router.get('/', requireAdmin, getMembers);
router.get('/:id', getMember);
router.put('/:id', updateMember);
router.get('/:id/stats', getMemberStats);

export default router;
