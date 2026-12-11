import { Router } from 'express';
import { login, register, getMe } from './auth.controller';
import { authenticate } from '../../middleware/auth.middleware';

const router: Router = Router();

router.post('/login', login);
router.post('/register', register);
router.get('/me', authenticate, getMe);

export default router;
