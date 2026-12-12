import { Response } from 'express';
import prisma from '../../config/database';
import { AuthRequest } from '../../middleware/auth.middleware';

export async function getDashboardStats(_req: AuthRequest, res: Response) {
  try {
    const [totalMembers, activeMembers, todayBookings, totalBookings, revenue, refunds, sections] = await Promise.all([
      prisma.member.count(),
      prisma.membership.count({ where: { status: 'ACTIVE' } }),
      prisma.slotBooking.count({ where: { bookedAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } }),
      prisma.slotBooking.count(),
      prisma.payment.aggregate({
        _sum: { finalAmount: true },
        where: { status: { in: ['PAID', 'COMPLETED'] }, method: { not: 'MEMBERSHIP' }, finalAmount: { gt: 0 } },
      }),
      prisma.payment.aggregate({
        _sum: { finalAmount: true },
        where: { status: 'REFUNDED', method: { not: 'MEMBERSHIP' }, finalAmount: { gt: 0 } },
      }),
      prisma.gymSection.findMany({ select: { name: true, currentOccupancy: true, capacity: true, type: true, color: true } }),
    ]);

    // Weekly booking trend
    const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 7);
    const weeklyBookings = await prisma.slotBooking.groupBy({
      by: ['bookedAt'],
      _count: true,
      where: { bookedAt: { gte: weekAgo } },
    });

    res.json({
      success: true,
      data: {
        totalMembers, activeMembers, todayBookings, totalBookings,
        totalRevenue: Number(revenue._sum.finalAmount ?? 0),
        refunds: Number(refunds._sum.finalAmount ?? 0),
        sections, weeklyBookings,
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
    const id = parseInt(String(req.params.id), 10);
    const { ruleValue, isActive } = req.body;
    const rule = await prisma.gymRule.update({ where: { id }, data: { ruleValue, isActive } });
    res.json({ success: true, data: rule, message: 'Rule updated successfully' });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to update rule' });
  }
}

export async function getTrainers(_req: AuthRequest, res: Response) {
  try {
    const trainers = await prisma.trainer.findMany({
      where: { isActive: true },
      include: { user: { select: { email: true } } },
      orderBy: { id: 'asc' },
    });
    res.json({ success: true, data: trainers });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch trainers' });
  }
}

export async function createTrainer(req: AuthRequest, res: Response) {
  try {
    const { name, specialty, pricePerSlot = 299, rating = 5.0, experience = 1, bio } = req.body;
    const user = await prisma.user.create({
      data: {
        email: `${name.toLowerCase().replace(/\s+/g, '')}@gymverse.com`,
        passwordHash: '$2a$10$abcdefghijklmnopqrstuvwxyz1234567890',
        role: 'TRAINER',
      },
    });
    const trainer = await prisma.trainer.create({
      data: {
        userId: user.id,
        name,
        specialty,
        pricePerSlot: Number(pricePerSlot),
        rating: Number(rating),
        experience: Number(experience),
        bio: bio || `${specialty} coach with ${experience} years experience.`,
        isActive: true,
      },
    });
    res.status(201).json({ success: true, data: trainer, message: 'Trainer added successfully' });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to create trainer' });
  }
}

export async function updateTrainer(req: AuthRequest, res: Response) {
  try {
    const id = parseInt(String(req.params.id), 10);
    const { name, specialty, pricePerSlot, isActive } = req.body;
    const trainer = await prisma.trainer.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(specialty !== undefined ? { specialty } : {}),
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
    res.json({ success: true, data: payments });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch payments' });
  }
}

export async function getPaymentSummary(_req: AuthRequest, res: Response) {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [totalAgg, todayAgg, refundAgg, paidMemCount] = await Promise.all([
      prisma.payment.aggregate({
        _sum: { finalAmount: true },
        where: { status: { in: ['PAID', 'COMPLETED'] }, method: { not: 'MEMBERSHIP' }, finalAmount: { gt: 0 } },
      }),
      prisma.payment.aggregate({
        _sum: { finalAmount: true },
        where: { status: { in: ['PAID', 'COMPLETED'] }, method: { not: 'MEMBERSHIP' }, finalAmount: { gt: 0 }, createdAt: { gte: today } },
      }),
      prisma.payment.aggregate({
        _sum: { finalAmount: true },
        where: { status: 'REFUNDED', method: { not: 'MEMBERSHIP' }, finalAmount: { gt: 0 } },
      }),
      prisma.payment.count({
        where: { membershipId: { not: null }, status: { in: ['PAID', 'COMPLETED'] } },
      }),
    ]);

    res.json({
      success: true,
      data: {
        totalRevenue: Number(totalAgg._sum.finalAmount || 0),
        todayRevenue: Number(todayAgg._sum.finalAmount || 0),
        refunds: Number(refundAgg._sum.finalAmount || 0),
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
    const validTo = new Date();
    validTo.setFullYear(validTo.getFullYear() + 1);

    const coupon = await prisma.coupon.create({
      data: {
        code: String(code).trim().toUpperCase(),
        discountType,
        value: Number(value),
        usageLimit: Number(usageLimit),
        active: Boolean(active),
        validTo,
      },
    });
    res.status(201).json({ success: true, data: coupon, message: 'Coupon created successfully' });
  } catch (err: any) {
    if (err?.message?.includes('Unique constraint')) {
      res.status(409).json({ success: false, error: 'Coupon code already exists' });
      return;
    }
    res.status(500).json({ success: false, error: 'Failed to create coupon' });
  }
}

export async function updateCoupon(req: AuthRequest, res: Response) {
  try {
    const id = parseInt(String(req.params.id), 10);
    const { value, usageLimit, active } = req.body;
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
