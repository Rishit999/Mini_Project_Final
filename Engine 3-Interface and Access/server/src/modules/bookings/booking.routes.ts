import { Router } from 'express';
import {
  createBooking,
  checkout,
  validateCoupon,
  getCoupons,
  getTrainers,
  getBenefitsStatus,
  getBookings,
  cancelBooking,
  checkEligibility,
  checkin,
} from './booking.controller';
import { authenticate } from '../../middleware/auth.middleware';

const router: Router = Router();
router.use(authenticate);

router.post('/checkout', checkout);
router.post('/validate-coupon', validateCoupon);
router.get('/benefits-status', getBenefitsStatus);
router.get('/coupons', getCoupons);
router.get('/trainers', getTrainers);

router.post('/', createBooking);
router.get('/', getBookings);
router.post('/check-eligibility', checkEligibility);
router.put('/:id/cancel', cancelBooking);
router.post('/checkin', checkin);

export default router;
