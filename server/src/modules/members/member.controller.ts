import { Response } from 'express';
import prisma from '../../config/database';
import { AuthRequest, hasAdminPermission } from '../../middleware/auth.middleware';
import { getMemberBenefitsSummary } from '../../utils/membershipBenefits.service';
import { getLocalCalendarYmd, hasSlotEnded, parseToUtcMidnight } from '../../utils/slotDate';

export async function getMembers(_req: AuthRequest, res: Response) {
  try {
    const todayUtc = parseToUtcMidnight(getLocalCalendarYmd());
    const members = await prisma.member.findMany({
      include: {
        user: { select: { email: true, role: true, isActive: true } },
        memberships: {
          where: { status: 'ACTIVE', endDate: { gte: todayUtc } },
          orderBy: { endDate: 'desc' },
          take: 1,
        },
        payments: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { joinedAt: 'desc' },
    });
    const normalized = members.map((m) => ({
      ...m,
      lastPayment: m.payments?.[0]
        ? {
            amount: Number(m.payments[0].finalAmount ?? m.payments[0].amount),
            method: m.payments[0].method,
            status: m.payments[0].status,
            date: m.payments[0].createdAt,
            transactionId: m.payments[0].transactionId,
          }
        : null,
    }));
    res.json({ success: true, data: normalized });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch members' });
  }
}

export async function getMember(req: AuthRequest, res: Response) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ success: false, error: 'Invalid member ID' });
      return;
    }
    if (!hasAdminPermission(req) && req.memberId !== id) {
      res.status(403).json({ success: false, error: 'Access denied' });
      return;
    }
    const member = await prisma.member.findUnique({
      where: { id },
      include: {
        user: { select: { email: true, role: true, isActive: true } },
        memberships: { orderBy: { createdAt: 'desc' } },
        memberAchievements: { include: { achievement: true }, orderBy: { earnedAt: 'desc' } },
      },
    });
    if (!member) {
      res.status(404).json({ success: false, error: 'Member not found' });
      return;
    }
    res.json({ success: true, data: member });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch member' });
  }
}

export async function updateMember(req: AuthRequest, res: Response) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ success: false, error: 'Invalid member ID' });
      return;
    }
    if (!hasAdminPermission(req) && req.memberId !== id) {
      res.status(403).json({ success: false, error: 'Access denied' });
      return;
    }
    const { firstName, lastName, phone, emergencyContact, address } = req.body;
    const member = await prisma.member.update({
      where: { id },
      data: { firstName, lastName, phone, emergencyContact, address },
    });
    res.json({ success: true, data: member, message: 'Profile updated successfully' });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to update member' });
  }
}

export async function getMemberStats(req: AuthRequest, res: Response) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ success: false, error: 'Invalid member ID' });
      return;
    }
    if (!hasAdminPermission(req) && req.memberId !== id) {
      res.status(403).json({ success: false, error: 'Access denied' });
      return;
    }

    const now = new Date();
    const todayYmd = getLocalCalendarYmd(now);
    const todayUtc = parseToUtcMidnight(todayYmd);

    const [
      totalBookings,
      confirmedBookingsList,
      completedWorkouts,
      achievements,
      activeMembership,
      benefitsSummary,
      member,
    ] = await Promise.all([
      prisma.slotBooking.count({ where: { memberId: id } }),
      prisma.slotBooking.findMany({
        where: { memberId: id, status: 'CONFIRMED', slot: { date: { gte: todayUtc } } },
        include: { slot: { select: { date: true, endTime: true } } },
      }),
      prisma.slotBooking.count({ where: { memberId: id, status: 'COMPLETED' } }),
      prisma.memberAchievement.count({ where: { memberId: id } }),
      prisma.membership.findFirst({
        where: { memberId: id, status: 'ACTIVE', startDate: { lte: todayUtc }, endDate: { gte: todayUtc } },
        orderBy: { endDate: 'desc' },
      }),
      getMemberBenefitsSummary(id).catch(() => null),
      prisma.member.findUnique({ where: { id }, select: { workoutStreak: true, totalXp: true } }),
    ]);

    const upcomingBookings = confirmedBookingsList.filter(
      (b) => !hasSlotEnded(b.slot.date, b.slot.endTime, now)
    ).length;

    res.json({
      success: true,
      data: {
        totalBookings,
        upcomingBookings,
        completedWorkouts,
        achievements,
        workoutStreak: member?.workoutStreak ?? 0,
        totalXp: member?.totalXp ?? 0,
        activeMembership,
        benefitsSummary,
      },
    });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch stats' });
  }
}
