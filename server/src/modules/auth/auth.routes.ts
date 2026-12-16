import { Router } from 'express';
import {
  changePassword,
  forgotPassword,
  getMe,
  login,
  logout,
  logoutAll,
  register,
  resetPassword,
  validateResetToken,
} from './auth.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { createRateLimiter, getClientIp } from '../../middleware/rateLimit.middleware';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

const loginLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  maxAttempts: 5,
  countOnlyFailures: true,
  message: 'Too many failed login attempts. Please try again in 15 minutes.',
  keyGenerator: (req) => {
    const email = String(req.body?.email || '').trim().toLowerCase() || 'unknown';
    return `login:${getClientIp(req)}:${email}`;
  },
});

const registerLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  maxAttempts: 10,
  countOnlyFailures: false,
  message: 'Too many registration attempts from this IP. Please try again in 15 minutes.',
  keyGenerator: (req) => `register:${getClientIp(req)}`,
});

const forgotIpLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  maxAttempts: 10,
  countOnlyFailures: false,
  message: 'Too many password recovery requests. Please wait before trying again.',
  keyGenerator: (req) => `forgot-ip:${getClientIp(req)}`,
});

const forgotEmailLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES_MS,
  maxAttempts: 3,
  countOnlyFailures: false,
  message: 'Too many recovery requests for this address. Please wait before trying again.',
  keyGenerator: (req) => {
    const email = String(req.body?.email || '').trim().toLowerCase() || 'unknown';
    return `forgot-email:${email}`;
  },
});

const router: Router = Router();

router.post('/login', loginLimiter, login);
router.post('/register', registerLimiter, register);
router.post('/logout', logout);
router.post('/logout-all', authenticate, logoutAll);
router.get('/me', authenticate, getMe);
router.post('/forgot-password', forgotIpLimiter, forgotEmailLimiter, forgotPassword);
router.get('/reset-password/validate', validateResetToken);
router.post('/reset-password', resetPassword);
router.post('/change-password', authenticate, changePassword);

export default router;
