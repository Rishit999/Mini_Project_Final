import { Response } from 'express';
import prisma from '../../config/database';
import { AuthRequest } from '../../middleware/auth.middleware';
import { getMemberBenefitsSummary } from '../../utils/membershipBenefits.service';

export async function getMembers(_req: AuthRequest, res: Response) {
  try {
    const members = await prisma.member.findMany({
      include: {
        user: { select: { email: true, role: true, isActive: true } },
        memberships: { where: { status: 'ACTIVE' }, take: 1 },
      },
      orderBy: { joinedAt: 'desc' },
    });
    res.json({ success: true, data: members });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to fetch members' });
  }
}

export async function getMember(req: AuthRequest, res: Response) {
  try {
    const id = parseInt(String(req.params.id));
    // Members can only view their own profile; admins can view any
    if (req.userRole !== 'ADMIN' && req.memberId !== id) {
      res.status(403).json({ success: false, error: 'Access denied' });
      return;
    }
    const member = await prisma.member.findUnique({
      where: { id },
      include: {
        user: { select: { email: true, role: true } },
        memberships: { orderBy: { createdAt: 'desc' } },
        memberAchievements: { include: { achievement: true }, orderBy: { earnedAt: 'desc' } },
      },
    });
    if (!member) { res.status(404).json({ success: false, error: 'Member not found' }); return; }
    res.json({ success: true, data: member });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to fetch member' });
  }
}

export async function updateMember(req: AuthRequest, res: Response) {
  try {
    const id = parseInt(String(req.params.id));
    if (req.userRole !== 'ADMIN' && req.memberId !== id) {
      res.status(403).json({ success: false, error: 'Access denied' }); return;
    }
    const { firstName, lastName, phone, emergencyContact, address } = req.body;
    const member = await prisma.member.update({
      where: { id },
      data: { firstName, lastName, phone, emergencyContact, address },
    });
    res.json({ success: true, data: member, message: 'Profile updated successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to update member' });
  }
}

export async function getMemberStats(req: AuthRequest, res: Response) {
  try {
    const id = parseInt(String(req.params.id));
    if (req.userRole !== 'ADMIN' && req.memberId !== id) {
      res.status(403).json({ success: false, error: 'Access denied' }); return;
    }
    const [totalBookings, confirmedBookings, completedWorkouts, achievements, activeMembership, benefitsSummary] = await Promise.all([
      prisma.slotBooking.count({ where: { memberId: id } }),
      prisma.slotBooking.count({ where: { memberId: id, status: 'CONFIRMED' } }),
      prisma.slotBooking.count({ where: { memberId: id, status: 'COMPLETED' } }),
      prisma.memberAchievement.count({ where: { memberId: id } }),
      prisma.membership.findFirst({ where: { memberId: id, status: 'ACTIVE' }, orderBy: { endDate: 'desc' } }),
      getMemberBenefitsSummary(id).catch(() => null),
    ]);
    const member = await prisma.member.findUnique({ where: { id }, select: { workoutStreak: true, totalXp: true } });
    res.json({
      success: true,
      data: {
        totalBookings,
        upcomingBookings: confirmedBookings,
        completedWorkouts,
        achievements,
        workoutStreak: member?.workoutStreak ?? 0,
        totalXp: member?.totalXp ?? 0,
        activeMembership,
        benefitsSummary,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to fetch stats' });
  }
}
