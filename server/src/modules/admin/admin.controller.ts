import { Response } from 'express';
import crypto from 'crypto';
import prisma from '../../config/database';
import { AuthRequest } from '../../middleware/auth.middleware';
import { hashPassword } from '../../utils/passwordHash';
import { revokeAllUserSessions } from '../../utils/session.service';
import { runWriteTransaction } from '../../utils/sqliteTransaction';
import {
  addUtcDaysFromYmd,
  getGymDayRangeUtc,
  getLocalCalendarYmd,
  hasSlotEnded,
  isValidTimeHm,
  parseTimeHmToMinutes,
  parseToUtcMidnight,
} from '../../utils/slotDate';

export async function getDashboardStats(_req: AuthRequest, res: Response) {
  try {
    const now = new Date();
    const todayYmd = getLocalCalendarYmd(now);
    const todayUtc = parseToUtcMidnight(todayYmd);
    const { start: todayStart, endExclusive: todayEnd } = getGymDayRangeUtc(todayYmd);
    const sevenDaysAgoYmd = addUtcDaysFromYmd(todayYmd, -6).toISOString().slice(0, 10);
    const { start: weekWindowStart } = getGymDayRangeUtc(sevenDaysAgoYmd);

    const [
      totalMembers,
      activeMembers,
      todayBookingsCreated,
      todaySessionsScheduled,
      completedVisitsToday,
      cancelledBookings,
      totalBookings,
      revenue,
      refunds,
      sections,
      recentBookings,
    ] = await Promise.all([
      prisma.member.count(),
      prisma.membership.count({
        where: {
          status: 'ACTIVE',
          startDate: { lte: todayUtc },
          endDate: { gte: todayUtc },
        },
      }),
      prisma.slotBooking.count({
        where: { bookedAt: { gte: todayStart, lt: todayEnd } },
      }),
      prisma.slotBooking.count({
        where: {
          status: { in: ['CONFIRMED', 'PENDING', 'COMPLETED'] },
          slot: { date: todayUtc },
        },
      }),
      prisma.slotBooking.count({
        where: {
          status: 'COMPLETED',
          checkedInAt: { gte: todayStart, lt: todayEnd },
        },
      }),
      prisma.slotBooking.count({ where: { status: 'CANCELLED' } }),
      prisma.slotBooking.count(),
      prisma.payment.aggregate({
        _sum: { finalAmount: true },
        where: {
          status: { in: ['PAID', 'COMPLETED'] },
          isTest: false,
          method: { not: 'MEMBERSHIP' },
          finalAmount: { gt: 0 },
        },
      }),
      prisma.payment.aggregate({
        _sum: { finalAmount: true },
        where: {
          status: 'REFUNDED',
          isTest: false,
          method: { not: 'MEMBERSHIP' },
          finalAmount: { gt: 0 },
        },
      }),
      prisma.gymSection.findMany({
        where: { isActive: true },
        select: { name: true, currentOccupancy: true, capacity: true, type: true, color: true },
        orderBy: { id: 'asc' },
      }),
      prisma.slotBooking.findMany({
        where: { bookedAt: { gte: weekWindowStart, lt: todayEnd } },
        select: { bookedAt: true },
      }),
    ]);

    const currentOccupancy = sections.reduce((sum, s) => sum + s.currentOccupancy, 0);

    // Group weekly booking trend by gym-local calendar date YYYY-MM-DD (F14)
    const dailyCounts = new Map<string, number>();
    for (const b of recentBookings) {
      const ymd = getLocalCalendarYmd(b.bookedAt);
      dailyCounts.set(ymd, (dailyCounts.get(ymd) ?? 0) + 1);
    }
    const weeklyBookings = Array.from(dailyCounts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, count]) => ({ date, count }));

    res.json({
      success: true,
      data: {
        totalMembers,
        activeMembers,
        todayBookings: todayBookingsCreated,
        todayBookingsCreated,
        todaySessionsScheduled,
        completedVisitsToday,
        currentOccupancy,
        cancelledBookings,
        totalBookings,
        totalRevenue: Number(revenue._sum.finalAmount ?? 0),
        refunds: Number(refunds._sum.finalAmount ?? 0),
        sections,
        weeklyBookings,
      },
    });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch dashboard stats' });
  }
}

export async function getRules(_req: AuthRequest, res: Response) {
  try {
    const rules = await prisma.gymRule.findMany({ orderBy: { ruleKey: 'asc' } });
    res.json({ success: true, data: rules });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch rules' });
  }
}

export async function updateRule(req: AuthRequest, res: Response) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ success: false, error: 'Invalid rule ID' });
      return;
    }

    const existing = await prisma.gymRule.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, error: 'Rule not found' });
      return;
    }

    const { ruleValue, isActive } = req.body;
    const data: { ruleValue?: string; isActive?: boolean } = {};

    if (ruleValue !== undefined) {
      const valStr = String(ruleValue).trim();
      if (!valStr) {
        res.status(400).json({ success: false, error: 'ruleValue cannot be empty' });
        return;
      }

      if (existing.ruleKey === 'GYM_OPEN_TIME' || existing.ruleKey === 'GYM_CLOSE_TIME') {
        if (!isValidTimeHm(valStr)) {
          res.status(400).json({ success: false, error: 'Time rule must be valid 24h HH:MM' });
          return;
        }
        const siblingKey = existing.ruleKey === 'GYM_OPEN_TIME' ? 'GYM_CLOSE_TIME' : 'GYM_OPEN_TIME';
        const sibling = await prisma.gymRule.findUnique({ where: { ruleKey: siblingKey } });
        if (sibling && isValidTimeHm(sibling.ruleValue)) {
          const openMin =
            existing.ruleKey === 'GYM_OPEN_TIME'
              ? parseTimeHmToMinutes(valStr)
              : parseTimeHmToMinutes(sibling.ruleValue);
          const closeMin =
            existing.ruleKey === 'GYM_CLOSE_TIME'
              ? parseTimeHmToMinutes(valStr)
              : parseTimeHmToMinutes(sibling.ruleValue);
          if (openMin >= closeMin) {
            res.status(400).json({
              success: false,
              error: 'GYM_OPEN_TIME must be strictly earlier than GYM_CLOSE_TIME',
            });
            return;
          }
        }
      } else if (existing.ruleKey === 'MAX_OUTSTANDING_DUES' || existing.ruleKey === 'CANCELLATION_WINDOW_HOURS') {
        const num = Number(valStr);
        if (!Number.isFinite(num) || num < 0) {
          res.status(400).json({ success: false, error: `${existing.ruleKey} must be a non-negative number` });
          return;
        }
      } else if (
        existing.ruleKey.endsWith('_PER_DAY') ||
        existing.ruleKey.endsWith('_PER_WEEK') ||
        existing.ruleKey === 'BOOKING_ADVANCE_DAYS'
      ) {
        const num = Number(valStr);
        if (!Number.isInteger(num) || num <= 0) {
          res.status(400).json({ success: false, error: `${existing.ruleKey} must be a positive integer` });
          return;
        }
      }

      data.ruleValue = valStr;
    }

    if (isActive !== undefined) {
      data.isActive = Boolean(isActive);
    }

    const rule = await prisma.gymRule.update({ where: { id }, data });
    res.json({ success: true, data: rule, message: 'Rule updated successfully' });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to update rule' });
  }
}

// F18: Return ALL trainers (active + inactive) so admins can reactivate disabled coaches
export async function getTrainers(_req: AuthRequest, res: Response) {
  try {
    const trainers = await prisma.trainer.findMany({
      include: { user: { select: { email: true } } },
      orderBy: { id: 'asc' },
    });
    const normalized = trainers.map((t) => ({
      ...t,
      pricePerSlot: Number(t.pricePerSlot),
      rating: Number(t.rating),
    }));
    res.json({ success: true, data: normalized });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch trainers' });
  }
}

export async function createTrainer(req: AuthRequest, res: Response) {
  try {
    const { name, specialty, pricePerSlot = 299, rating = 5.0, experience = 1, bio } = req.body;
    const cleanName = String(name || '').trim();
    const cleanSpecialty = String(specialty || '').trim();
    if (!cleanName || !cleanSpecialty) {
      res.status(400).json({ success: false, error: 'Name and specialty are required' });
      return;
    }
    const parsedPrice = Number(pricePerSlot);
    const parsedRating = Number(rating);
    const parsedExp = Number(experience);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      res.status(400).json({ success: false, error: 'pricePerSlot must be a non-negative number' });
      return;
    }
    if (!Number.isFinite(parsedRating) || parsedRating < 0 || parsedRating > 5) {
      res.status(400).json({ success: false, error: 'rating must be between 0 and 5' });
      return;
    }
    if (!Number.isInteger(parsedExp) || parsedExp < 0) {
      res.status(400).json({ success: false, error: 'experience must be a non-negative integer' });
      return;
    }

    const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'trainer';
    const baseEmail = `${slug}@gymverse.com`;
    const existingEmail = await prisma.user.findUnique({ where: { email: baseEmail } });
    const email = existingEmail
      ? `${slug}.${crypto.randomBytes(3).toString('hex')}@gymverse.com`
      : baseEmail;

    const randomPassword = crypto.randomBytes(16).toString('hex');
    const passwordHash = await hashPassword(randomPassword);

    const trainer = await runWriteTransaction(prisma, async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          role: 'TRAINER',
        },
      });
      return tx.trainer.create({
        data: {
          userId: user.id,
          name: cleanName,
          specialty: cleanSpecialty,
          pricePerSlot: parsedPrice,
          rating: parsedRating,
          experience: parsedExp,
          bio: bio ? String(bio).trim() : `${cleanSpecialty} coach with ${parsedExp} years experience.`,
          isActive: true,
        },
      });
    });

    res.status(201).json({ success: true, data: trainer, message: 'Trainer added successfully' });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to create trainer' });
  }
}

export async function updateTrainer(req: AuthRequest, res: Response) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ success: false, error: 'Invalid trainer ID' });
      return;
    }
    const { name, specialty, pricePerSlot, isActive } = req.body;
    if (pricePerSlot !== undefined && (!Number.isFinite(Number(pricePerSlot)) || Number(pricePerSlot) < 0)) {
      res.status(400).json({ success: false, error: 'pricePerSlot must be non-negative' });
      return;
    }

    const trainer = await prisma.trainer.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name: String(name).trim() } : {}),
        ...(specialty !== undefined ? { specialty: String(specialty).trim() } : {}),
        ...(pricePerSlot !== undefined ? { pricePerSlot: Number(pricePerSlot) } : {}),
        ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
      },
    });
    res.json({ success: true, data: trainer, message: 'Trainer updated' });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to update trainer' });
  }
}

export async function getPayments(_req: AuthRequest, res: Response) {
  try {
    const payments = await prisma.payment.findMany({
      include: {
        member: { select: { firstName: true, lastName: true, user: { select: { email: true } } } },
        membership: { select: { tier: true } },
        booking: { include: { slot: { include: { section: { select: { name: true } } } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
    const normalized = payments.map((p) => ({
      ...p,
      amount: Number(p.amount ?? 0),
      discount: Number(p.discount ?? 0),
      membershipDiscount: Number(p.membershipDiscount ?? 0),
      finalAmount: Number(p.finalAmount ?? 0),
    }));
    res.json({ success: true, data: normalized });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch payments' });
  }
}

export async function getPaymentSummary(_req: AuthRequest, res: Response) {
  try {
    const todayYmd = getLocalCalendarYmd();
    const { start: todayStart, endExclusive: todayEnd } = getGymDayRangeUtc(todayYmd);

    const [totalAgg, todayAgg, refundAgg, paidMemCount] = await Promise.all([
      prisma.payment.aggregate({
        _sum: { finalAmount: true },
        where: {
          status: { in: ['PAID', 'COMPLETED'] },
          isTest: false,
          method: { not: 'MEMBERSHIP' },
          finalAmount: { gt: 0 },
        },
      }),
      prisma.payment.aggregate({
        _sum: { finalAmount: true },
        where: {
          status: { in: ['PAID', 'COMPLETED'] },
          isTest: false,
          method: { not: 'MEMBERSHIP' },
          finalAmount: { gt: 0 },
          createdAt: { gte: todayStart, lt: todayEnd },
        },
      }),
      prisma.payment.aggregate({
        _sum: { finalAmount: true },
        where: {
          status: 'REFUNDED',
          isTest: false,
          method: { not: 'MEMBERSHIP' },
          finalAmount: { gt: 0 },
        },
      }),
      prisma.payment.count({
        where: {
          membershipId: { not: null },
          status: { in: ['PAID', 'COMPLETED'] },
          isTest: false,
        },
      }),
    ]);

    res.json({
      success: true,
      data: {
        totalRevenue: Number(totalAgg._sum.finalAmount ?? 0),
        todayRevenue: Number(todayAgg._sum.finalAmount ?? 0),
        refunds: Number(refundAgg._sum.finalAmount ?? 0),
        paidMemberships: paidMemCount,
      },
    });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch payment summary' });
  }
}

export async function getCoupons(_req: AuthRequest, res: Response) {
  try {
    const coupons = await prisma.coupon.findMany({ orderBy: { createdAt: 'desc' } });
    res.json({ success: true, data: coupons });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch coupons' });
  }
}

export async function createCoupon(req: AuthRequest, res: Response) {
  try {
    const { code, discountType = 'PERCENT', value, usageLimit = 100, active = true } = req.body;
    const cleanCode = String(code || '').trim().toUpperCase();
    const cleanType = String(discountType).trim().toUpperCase();
    const numValue = Number(value);
    const numLimit = Number(usageLimit);

    if (!cleanCode) {
      res.status(400).json({ success: false, error: 'Coupon code is required' });
      return;
    }
    if (!['PERCENT', 'FLAT'].includes(cleanType)) {
      res.status(400).json({ success: false, error: 'discountType must be PERCENT or FLAT' });
      return;
    }
    if (!Number.isFinite(numValue) || numValue <= 0 || (cleanType === 'PERCENT' && numValue > 100)) {
      res.status(400).json({ success: false, error: 'Invalid coupon discount value' });
      return;
    }
    if (!Number.isInteger(numLimit) || numLimit <= 0) {
      res.status(400).json({ success: false, error: 'usageLimit must be a positive integer' });
      return;
    }

    const validTo = new Date();
    validTo.setFullYear(validTo.getFullYear() + 1);

    const coupon = await prisma.coupon.create({
      data: {
        code: cleanCode,
        discountType: cleanType as 'PERCENT' | 'FLAT',
        value: numValue,
        usageLimit: numLimit,
        active: Boolean(active),
        validTo,
      },
    });
    res.status(201).json({ success: true, data: coupon, message: 'Coupon created successfully' });
  } catch (err: any) {
    if (err?.code === 'P2002' || err?.message?.includes('Unique constraint')) {
      res.status(409).json({ success: false, error: 'Coupon code already exists' });
      return;
    }
    res.status(500).json({ success: false, error: 'Failed to create coupon' });
  }
}

export async function updateCoupon(req: AuthRequest, res: Response) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ success: false, error: 'Invalid coupon ID' });
      return;
    }
    const { value, usageLimit, active } = req.body;
    if (value !== undefined && (!Number.isFinite(Number(value)) || Number(value) <= 0)) {
      res.status(400).json({ success: false, error: 'Coupon value must be positive' });
      return;
    }
    if (usageLimit !== undefined && (!Number.isInteger(Number(usageLimit)) || Number(usageLimit) <= 0)) {
      res.status(400).json({ success: false, error: 'usageLimit must be a positive integer' });
      return;
    }

    const coupon = await prisma.coupon.update({
      where: { id },
      data: {
        ...(value !== undefined ? { value: Number(value) } : {}),
        ...(usageLimit !== undefined ? { usageLimit: Number(usageLimit) } : {}),
        ...(active !== undefined ? { active: Boolean(active) } : {}),
      },
    });
    res.json({ success: true, data: coupon, message: 'Coupon updated' });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to update coupon' });
  }
}

export async function updateMemberStatus(req: AuthRequest, res: Response) {
  try {
    const memberId = Number(req.params.id);
    if (!Number.isInteger(memberId) || memberId <= 0) {
      res.status(400).json({ success: false, error: 'Invalid member ID' });
      return;
    }
    const { isActive } = req.body;
    if (typeof isActive !== 'boolean') {
      res.status(400).json({ success: false, error: 'isActive boolean is required' });
      return;
    }
    const member = await prisma.member.findUnique({ where: { id: memberId } });
    if (!member) {
      res.status(404).json({ success: false, error: 'Member not found' });
      return;
    }
    const user = await prisma.user.update({
      where: { id: member.userId },
      data: { isActive },
      select: { id: true, email: true, role: true, isActive: true },
    });
    if (!isActive) {
      await revokeAllUserSessions(user.id);
    }
    res.json({ success: true, data: user, message: `Member account ${isActive ? 'activated' : 'suspended'}` });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to update member status' });
  }
}

/**
 * Reconcile section occupancy and auto-exit stale visits whose slot has already ended.
 */
export async function reconcileOccupancy(_req: AuthRequest, res: Response) {
  try {
    const now = new Date();
    const activeVisits = await prisma.slotBooking.findMany({
      where: {
        checkedInAt: { not: null },
        checkedOutAt: null,
      },
      include: { slot: true },
    });

    const staleIds = activeVisits
      .filter((v) => hasSlotEnded(v.slot.date, v.slot.endTime, now))
      .map((v) => v.id);

    const summary = await runWriteTransaction(prisma, async (tx) => {
      if (staleIds.length > 0) {
        await tx.slotBooking.updateMany({
          where: { id: { in: staleIds }, checkedOutAt: null },
          data: { checkedOutAt: now },
        });
      }

      const sections = await tx.gymSection.findMany({ select: { id: true } });
      for (const sec of sections) {
        const insideCount = await tx.slotBooking.count({
          where: {
            checkedInAt: { not: null },
            checkedOutAt: null,
            slot: { sectionId: sec.id },
          },
        });
        await tx.gymSection.update({
          where: { id: sec.id },
          data: { currentOccupancy: insideCount },
        });
      }

      return { autoExitedCount: staleIds.length, reconciledSections: sections.length };
    });

    res.json({ success: true, data: summary, message: 'Occupancy reconciled from active visits' });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to reconcile occupancy' });
  }
}
