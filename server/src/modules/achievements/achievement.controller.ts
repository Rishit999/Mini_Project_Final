import { Response } from 'express';
import prisma from '../../config/database';
import { AuthRequest, hasAdminPermission } from '../../middleware/auth.middleware';

export async function getAchievements(_req: AuthRequest, res: Response) {
  try {
    const achievements = await prisma.achievement.findMany({ where: { isActive: true } });
    res.json({ success: true, data: achievements });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch achievements' });
  }
}

export async function getMemberAchievements(req: AuthRequest, res: Response) {
  try {
    const memberId = Number(req.params.memberId);
    if (!Number.isInteger(memberId) || memberId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid memberId' }); return;
    }
    if (!hasAdminPermission(req) && req.memberId !== memberId) {
      res.status(403).json({ success: false, error: 'Access denied' }); return;
    }
    const memberAchievements = await prisma.memberAchievement.findMany({
      where: { memberId },
      include: { achievement: true },
      orderBy: { earnedAt: 'desc' },
    });
    res.json({ success: true, data: memberAchievements });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch member achievements' });
  }
}
