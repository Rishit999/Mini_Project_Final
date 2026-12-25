import { Router } from 'express';
import { login, adminLogin, register, getMe } from './auth.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { createRateLimiter, getClientIp } from '../../middleware/rateLimit.middleware';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

const adminLoginLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  maxAttempts: 5,
  countOnlyFailures: true,
  message: 'Too many failed admin sign-in attempts. Please try again in 15 minutes.',
  keyGenerator: (req) => {
    const email = String(req.body?.email || '').trim().toLowerCase() || 'unknown';
    return `admin-login:${getClientIp(req)}:${email}`;
  },
});

const memberLoginLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  maxAttempts: 5,
  countOnlyFailures: true,
  message: 'Too many failed login attempts. Please try again in 15 minutes.',
  keyGenerator: (req) => {
    const email = String(req.body?.email || '').trim().toLowerCase() || 'unknown';
    return `member-login:${getClientIp(req)}:${email}`;
  },
});

const registerLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  maxAttempts: 10,
  countOnlyFailures: false,
  message: 'Too many registration attempts from this IP. Please try again in 15 minutes.',
  keyGenerator: (req) => `register:${getClientIp(req)}`,
});

const router: Router = Router();

router.post('/login', memberLoginLimiter, login);
router.post('/admin/login', adminLoginLimiter, adminLogin);
router.post('/register', registerLimiter, register);
router.get('/me', authenticate, getMe);

export default router;
