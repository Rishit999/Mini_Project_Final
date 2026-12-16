import { Response } from 'express';
import crypto from 'crypto';
import prisma from '../../config/database';
import { AuthRequest, hasAdminPermission } from '../../middleware/auth.middleware';
import { getGymPolicy } from '../../../../shared/dist/policyConfig';
import { buildMembershipReceiptQrPayload } from '../../../../shared/dist/qrPayload';
import { runWriteTransaction } from '../../utils/sqliteTransaction';
import {
  addUtcMonthsFromYmd,
  diffCalendarDaysYmd,
  getLocalCalendarYmd,
  normalizeSlotCalendarYmd,
  parseToUtcMidnight,
} from '../../utils/slotDate';
import { authorizeAndCapturePayment, processSandboxRefund } from '../../utils/paymentGateway';

const TIER_PRICES: Record<string, number> = {
  BASIC: 999,
  STANDARD: 1999,
  PREMIUM: 2999,
  VIP: 4999,
};

const ALLOWED_DURATION_MONTHS = new Set([1, 3, 6, 12]);
const VALID_PAYMENT_METHODS = new Set(['UPI', 'CARD', 'NET_BANKING', 'CASH', 'WALLET']);
const VALID_MEMBERSHIP_STATUSES = new Set(['ACTIVE', 'EXPIRED', 'SUSPENDED', 'CANCELLED']);

export function calculateMembershipSubtotal(tier: string, durationMonths: number): number {
  const durationDiscountFactor =
    durationMonths === 12 ? 0.8 : durationMonths === 6 ? 0.85 : durationMonths === 3 ? 0.9 : 1;
  const monthlyFee = TIER_PRICES[tier];
  return Math.round(monthlyFee * durationMonths * durationDiscountFactor);
}

function getIdempotencyKey(req: AuthRequest): string | null {
  const headerKey = req.headers?.['idempotency-key'];
  const raw = typeof headerKey === 'string' ? headerKey : req.body?.idempotencyKey;
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed ? trimmed.slice(0, 128) : null;
}

function hashPayload(payload: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

export async function getMemberships(req: AuthRequest, res: Response) {
  try {
    const isAdmin = hasAdminPermission(req);
    if (!isAdmin && !req.memberId) {
      res.status(403).json({ success: false, error: 'Member profile required' });
      return;
    }

    const queryMemberId =
      isAdmin && req.query?.memberId !== undefined ? Number(req.query.memberId) : undefined;
    if (queryMemberId !== undefined && (!Number.isInteger(queryMemberId) || queryMemberId <= 0)) {
      res.status(400).json({ success: false, error: 'Invalid memberId filter' });
      return;
    }

    const targetMemberId = isAdmin ? queryMemberId : req.memberId;

    const memberships = await prisma.membership.findMany({
      where: targetMemberId ? { memberId: targetMemberId } : undefined,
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

export async function validateMembershipCoupon(req: AuthRequest, res: Response) {
  try {
    const { code, tier, durationMonths = 1 } = req.body;
    if (!code) {
      res.status(400).json({ success: false, error: 'Coupon code is required' });
      return;
    }

    const cleanTier = String(tier || '').trim().toUpperCase();
    if (!(cleanTier in TIER_PRICES)) {
      res.status(400).json({ success: false, error: 'Invalid membership tier' });
      return;
    }

    const parsedMonths = Number(durationMonths);
    if (!Number.isInteger(parsedMonths) || !ALLOWED_DURATION_MONTHS.has(parsedMonths)) {
      res.status(400).json({
        success: false,
        error: 'Invalid durationMonths. Supported terms are 1, 3, 6, and 12 months.',
      });
      return;
    }

    const codeClean = String(code).trim().toUpperCase();
    const now = new Date();
    const coupon = await prisma.coupon.findFirst({
      where: {
        code: codeClean,
        active: true,
        validFrom: { lte: now },
        validTo: { gte: now },
      },
    });

    if (!coupon || coupon.usedCount >= coupon.usageLimit) {
      res.status(400).json({ success: false, error: 'Invalid, expired, or exhausted coupon code' });
      return;
    }

    const subtotal = calculateMembershipSubtotal(cleanTier, parsedMonths);
    const discount =
      coupon.discountType === 'PERCENT'
        ? Math.min(subtotal, Math.round((subtotal * Number(coupon.value)) / 100))
        : Math.min(subtotal, Number(coupon.value));

    if (getGymPolicy().requirePositiveCouponDiscount && discount <= 0) {
      res.status(400).json({ success: false, error: 'Coupon provides no discount for this order' });
      return;
    }

    res.json({
      success: true,
      data: {
        code: coupon.code,
        discountType: coupon.discountType,
        value: Number(coupon.value),
        subtotal,
        discount,
        finalAmount: Math.max(0, subtotal - discount),
      },
    });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to validate coupon' });
  }
}

export async function createMembership(req: AuthRequest, res: Response) {
  let capturedTxnId: string | null = null;
  let capturedAmount = 0;

  try {
    const memberId = req.memberId;
    if (!memberId) {
      res.status(403).json({ success: false, error: 'Member profile is required to purchase a membership' });
      return;
    }

    const {
      tier,
      durationMonths = 1,
      couponCode,
      paymentMethod = 'UPI',
      autoRenew = false,
      simulatePaymentOutcome,
    } = req.body;

    const cleanTier = String(tier || '').trim().toUpperCase();
    if (!(cleanTier in TIER_PRICES)) {
      res.status(400).json({ success: false, error: 'Invalid membership tier' });
      return;
    }

    const parsedMonths = Number(durationMonths);
    if (!Number.isInteger(parsedMonths) || !ALLOWED_DURATION_MONTHS.has(parsedMonths)) {
      res.status(400).json({
        success: false,
        error: 'Invalid durationMonths. Supported terms are 1, 3, 6, and 12 months.',
      });
      return;
    }

    const idempotencyKey = getIdempotencyKey(req);
    const requestHash = hashPayload({
      tier: cleanTier,
      durationMonths: parsedMonths,
      couponCode: couponCode ? String(couponCode).trim().toUpperCase() : null,
      paymentMethod,
      autoRenew: Boolean(autoRenew),
    });

    if (idempotencyKey) {
      const existingRecord = await prisma.idempotencyRecord.findUnique({
        where: {
          memberId_scope_key: { memberId, scope: 'MEMBERSHIP_CREATE', key: idempotencyKey },
        },
      });
      if (existingRecord) {
        if (existingRecord.requestHash !== requestHash) {
          res.status(409).json({
            success: false,
            error: 'Idempotency key already used with different request parameters',
          });
          return;
        }
        res.status(existingRecord.statusCode).json(existingRecord.responseJson);
        return;
      }
    }

    const todayYmd = getLocalCalendarYmd();
    const todayUtc = parseToUtcMidnight(todayYmd);

    // Check existing memberships on effective gym-local dates
    const [activeCandidates, suspendedCandidate] = await Promise.all([
      prisma.membership.findMany({
        where: { memberId, status: 'ACTIVE' },
        orderBy: { endDate: 'desc' },
      }),
      prisma.membership.findFirst({
        where: { memberId, status: 'SUSPENDED' },
        orderBy: { endDate: 'desc' },
      }),
    ]);

    if (
      suspendedCandidate &&
      diffCalendarDaysYmd(normalizeSlotCalendarYmd(suspendedCandidate.endDate), todayYmd) >= 0
    ) {
      res.status(403).json({
        success: false,
        error: 'Suspended membership cannot be renewed online. Contact admin.',
      });
      return;
    }

    for (const active of activeCandidates) {
      const endYmd = normalizeSlotCalendarYmd(active.endDate);
      const isStillEffective = diffCalendarDaysYmd(endYmd, todayYmd) >= 0;
      if (!isStillEffective) continue;

      if (Number(active.outstandingDues) > 0) {
        res.status(400).json({
          success: false,
          error: `Please clear outstanding dues of ₹${Number(active.outstandingDues).toFixed(2)} before changing or renewing your plan.`,
        });
        return;
      }

      if (active.tier === cleanTier) {
        const storedDuration =
          (active as any).durationMonths ??
          Math.max(
            1,
            Math.round(
              (new Date(active.endDate).getTime() - new Date(active.startDate).getTime()) /
                (30 * 24 * 60 * 60 * 1000)
            )
          );
        if (storedDuration === parsedMonths) {
          res.status(400).json({
            success: false,
            error: `You already have an active ${cleanTier} (${parsedMonths} month${parsedMonths > 1 ? 's' : ''}) membership!`,
          });
          return;
        }
      }
    }

    const monthlyFee = TIER_PRICES[cleanTier];
    const subtotal = calculateMembershipSubtotal(cleanTier, parsedMonths);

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
        discount = Math.min(subtotal, Math.round((subtotal * Number(couponObj.value)) / 100));
      } else {
        discount = Math.min(subtotal, Number(couponObj.value));
      }

      if (getGymPolicy().requirePositiveCouponDiscount && discount <= 0) {
        res.status(400).json({
          success: false,
          error: 'Coupon provides ₹0 discount and was not applied.',
        });
        return;
      }
    }

    const finalAmount = Math.max(0, subtotal - discount);
    const methodEnum = VALID_PAYMENT_METHODS.has(String(paymentMethod).toUpperCase())
      ? (String(paymentMethod).toUpperCase() as 'UPI' | 'CARD' | 'NET_BANKING' | 'CASH' | 'WALLET')
      : 'UPI';

    // Capture payment OUTSIDE the DB transaction (never hold row locks across payment network calls)
    const chargeResult = await authorizeAndCapturePayment({
      amount: finalAmount,
      method: methodEnum,
      memberId,
      reference: 'TXN-MEM',
      simulateOutcome:
        process.env.NODE_ENV === 'test' || getGymPolicy().defaultSlotPrice > 0
          ? simulatePaymentOutcome
          : undefined,
    });

    if (!chargeResult.ok) {
      res.status(chargeResult.statusCode || 402).json({
        success: false,
        error: chargeResult.error || 'Payment authorization failed',
      });
      return;
    }

    capturedTxnId = chargeResult.transactionId;
    capturedAmount = finalAmount;

    const qrToken = `GYMVERSE-MEM-${cleanTier}-${capturedTxnId}`;
    const startDate = todayUtc;
    const endDate = addUtcMonthsFromYmd(todayYmd, parsedMonths);

    const result = await runWriteTransaction(prisma, async (tx) => {
      if (idempotencyKey) {
        const existingInTx = await tx.idempotencyRecord.findUnique({
          where: {
            memberId_scope_key: { memberId, scope: 'MEMBERSHIP_CREATE', key: idempotencyKey },
          },
        });
        if (existingInTx) {
          return { idempotentHit: existingInTx };
        }
      }

      // Mark stale expired ACTIVE rows as EXPIRED, and cancel non-expired previous ACTIVE plans
      await tx.membership.updateMany({
        where: { memberId, status: 'ACTIVE', endDate: { lt: todayUtc } },
        data: { status: 'EXPIRED' },
      });

      const currentActive = await tx.membership.findMany({
        where: { memberId, status: 'ACTIVE', endDate: { gte: todayUtc } },
      });
      for (const act of currentActive) {
        if (Number(act.outstandingDues) > 0) {
          throw new Error('OUTSTANDING_DUES');
        }
        if (act.tier === cleanTier && act.durationMonths === parsedMonths) {
          throw new Error('DUPLICATE_ACTIVE_PLAN');
        }
      }

      if (couponObj && discount > 0) {
        const couponNow = new Date();
        if (typeof (tx as any).coupon?.findFirst === 'function') {
          const validCoupon = await tx.coupon.findFirst({
            where: {
              id: couponObj.id,
              active: true,
              validFrom: { lte: couponNow },
              validTo: { gte: couponNow },
            },
          });
          if (!validCoupon) {
            throw new Error('COUPON_EXHAUSTED');
          }
        }
        const couponUpdated = await tx.$executeRaw`
          UPDATE coupons
          SET used_count = used_count + 1
          WHERE id = ${couponObj.id}
            AND active = 1
            AND used_count < usage_limit
        `;
        if (Number(couponUpdated) !== 1) {
          throw new Error('COUPON_EXHAUSTED');
        }
      }

      await tx.membership.updateMany({
        where: { memberId, status: 'ACTIVE' },
        data: { status: 'CANCELLED' },
      });

      const m = await tx.membership.create({
        data: {
          memberId,
          tier: cleanTier as 'BASIC' | 'STANDARD' | 'PREMIUM' | 'VIP',
          status: 'ACTIVE',
          startDate,
          endDate,
          monthlyFee,
          durationMonths: parsedMonths,
          autoRenew: Boolean(autoRenew),
        },
        include: { member: { select: { firstName: true, lastName: true } } },
      });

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
          transactionId: capturedTxnId!,
          notes: `${cleanTier} membership plan (${parsedMonths} mo)`,
        },
      });

      const receiptQrPayload = buildMembershipReceiptQrPayload({
        memberId,
        tier: cleanTier,
        validTill: endDate.toISOString(),
        transactionId: payment.transactionId || undefined,
        qrToken,
      });

      const responseBody = {
        success: true,
        data: {
          membership: m,
          payment,
          qrToken,
          receiptQrPayload,
        },
        message: `${cleanTier} membership activated!`,
      };

      if (idempotencyKey) {
        await tx.idempotencyRecord.create({
          data: {
            memberId,
            scope: 'MEMBERSHIP_CREATE',
            key: idempotencyKey,
            requestHash,
            statusCode: 201,
            responseJson: responseBody as any,
          },
        });
      }

      return { idempotentHit: null, responseBody };
    });

    if (result.idempotentHit) {
      if (capturedAmount > 0 && capturedTxnId) {
        await processSandboxRefund({ transactionId: capturedTxnId, amount: capturedAmount });
      }
      if (result.idempotentHit.requestHash !== requestHash) {
        res.status(409).json({
          success: false,
          error: 'Idempotency key already used with different request parameters',
        });
        return;
      }
      res.status(result.idempotentHit.statusCode).json(result.idempotentHit.responseJson);
      return;
    }

    res.status(201).json(result.responseBody);
  } catch (err: any) {
    if (capturedAmount > 0 && capturedTxnId) {
      await processSandboxRefund({ transactionId: capturedTxnId, amount: capturedAmount }).catch(() => {});
    }

    if (err instanceof Error) {
      if (err.message === 'OUTSTANDING_DUES') {
        res.status(400).json({
          success: false,
          error: 'Please clear outstanding dues before switching or renewing your plan.',
        });
        return;
      }
      if (err.message === 'DUPLICATE_ACTIVE_PLAN') {
        res.status(400).json({
          success: false,
          error: 'You already have this active membership plan.',
        });
        return;
      }
      if (err.message === 'COUPON_EXHAUSTED') {
        res.status(400).json({
          success: false,
          error: 'Invalid, expired, or exhausted coupon code',
        });
        return;
      }
    }

    console.error('[Membership/create]', err);
    res.status(500).json({ success: false, error: 'Failed to process membership payment' });
  }
}

export async function updateMembership(req: AuthRequest, res: Response) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ success: false, error: 'Invalid membership ID' });
      return;
    }
    const { status, outstandingDues } = req.body;
    const data: Record<string, unknown> = {};

    if (status !== undefined) {
      const cleanStatus = String(status).trim().toUpperCase();
      if (!VALID_MEMBERSHIP_STATUSES.has(cleanStatus)) {
        res.status(400).json({ success: false, error: 'Invalid membership status' });
        return;
      }
      data.status = cleanStatus;
    }

    if (outstandingDues !== undefined) {
      const parsedDues = Number(outstandingDues);
      if (!Number.isFinite(parsedDues) || parsedDues < 0) {
        res.status(400).json({ success: false, error: 'outstandingDues must be non-negative' });
        return;
      }
      data.outstandingDues = parsedDues;
    }

    const membership = await prisma.membership.update({ where: { id }, data });
    res.json({ success: true, data: membership });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to update membership' });
  }
}
