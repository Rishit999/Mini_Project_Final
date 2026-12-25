import { Response } from 'express';
import crypto from 'crypto';
import prisma from '../../config/database';
import { AuthRequest } from '../../middleware/auth.middleware';

const TIER_PRICES: Record<string, number> = { BASIC: 999, STANDARD: 1999, PREMIUM: 2999, VIP: 4999 };

export async function getMemberships(req: AuthRequest, res: Response) {
  try {
    const memberId = req.userRole === 'ADMIN' ? undefined : req.memberId;
    const memberships = await prisma.membership.findMany({
      where: memberId ? { memberId } : undefined,
      include: {
        member: { select: { firstName: true, lastName: true } },
        payments: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: memberships });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch memberships' });
  }
}

export async function createMembership(req: AuthRequest, res: Response) {
  try {
    const { tier, durationMonths = 1, couponCode, paymentMethod = 'UPI', autoRenew = false } = req.body;
    const memberId = req.memberId!;

    if (!['BASIC', 'STANDARD', 'PREMIUM', 'VIP'].includes(tier)) {
      res.status(400).json({ success: false, error: 'Invalid membership tier' });
      return;
    }

    // 5. Prevent paying twice for the exact same active plan (both tier AND duration)
    const activeSameTier = await prisma.membership.findFirst({
      where: { memberId, status: 'ACTIVE', tier },
    });
    if (activeSameTier) {
      // Calculate months of active membership
      const diffTime = new Date(activeSameTier.endDate).getTime() - new Date(activeSameTier.startDate).getTime();
      const activeMonths = Math.round(diffTime / (30 * 24 * 60 * 60 * 1000));
      if (activeMonths === Number(durationMonths)) {
        res.status(400).json({ success: false, error: `You already have an active ${tier} (${durationMonths} month${durationMonths > 1 ? 's' : ''}) membership!` });
        return;
      }
    }

    const durationDiscountFactor = durationMonths >= 12 ? 0.8 : durationMonths >= 6 ? 0.85 : durationMonths >= 3 ? 0.9 : 1;
    const monthlyFee = TIER_PRICES[tier];
    const subtotal = Math.round(monthlyFee * durationMonths * durationDiscountFactor);

    let discount = 0;
    let couponObj: any = null;

    if (couponCode) {
      const codeClean = String(couponCode).trim().toUpperCase();
      const now = new Date();
      couponObj = await prisma.coupon.findFirst({
        where: {
          code: codeClean,
          active: true,
          validFrom: { lte: now },
          validTo: { gte: now },
        },
      });

      if (!couponObj || couponObj.usedCount >= couponObj.usageLimit) {
        res.status(400).json({ success: false, error: 'Invalid, expired, or exhausted coupon code' });
        return;
      }

      if (couponObj.discountType === 'PERCENT') {
        discount = Math.round((subtotal * Number(couponObj.value)) / 100);
      } else {
        discount = Math.min(subtotal, Number(couponObj.value));
      }
    }

    const finalAmount = Math.max(0, subtotal - discount);
    const transactionId = `TXN-MEM-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const qrToken = `GYMVERSE-MEM-${tier}-${transactionId}`;

    const startDate = new Date();
    const endDate = new Date();
    endDate.setMonth(endDate.getMonth() + durationMonths);

    const methodEnum = ['UPI', 'CARD', 'NET_BANKING', 'CASH', 'WALLET'].includes(paymentMethod)
      ? paymentMethod
      : 'UPI';

    const result = await prisma.$transaction(async (tx) => {
      // Deactivate any existing active membership
      await tx.membership.updateMany({
        where: { memberId, status: 'ACTIVE' },
        data: { status: 'CANCELLED' },
      });

      // Create new active membership
      const m = await tx.membership.create({
        data: {
          memberId,
          tier,
          status: 'ACTIVE',
          startDate,
          endDate,
          monthlyFee,
          autoRenew,
        },
        include: { member: { select: { firstName: true, lastName: true } } },
      });

      // Create payment record (PAID)
      const payment = await tx.payment.create({
        data: {
          memberId,
          membershipId: m.id,
          amount: subtotal,
          discount,
          couponCode: couponObj ? couponObj.code : null,
          couponId: couponObj ? couponObj.id : null,
          finalAmount,
          method: methodEnum,
          status: 'PAID',
          transactionId,
          notes: `${tier} membership plan (${durationMonths} mo)`,
        },
      });

      if (couponObj) {
        await tx.coupon.update({
          where: { id: couponObj.id },
          data: { usedCount: { increment: 1 } },
        });
      }

      return { membership: m, payment };
    });

    res.status(201).json({
      success: true,
      data: {
        membership: result.membership,
        payment: result.payment,
        qrToken,
      },
      message: `${tier} membership activated!`,
    });
  } catch (err) {
    console.error('[Membership/create]', err);
    res.status(500).json({ success: false, error: 'Failed to process membership payment' });
  }
}

export async function updateMembership(req: AuthRequest, res: Response) {
  try {
    const id = parseInt(String(req.params.id));
    const { status, outstandingDues } = req.body;
    const membership = await prisma.membership.update({ where: { id }, data: { status, outstandingDues } });
    res.json({ success: true, data: membership });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to update membership' });
  }
}
