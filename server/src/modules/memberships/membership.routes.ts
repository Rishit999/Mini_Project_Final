import { Router } from 'express';
import {
  getMemberships,
  createMembership,
  updateMembership,
  validateMembershipCoupon,
} from './membership.controller';
import { authenticate, requireAdmin } from '../../middleware/auth.middleware';

const router: Router = Router();
router.use(authenticate);
router.get('/', getMemberships);
router.post('/validate-coupon', validateMembershipCoupon);
router.post('/', createMembership);
router.put('/:id', requireAdmin, updateMembership);
export default router;
