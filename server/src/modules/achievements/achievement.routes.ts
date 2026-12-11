import { Router } from 'express';
import { getAchievements, getMemberAchievements } from './achievement.controller';
import { authenticate } from '../../middleware/auth.middleware';

const router: Router = Router();
router.use(authenticate);
router.get('/', getAchievements);
router.get('/member/:memberId', getMemberAchievements);
export default router;
