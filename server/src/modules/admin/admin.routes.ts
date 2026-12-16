import { Router } from 'express';
import {
  getDashboardStats,
  getRules,
  updateRule,
  getTrainers,
  createTrainer,
  updateTrainer,
  getPayments,
  getPaymentSummary,
  getCoupons,
  createCoupon,
  updateCoupon,
  updateMemberStatus,
  reconcileOccupancy,
} from './admin.controller';
import { authenticate, requireAdmin } from '../../middleware/auth.middleware';

const router: Router = Router();
router.use(authenticate, requireAdmin);

router.get('/dashboard', getDashboardStats);
router.get('/rules', getRules);
router.put('/rules/:id', updateRule);

router.get('/payments', getPayments);
router.get('/payments/summary', getPaymentSummary);

router.get('/coupons', getCoupons);
router.post('/coupons', createCoupon);
router.put('/coupons/:id', updateCoupon);

router.get('/trainers', getTrainers);
router.post('/trainers', createTrainer);
router.put('/trainers/:id', updateTrainer);

router.put('/members/:id/status', updateMemberStatus);
router.post('/occupancy/reconcile', reconcileOccupancy);

export default router;
