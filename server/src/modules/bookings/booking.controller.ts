import { Response } from 'express';
import * as crypto from 'crypto';
import prisma from '../../config/database';
import { AuthRequest, hasAdminPermission } from '../../middleware/auth.middleware';
import { BookingRuleEngine, PrismaDbClient } from '../../rules/BookingRuleEngine';
import { runWriteTransaction } from '../../utils/sqliteTransaction';
import { calculateSlotPricing } from '../../../../shared/dist/membershipBenefits';
import { getGymPolicy } from '../../../../shared/dist/policyConfig';
import {
  buildEntryPassQrPayload,
  parseAttendanceQrInput,
} from '../../../../shared/dist/qrPayload';
import {
  getMemberActiveMembershipState,
  getMemberBenefitsSummary,
  getMonthlyFreeTrainerSessionsUsed,
} from '../../utils/membershipBenefits.service';
import {
  getLocalCalendarYmd,
  getSlotEndUtcMs,
  getSlotStartUtcMs,
  intervalsOverlap,
  isValidYmd,
  normalizeSlotCalendarYmd,
  parseTimeHmToMinutes,
} from '../../utils/slotDate';
import { authorizeAndCapturePayment, processSandboxRefund } from '../../utils/paymentGateway';
import { recordCompletedVisitAndRewards } from '../../utils/rewards.service';

const engine = new BookingRuleEngine();
const VALID_PAYMENT_METHODS = new Set(['UPI', 'CARD', 'NET_BANKING', 'CASH', 'WALLET']);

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

function normalizePaymentDto(payment: any) {
  if (!payment) return null;
  return {
    ...payment,
    amount: Number(payment.amount ?? 0),
    membershipDiscount: Number(payment.membershipDiscount ?? 0),
    discount: Number(payment.discount ?? 0),
    finalAmount: Number(payment.finalAmount ?? 0),
    refundAmount: payment.refundAmount !== null && payment.refundAmount !== undefined ? Number(payment.refundAmount) : null,
  };
}

function formatEntryPassForBooking(booking: any) {
  if (!booking?.qrToken) return null;
  return buildEntryPassQrPayload({
    bookingId: booking.id,
    qrToken: booking.qrToken,
    sectionName: booking.slot?.section?.name,
    date: booking.slot?.date ? normalizeSlotCalendarYmd(booking.slot.date) : undefined,
    startTime: booking.slot?.startTime,
    endTime: booking.slot?.endTime,
  });
}

async function hasTrainerOverlap(
  db: PrismaDbClient,
  params: { trainerId: number; slotDate: Date; startTime: string; endTime: string }
): Promise<boolean> {
  const targetStartMin = parseTimeHmToMinutes(params.startTime);
  const targetEndMin = parseTimeHmToMinutes(params.endTime);

  const existingBookings = await db.slotBooking.findMany({
    where: {
      trainerId: params.trainerId,
      status: { in: ['CONFIRMED', 'PENDING'] },
      slot: { date: params.slotDate },
    },
    include: {
      slot: { select: { startTime: true, endTime: true } },
    },
  });

  return existingBookings.some((b) => {
    const exStart = parseTimeHmToMinutes(b.slot.startTime);
    const exEnd = parseTimeHmToMinutes(b.slot.endTime);
    return intervalsOverlap(targetStartMin, targetEndMin, exStart, exEnd);
  });
}

// GET current member's benefits status (weekly & monthly usage)
export async function getBenefitsStatus(req: AuthRequest, res: Response) {
  try {
    const memberId = req.memberId;
    if (!memberId) {
      if (req.userRole === 'ADMIN') {
        res.json({
          success: true,
          data: {
            tier: null,
            hasActiveMembership: false,
            isExpired: false,
            isSuspended: false,
            benefits: null,
            effectiveAdvanceDays: 7,
            weeklyBookingsUsed: 0,
            weeklyBookingsLimit: 0,
            weeklyBookingsRemaining: 0,
            freeTrainerUsedThisMonth: 0,
            freeTrainerLimitPerMonth: 0,
            freeTrainerRemainingThisMonth: 0,
            trainerCreditPeriodLabel: 'Scheduled session month (IST)',
            guestPassesTracked: false,
            guestPassesUsedThisMonth: 0,
            guestPassesLimitPerMonth: 0,
            guestPassesRemainingThisMonth: 0,
          },
        });
        return;
      }
      res.status(403).json({ success: false, error: 'Member profile is required' });
      return;
    }

    const slotDateQuery = req.query?.slotDate ? String(req.query.slotDate).trim() : undefined;
    if (slotDateQuery && !isValidYmd(slotDateQuery)) {
      res.status(400).json({ success: false, error: 'Invalid slotDate parameter' });
      return;
    }

    const summary = await getMemberBenefitsSummary(memberId, slotDateQuery);
    res.json({ success: true, data: summary });
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (err?.code === 'P2022' || msg.includes('Unknown column') || msg.includes('free_trainer_session_used')) {
      res.status(500).json({
        success: false,
        error: 'Database migration required: missing booking benefits columns. Run prisma migrate deploy.',
      });
      return;
    }
    res.status(500).json({ success: false, error: 'Failed to fetch benefits status' });
  }
}

// GET active coupons (non-expired, with remaining usage)
export async function getCoupons(_req: AuthRequest, res: Response) {
  try {
    const now = new Date();
    const coupons = await prisma.coupon.findMany({
      where: {
        active: true,
        validFrom: { lte: now },
        validTo: { gte: now },
      },
      select: {
        id: true,
        code: true,
        discountType: true,
        value: true,
        usageLimit: true,
        usedCount: true,
      },
    });
    const available = coupons.filter((c) => c.usedCount < c.usageLimit);
    res.json({ success: true, data: available });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch coupons' });
  }
}

// GET active trainers
export async function getTrainers(_req: AuthRequest, res: Response) {
  try {
    const trainers = await prisma.trainer.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        specialty: true,
        bio: true,
        rating: true,
        experience: true,
        pricePerSlot: true,
        photo: true,
      },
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

// Server-authoritative coupon validation
export async function validateCoupon(req: AuthRequest, res: Response) {
  try {
    const { code, slotId, trainerId } = req.body;
    if (!code) {
      res.status(400).json({ success: false, error: 'Coupon code is required' });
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

    let trainerFee = 0;
    let hasTrainer = false;
    if (trainerId !== undefined && trainerId !== null && trainerId !== '') {
      const parsedTrainerId = Number(trainerId);
      if (!Number.isInteger(parsedTrainerId) || parsedTrainerId <= 0) {
        res.status(400).json({ success: false, error: 'Invalid trainerId' });
        return;
      }
      const trainer = await prisma.trainer.findUnique({ where: { id: parsedTrainerId } });
      if (!trainer || !trainer.isActive) {
        res.status(400).json({ success: false, error: 'Selected trainer is unavailable' });
        return;
      }
      trainerFee = Number(trainer.pricePerSlot);
      hasTrainer = true;
    }

    const policy = getGymPolicy();
    let evaluationYmd = getLocalCalendarYmd();
    if (slotId !== undefined && slotId !== null && slotId !== '') {
      const parsedSlotId = Number(slotId);
      if (Number.isInteger(parsedSlotId) && parsedSlotId > 0) {
        const slot = await prisma.gymSlot.findUnique({ where: { id: parsedSlotId } });
        if (slot && policy.coverageEvaluationDate === 'SESSION_DATE') {
          evaluationYmd = normalizeSlotCalendarYmd(slot.date);
        }
      }
    }

    let hasActiveMembership = false;
    let isExpired = false;
    let tier: string | null = null;
    let usedFreeTrainerSessionsThisMonth = 0;

    if (req.memberId) {
      const memState = await getMemberActiveMembershipState(req.memberId, evaluationYmd);
      hasActiveMembership = memState.hasActiveMembership;
      isExpired = memState.isExpired;
      tier = memState.membership?.tier ?? null;
      if (hasActiveMembership && hasTrainer) {
        usedFreeTrainerSessionsThisMonth = await getMonthlyFreeTrainerSessionsUsed(
          req.memberId,
          policy.trainerCreditPeriodBy === 'SESSION_DATE' ? evaluationYmd : getLocalCalendarYmd()
        );
      }
    }

    const pricing = calculateSlotPricing({
      baseSlotPrice: policy.defaultSlotPrice,
      trainerFee,
      hasActiveMembership,
      isExpired,
      tier,
      usedFreeTrainerSessionsThisMonth,
      hasTrainerSelected: hasTrainer,
      coupon: { discountType: coupon.discountType, value: Number(coupon.value) },
    });

    if (policy.requirePositiveCouponDiscount && (pricing.amountBeforeCoupon === 0 || pricing.couponDiscount <= 0)) {
      res.status(400).json({
        success: false,
        error: 'Coupon provides ₹0 discount because this booking is already free.',
      });
      return;
    }

    res.json({
      success: true,
      data: {
        code: coupon.code,
        discountType: coupon.discountType,
        value: Number(coupon.value),
        subtotal: pricing.amountBeforeCoupon,
        discount: pricing.couponDiscount,
        slotIncludedInMembership: pricing.slotIncludedInMembership,
        slotPricePayable: pricing.slotPricePayable,
        membershipTier: pricing.membershipTier,
        freeTrainerSessionUsed: pricing.freeTrainerSessionUsed,
        finalAmount: pricing.finalAmount,
      },
    });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to validate coupon' });
  }
}

async function computeAuthoritativeSlotPricing(
  db: PrismaDbClient,
  params: {
    memberId: number;
    slotDate: Date;
    trainerObj: { id: number; pricePerSlot: any } | null;
    couponObj: { id: number; code: string; discountType: string; value: any } | null;
  }
) {
  const policy = getGymPolicy();
  const todayYmd = getLocalCalendarYmd();
  const slotYmd = normalizeSlotCalendarYmd(params.slotDate);
  const coverageYmd = policy.coverageEvaluationDate === 'SESSION_DATE' ? slotYmd : todayYmd;
  const trainerCreditYmd = policy.trainerCreditPeriodBy === 'SESSION_DATE' ? slotYmd : todayYmd;

  const memState = await getMemberActiveMembershipState(params.memberId, coverageYmd, db);
  const usedFreeTrainerSessionsThisMonth =
    memState.hasActiveMembership && params.trainerObj
      ? await getMonthlyFreeTrainerSessionsUsed(params.memberId, trainerCreditYmd, db)
      : 0;

  const trainerFee = params.trainerObj ? Number(params.trainerObj.pricePerSlot) : 0;

  return calculateSlotPricing({
    baseSlotPrice: policy.defaultSlotPrice,
    trainerFee,
    hasActiveMembership: memState.hasActiveMembership,
    isExpired: memState.isExpired,
    tier: memState.membership?.tier ?? null,
    usedFreeTrainerSessionsThisMonth,
    hasTrainerSelected: Boolean(params.trainerObj),
    coupon: params.couponObj
      ? { discountType: params.couponObj.discountType, value: Number(params.couponObj.value) }
      : null,
  });
}

async function executeBooking(
  req: AuthRequest,
  res: Response,
  options: { allowPaidCheckout: boolean }
) {
  let capturedTxnId: string | null = null;
  let capturedAmount = 0;

  try {
    const memberId = req.memberId;
    if (!memberId) {
      res.status(403).json({ success: false, error: 'Member profile is required to book a slot' });
      return;
    }

    const {
      slotId,
      trainerId,
      couponCode,
      paymentMethod = 'UPI',
      simulatePaymentOutcome,
    } = req.body;

    const parsedSlotId = Number(slotId);
    if (!Number.isInteger(parsedSlotId) || parsedSlotId <= 0) {
      res.status(400).json({ success: false, error: 'Valid slotId is required' });
      return;
    }

    const policy = getGymPolicy();
    const idempotencyKey = getIdempotencyKey(req);
    const requestHash = hashPayload({
      slotId: parsedSlotId,
      trainerId: trainerId ? Number(trainerId) : null,
      couponCode: couponCode ? String(couponCode).trim().toUpperCase() : null,
      paymentMethod,
      allowPaidCheckout: options.allowPaidCheckout,
    });

    if (idempotencyKey) {
      const existing = await prisma.idempotencyRecord.findUnique({
        where: {
          memberId_scope_key: { memberId, scope: 'BOOKING_CHECKOUT', key: idempotencyKey },
        },
      });
      if (existing) {
        if (existing.requestHash !== requestHash) {
          res.status(409).json({
            success: false,
            error: 'Idempotency key already used with different request parameters',
          });
          return;
        }
        res.status(existing.statusCode).json(existing.responseJson);
        return;
      }
    }

    const slot = await prisma.gymSlot.findUnique({
      where: { id: parsedSlotId },
      include: { section: true, trainer: true },
    });
    if (!slot) {
      res.status(404).json({ success: false, error: 'Slot not found' });
      return;
    }

    let trainerObj: any = null;
    if (trainerId !== undefined && trainerId !== null && trainerId !== '') {
      const parsedTrainerId = Number(trainerId);
      if (!Number.isInteger(parsedTrainerId) || parsedTrainerId <= 0) {
        res.status(400).json({ success: false, error: 'Invalid trainerId' });
        return;
      }
      trainerObj = await prisma.trainer.findUnique({ where: { id: parsedTrainerId } });
      if (!trainerObj || !trainerObj.isActive) {
        res.status(400).json({ success: false, error: 'Selected trainer is unavailable' });
        return;
      }
    }

    // Run authoritative rule engine pre-check
    const preValidation = await engine.validate(memberId, parsedSlotId);
    if (!preValidation.eligible) {
      res.status(422).json({
        success: false,
        error: preValidation.reason || 'Booking not allowed',
        failedRule: preValidation.failedRule,
        reason: preValidation.reason,
      });
      return;
    }

    // D5: Private trainer appointment exclusivity check
    if (policy.exclusiveTrainerAppointment && trainerObj) {
      const conflict = await hasTrainerOverlap(prisma, {
        trainerId: trainerObj.id,
        slotDate: slot.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
      });
      if (conflict) {
        res.status(409).json({
          success: false,
          error: `Trainer ${trainerObj.name} is already booked for an overlapping session at that time.`,
        });
        return;
      }
    }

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
    }

    const prePricing = await computeAuthoritativeSlotPricing(prisma, {
      memberId,
      slotDate: slot.date,
      trainerObj,
      couponObj,
    });

    if (
      couponObj &&
      policy.requirePositiveCouponDiscount &&
      (prePricing.amountBeforeCoupon === 0 || prePricing.couponDiscount <= 0)
    ) {
      res.status(400).json({
        success: false,
        error: 'Coupon provides ₹0 discount on a covered free slot and cannot be applied.',
      });
      return;
    }

    // F2 / P09: Legacy /api/bookings endpoint MUST NOT confirm an unpaid booking when money is owed
    if (!options.allowPaidCheckout && prePricing.finalAmount > 0) {
      res.status(402).json({
        success: false,
        error: `Payment of ₹${prePricing.finalAmount} is required for this booking. Please complete checkout.`,
        requiredAmount: prePricing.finalAmount,
      });
      return;
    }

    const isFreeMembershipBooking =
      prePricing.slotIncludedInMembership &&
      prePricing.effectiveTrainerFee === 0 &&
      prePricing.finalAmount === 0;

    const cleanMethod = String(paymentMethod || 'UPI').trim().toUpperCase();
    const methodEnum = isFreeMembershipBooking
      ? 'MEMBERSHIP'
      : prePricing.finalAmount === 0 && couponObj
      ? (VALID_PAYMENT_METHODS.has(cleanMethod) ? (cleanMethod as any) : 'UPI')
      : VALID_PAYMENT_METHODS.has(cleanMethod)
      ? (cleanMethod as any)
      : 'UPI';

    // Capture payment OUTSIDE the DB transaction (never hold locks during external gateway calls)
    const chargeResult = await authorizeAndCapturePayment({
      amount: prePricing.finalAmount,
      method: methodEnum,
      memberId,
      reference: 'TXN',
      simulateOutcome: simulatePaymentOutcome,
    });

    if (!chargeResult.ok) {
      res.status(chargeResult.statusCode || 402).json({
        success: false,
        error: chargeResult.error || 'Payment processing failed. Slot remains available.',
      });
      return;
    }

    capturedTxnId = chargeResult.transactionId;
    capturedAmount = prePricing.finalAmount;

    const qrToken = `GYMVERSE-BK-${parsedSlotId}-${capturedTxnId}`;

    // Atomic database transaction serialized safely for SQLite with guarded updates
    const txResult = await runWriteTransaction(prisma, async (tx) => {
      if (idempotencyKey) {
        const existingInTx = await tx.idempotencyRecord.findUnique({
          where: {
            memberId_scope_key: { memberId, scope: 'BOOKING_CHECKOUT', key: idempotencyKey },
          },
        });
        if (existingInTx) {
          return { idempotentHit: existingInTx };
        }
      }

      // 1. Re-validate all rules inside serialized transaction (protects capacity, daily/weekly limits, overlaps, dues)
      const txValidation = await engine.validateWithDb(tx, memberId, parsedSlotId);
      if (!txValidation.eligible) {
        const err = new Error(txValidation.reason || 'Booking not allowed') as any;
        err.code = 'RULE_FAILED';
        err.failedRule = txValidation.failedRule;
        throw err;
      }

      // 3. Re-check trainer availability inside lock (D5)
      if (policy.exclusiveTrainerAppointment && trainerObj) {
        const conflict = await hasTrainerOverlap(tx, {
          trainerId: trainerObj.id,
          slotDate: slot.date,
          startTime: slot.startTime,
          endTime: slot.endTime,
        });
        if (conflict) {
          const err = new Error(`Trainer ${trainerObj.name} is already booked for an overlapping session at that time.`) as any;
          err.code = 'TRAINER_CONFLICT';
          throw err;
        }
      }

      // 4. Recompute authoritative pricing inside lock (prevents concurrent double-spend of last monthly trainer credit)
      const txPricing = await computeAuthoritativeSlotPricing(tx, {
        memberId,
        slotDate: slot.date,
        trainerObj,
        couponObj,
      });

      if (txPricing.finalAmount !== prePricing.finalAmount) {
        const err = new Error('Booking pricing changed due to a concurrent update. Please retry.') as any;
        err.code = 'PRICING_CHANGED';
        throw err;
      }

      // 5. Guarded atomic slot seat increment (enforces 0 <= bookedCount <= capacity)
      const slotUpdated = await tx.$executeRaw`
        UPDATE gym_slots
        SET booked_count = booked_count + 1,
            status = CASE WHEN booked_count + 1 >= capacity THEN 'FULL' ELSE 'AVAILABLE' END
        WHERE id = ${parsedSlotId}
          AND status <> 'CANCELLED'
          AND booked_count < capacity
      `;
      if (Number(slotUpdated) !== 1) {
        const err = new Error('Slot is already full or unavailable') as any;
        err.code = 'SLOT_FULL';
        throw err;
      }

      // 6. Guarded atomic coupon increment (only when discount > 0 per D6)
      if (couponObj && txPricing.couponDiscount > 0) {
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
            const err = new Error('Invalid, expired, or exhausted coupon code') as any;
            err.code = 'COUPON_EXHAUSTED';
            throw err;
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
          const err = new Error('Invalid, expired, or exhausted coupon code') as any;
          err.code = 'COUPON_EXHAUSTED';
          throw err;
        }
      }

      const noteParts: string[] = [];
      if (txPricing.slotIncludedInMembership && txPricing.membershipTier) {
        noteParts.push(`Included in ${txPricing.membershipTier} membership`);
      } else {
        noteParts.push('Pay-as-you-go (No membership)');
      }
      noteParts.push(`Section: ${slot.section.name}`);
      if (txPricing.freeTrainerSessionUsed) {
        noteParts.push('Free trainer session used');
      } else if (txPricing.effectiveTrainerFee > 0 && trainerObj) {
        noteParts.push(`Trainer fee: ${trainerObj.name}`);
      }

      // 7. Create booking with activeBookingKey enforcing one active reservation per member+slot
      const booking = await tx.slotBooking.create({
        data: {
          memberId,
          slotId: parsedSlotId,
          trainerId: trainerObj ? trainerObj.id : null,
          freeTrainerSessionUsed: txPricing.freeTrainerSessionUsed,
          status: 'CONFIRMED',
          activeBookingKey: `${memberId}:${parsedSlotId}`,
          qrToken,
          notes: txPricing.slotIncludedInMembership ? null : 'Pay-as-you-go (No membership)',
        },
        include: {
          slot: { include: { section: true, trainer: true } },
          trainer: true,
          member: true,
        },
      });

      // 8. Create payment record
      const payment = await tx.payment.create({
        data: {
          memberId,
          bookingId: booking.id,
          amount: txPricing.grossAmount,
          membershipDiscount: 0,
          membershipTier: txPricing.membershipTier,
          freeTrainerSessionUsed: txPricing.freeTrainerSessionUsed,
          discount: txPricing.couponDiscount,
          couponCode: couponObj && txPricing.couponDiscount > 0 ? couponObj.code : null,
          couponId: couponObj && txPricing.couponDiscount > 0 ? couponObj.id : null,
          finalAmount: txPricing.finalAmount,
          method: methodEnum,
          status: 'PAID',
          transactionId: capturedTxnId!,
          notes: noteParts.join(' | '),
        },
      });

      const entryPassPayload = formatEntryPassForBooking(booking);
      const responseBody = {
        success: true,
        message:
          txPricing.finalAmount === 0
            ? 'Booking confirmed!'
            : 'Payment successful and slot booked!',
        data: {
          booking,
          payment: normalizePaymentDto(payment),
          pricing: txPricing,
          qrToken,
          entryPassPayload,
        },
      };

      if (idempotencyKey) {
        await tx.idempotencyRecord.create({
          data: {
            memberId,
            scope: 'BOOKING_CHECKOUT',
            key: idempotencyKey,
            requestHash,
            statusCode: 201,
            responseJson: responseBody as any,
          },
        });
      }

      return { idempotentHit: null, responseBody };
    });

    if (txResult.idempotentHit) {
      if (capturedAmount > 0 && capturedTxnId) {
        await processSandboxRefund({ transactionId: capturedTxnId, amount: capturedAmount });
      }
      if (txResult.idempotentHit.requestHash !== requestHash) {
        res.status(409).json({
          success: false,
          error: 'Idempotency key already used with different request parameters',
        });
        return;
      }
      res.status(txResult.idempotentHit.statusCode).json(txResult.idempotentHit.responseJson);
      return;
    }

    res.status(201).json(txResult.responseBody);
  } catch (err: any) {
    // Compensating refund if payment was captured before DB tx rolled back
    if (capturedAmount > 0 && capturedTxnId) {
      await processSandboxRefund({ transactionId: capturedTxnId, amount: capturedAmount }).catch(() => {});
    }

    if (err?.code === 'P2002') {
      res.status(409).json({ success: false, error: 'You have already booked this slot.' });
      return;
    }
    if (err?.code === 'RULE_FAILED') {
      res.status(422).json({
        success: false,
        error: err.message,
        failedRule: err.failedRule,
        reason: err.message,
      });
      return;
    }
    if (err?.code === 'TRAINER_CONFLICT' || err?.code === 'SLOT_FULL' || err?.code === 'PRICING_CHANGED') {
      res.status(409).json({ success: false, error: err.message });
      return;
    }
    if (err?.code === 'COUPON_EXHAUSTED') {
      res.status(400).json({ success: false, error: err.message });
      return;
    }

    console.error('[Booking/executeBooking]', err);
    res.status(500).json({ success: false, error: 'Booking processing failed. Slot remains available.' });
  }
}

// CHECKOUT: Atomic Slot Booking + Payment creation
export async function checkout(req: AuthRequest, res: Response) {
  return executeBooking(req, res, { allowPaidCheckout: true });
}

// Legacy /api/bookings endpoint — routed through same authoritative rule & pricing pipeline (blocks unpaid paid slots)
export async function createBooking(req: AuthRequest, res: Response) {
  return executeBooking(req, res, { allowPaidCheckout: false });
}

export async function getBookings(req: AuthRequest, res: Response) {
  try {
    const isAdmin = hasAdminPermission(req);
    const isTrainerOnly = !isAdmin && req.userRole === 'TRAINER' && !req.memberId;

    if (!isAdmin && !req.memberId && !(isTrainerOnly && req.trainerId)) {
      res.status(403).json({ success: false, error: 'Member profile is required' });
      return;
    }

    const queryMemberId =
      isAdmin && req.query?.memberId !== undefined ? Number(req.query.memberId) : undefined;
    if (queryMemberId !== undefined && (!Number.isInteger(queryMemberId) || queryMemberId <= 0)) {
      res.status(400).json({ success: false, error: 'Invalid memberId filter' });
      return;
    }

    const whereClause = isAdmin
      ? queryMemberId
        ? { memberId: queryMemberId }
        : undefined
      : req.memberId
      ? { memberId: req.memberId }
      : { trainerId: req.trainerId };

    const bookings = await prisma.slotBooking.findMany({
      where: whereClause,
      include: {
        slot: {
          include: {
            section: { select: { name: true, type: true, color: true } },
            trainer: { select: { name: true } },
          },
        },
        trainer: { select: { id: true, name: true } },
        member: { select: { firstName: true, lastName: true } },
        payments: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      orderBy: { bookedAt: 'desc' },
    });

    const normalized = bookings.map((b) => ({
      ...b,
      payment: normalizePaymentDto(b.payments?.[0] ?? null),
      entryPassPayload: formatEntryPassForBooking(b),
    }));
    res.json({ success: true, data: normalized });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to fetch bookings' });
  }
}

export async function cancelBooking(req: AuthRequest, res: Response) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ success: false, error: 'Invalid booking ID' });
      return;
    }

    if (!hasAdminPermission(req) && !req.memberId) {
      res.status(403).json({ success: false, error: 'Access denied' });
      return;
    }

    const booking = await prisma.slotBooking.findUnique({
      where: { id },
      include: { slot: true, payments: true },
    });
    if (!booking) {
      res.status(404).json({ success: false, error: 'Booking not found' });
      return;
    }
    if (booking.memberId !== req.memberId && !hasAdminPermission(req)) {
      res.status(403).json({ success: false, error: 'Access denied' });
      return;
    }
    if (booking.status === 'CANCELLED') {
      res.status(400).json({ success: false, error: 'Booking already cancelled' });
      return;
    }
    if (booking.status === 'COMPLETED' || booking.status === 'NO_SHOW') {
      res.status(400).json({
        success: false,
        error: `Cannot cancel a ${booking.status.toLowerCase()} booking.`,
      });
      return;
    }

    // Enforce CANCELLATION_WINDOW_HOURS cutoff using gym-local session start timestamp
    const windowRule = await prisma.gymRule.findFirst({
      where: { ruleKey: 'CANCELLATION_WINDOW_HOURS', isActive: true },
    });
    const parsedWindowHours = windowRule ? parseFloat(windowRule.ruleValue) : 2;
    const minMinutes =
      Number.isFinite(parsedWindowHours) && parsedWindowHours >= 0
        ? Math.round(parsedWindowHours * 60)
        : 120;

    if (booking.slot?.date && booking.slot?.startTime) {
      const slotStartMs = getSlotStartUtcMs(booking.slot.date, booking.slot.startTime);
      const minutesUntilStart = (slotStartMs - Date.now()) / 60000;
      if (minutesUntilStart < minMinutes) {
        res.status(400).json({
          success: false,
          error:
            minutesUntilStart <= 0
              ? 'Cannot cancel past or already started bookings.'
              : `Cancellations require at least ${minMinutes} minutes notice before slot start.`,
        });
        return;
      }
    }

    const { reason, notes: userNotes, simulateRefundOutcome } = req.body || {};
    const cancelReasonStr = String(reason || 'Change of plans').slice(0, 255);
    const notesToSave = userNotes
      ? `${cancelReasonStr}: ${String(userNotes)}`.slice(0, 500)
      : cancelReasonStr;

    const policy = getGymPolicy();

    const txOutcome = await runWriteTransaction(prisma, async (tx) => {
      let refundedAmount = 0;
      let refundStatus: 'NONE' | 'REFUNDED' | 'REFUND_FAILED' = 'NONE';

      // Guarded transition: only CONFIRMED or PENDING can be cancelled
      const bookingUpdated = await tx.$executeRaw`
        UPDATE slot_bookings
        SET status = 'CANCELLED',
            active_booking_key = NULL,
            cancel_reason = ${cancelReasonStr},
            notes = ${notesToSave}
        WHERE id = ${id} AND status IN ('CONFIRMED', 'PENDING')
      `;
      if (Number(bookingUpdated) !== 1) {
        return { alreadyHandled: true as const, refundedAmount: 0, refundStatus: 'NONE' as const };
      }

      // Free the slot seat while preserving CANCELLED slot status (C07) and preventing negative counts (R02)
      await tx.$executeRaw`
        UPDATE gym_slots
        SET booked_count = MAX(0, booked_count - 1),
            status = CASE
              WHEN status = 'CANCELLED' THEN 'CANCELLED'
              WHEN MAX(0, booked_count - 1) >= capacity THEN 'FULL'
              ELSE 'AVAILABLE'
            END
        WHERE id = ${booking.slotId} AND booked_count > 0
      `;

      const payment = await tx.payment.findFirst({
        where: {
          bookingId: id,
          status: { in: ['PAID', 'COMPLETED'] },
        },
        orderBy: { createdAt: 'desc' },
      });

      const paidAmount = payment ? Number(payment.finalAmount ?? 0) : 0;
      if (payment && paidAmount > 0) {
        const refundRes = await processSandboxRefund({
          transactionId: payment.transactionId,
          amount: paidAmount,
          simulateOutcome: simulateRefundOutcome,
        });

        if (refundRes.ok) {
          const refundedAt = new Date();
          const payUpdated = await tx.$executeRaw`
            UPDATE payments
            SET status = 'REFUNDED',
                refund_amount = ${paidAmount},
                refunded_at = ${refundedAt},
                notes = ${payment.notes ? `${payment.notes} | Refunded: ${cancelReasonStr}` : `Refunded: ${cancelReasonStr}`}
            WHERE id = ${payment.id} AND status IN ('PAID', 'COMPLETED')
          `;
          if (Number(payUpdated) === 1) {
            refundedAmount = paidAmount;
            refundStatus = 'REFUNDED';
          }
        } else {
          await tx.$executeRaw`
            UPDATE payments
            SET status = 'REFUND_FAILED',
                notes = ${payment.notes ? `${payment.notes} | Refund failed: ${refundRes.error || 'Gateway error'}` : 'Refund failed'}
            WHERE id = ${payment.id} AND status IN ('PAID', 'COMPLETED')
          `;
          refundStatus = 'REFUND_FAILED';
        }
      }

      if (policy.restoreCouponUsageOnCancel && payment?.couponId && Number(payment.discount ?? 0) > 0) {
        await tx.$executeRaw`
          UPDATE coupons
          SET used_count = MAX(0, used_count - 1)
          WHERE id = ${payment.couponId} AND used_count > 0
        `;
      }

      return { alreadyHandled: false as const, refundedAmount, refundStatus };
    });

    if (txOutcome.alreadyHandled) {
      res.status(400).json({ success: false, error: 'Booking already cancelled or no longer cancellable' });
      return;
    }

    res.json({
      success: true,
      message:
        txOutcome.refundStatus === 'REFUND_FAILED'
          ? 'Booking cancelled, but refund failed and requires manual processing.'
          : 'Booking cancelled successfully',
      refundedAmount: txOutcome.refundedAmount,
      refundStatus: txOutcome.refundStatus,
      cancelReason: cancelReasonStr,
    });
  } catch (err) {
    console.error('[Booking/cancel]', err);
    res.status(500).json({ success: false, error: 'Failed to cancel booking' });
  }
}

export async function checkEligibility(req: AuthRequest, res: Response) {
  try {
    const memberId = req.memberId;
    if (!memberId) {
      res.status(403).json({ success: false, error: 'Member profile is required' });
      return;
    }
    const parsedSlotId = Number(req.body?.slotId);
    if (!Number.isInteger(parsedSlotId) || parsedSlotId <= 0) {
      res.status(400).json({ success: false, error: 'Valid slotId is required' });
      return;
    }
    const result = await engine.validate(memberId, parsedSlotId);
    res.json({ success: true, data: result });
  } catch {
    res.status(500).json({ success: false, error: 'Failed to check eligibility' });
  }
}

export async function checkin(req: AuthRequest, res: Response) {
  try {
    const policy = getGymPolicy();
    const canScan = hasAdminPermission(req)
      ? policy.checkinAllowedRoles.includes('ADMIN')
      : req.userRole === 'TRAINER'
      ? policy.checkinAllowedRoles.includes('TRAINER')
      : policy.checkinAllowedRoles.includes('MEMBER') && Boolean(req.memberId);
    if (!canScan) {
      res.status(403).json({
        success: false,
        error: 'Only authorized gym staff can scan entry passes.',
      });
      return;
    }

    const rawInput = req.body?.qrPayload ?? req.body?.qrToken;
    const parsed = parseAttendanceQrInput(rawInput);
    if (parsed.kind === 'MEMBERSHIP_RECEIPT') {
      res.status(400).json({ success: false, error: parsed.reason });
      return;
    }
    if (parsed.kind === 'INVALID') {
      res.status(400).json({ success: false, error: parsed.reason });
      return;
    }

    const now = new Date();
    const todayYmd = getLocalCalendarYmd(now);

    const txResult = await runWriteTransaction(prisma, async (tx) => {
      const booking = await tx.slotBooking.findFirst({
        where: { qrToken: parsed.qrToken },
        include: { member: true, slot: { include: { section: true } } },
      });

      if (!booking || booking.status !== 'CONFIRMED' || booking.checkedInAt !== null) {
        return { errorStatus: 404, error: 'Invalid or already used QR code' };
      }

      if (parsed.bookingId !== undefined && booking.id !== parsed.bookingId) {
        return { errorStatus: 400, error: 'QR pass bookingId does not match reservation' };
      }

      if (booking.slot.status === 'CANCELLED' || !booking.slot.section?.isActive) {
        return { errorStatus: 400, error: 'Slot or zone is cancelled/inactive' };
      }

      // D8: Validate gym-local date & check-in time window
      const slotYmd = normalizeSlotCalendarYmd(booking.slot.date);
      if (slotYmd !== todayYmd) {
        return {
          errorStatus: 400,
          error: `Entry pass is only valid on ${slotYmd}, not on ${todayYmd}.`,
        };
      }

      const slotStartMs = getSlotStartUtcMs(booking.slot.date, booking.slot.startTime);
      const slotEndMs = getSlotEndUtcMs(booking.slot.date, booking.slot.endTime);
      const windowOpenMs = slotStartMs - policy.checkinWindowMinutesBeforeStart * 60_000;
      const windowCloseMs = policy.allowCheckinUntilSessionEnd ? slotEndMs : slotStartMs;

      if (now.getTime() < windowOpenMs || now.getTime() >= windowCloseMs) {
        return {
          errorStatus: 400,
          error: `Check-in is only allowed from ${policy.checkinWindowMinutesBeforeStart} min before ${booking.slot.startTime} until ${booking.slot.endTime}.`,
        };
      }

      // Guarded atomic transition
      const updatedBookingCount = await tx.$executeRaw`
        UPDATE slot_bookings
        SET status = 'COMPLETED', checked_in_at = ${now}
        WHERE id = ${booking.id} AND status = 'CONFIRMED' AND checked_in_at IS NULL
      `;
      if (Number(updatedBookingCount) !== 1) {
        return { errorStatus: 404, error: 'Invalid or already used QR code' };
      }

      // Atomic occupancy increment
      await tx.$executeRaw`
        UPDATE gym_sections
        SET current_occupancy = current_occupancy + 1
        WHERE id = ${booking.slot.sectionId} AND is_active = 1
      `;

      const rewards = await recordCompletedVisitAndRewards(tx, {
        memberId: booking.memberId,
        sectionType: booking.slot.section.type,
        slotDate: booking.slot.date,
        startTime: booking.slot.startTime,
        endTime: booking.slot.endTime,
      });

      const refreshed = await tx.slotBooking.findUnique({
        where: { id: booking.id },
        include: { member: true, slot: { include: { section: true } } },
      });

      return { errorStatus: null, booking: refreshed, rewards };
    });

    if (txResult.errorStatus) {
      res.status(txResult.errorStatus).json({ success: false, error: txResult.error });
      return;
    }

    res.json({
      success: true,
      message: `Welcome, ${txResult.booking!.member.firstName}! Enjoy your workout.`,
      data: txResult.booking,
      rewards: txResult.rewards,
    });
  } catch (err) {
    console.error('[Booking/checkin]', err);
    res.status(500).json({ success: false, error: 'Check-in failed' });
  }
}

export async function checkoutVisit(req: AuthRequest, res: Response) {
  try {
    const policy = getGymPolicy();
    const canScan = hasAdminPermission(req)
      ? policy.checkinAllowedRoles.includes('ADMIN')
      : req.userRole === 'TRAINER'
      ? policy.checkinAllowedRoles.includes('TRAINER')
      : policy.checkinAllowedRoles.includes('MEMBER') && Boolean(req.memberId);
    if (!canScan) {
      res.status(403).json({
        success: false,
        error: 'Only authorized gym staff can record member exits.',
      });
      return;
    }

    const rawBookingId = req.params.id ?? req.body?.bookingId;
    const rawQr = req.body?.qrPayload ?? req.body?.qrToken;

    let parsedQrToken: string | null = null;
    if (rawQr) {
      const parsed = parseAttendanceQrInput(rawQr);
      if (parsed.kind !== 'ENTRY_PASS') {
        res.status(400).json({ success: false, error: parsed.reason });
        return;
      }
      parsedQrToken = parsed.qrToken;
    }

    const parsedId = rawBookingId !== undefined ? Number(rawBookingId) : undefined;
    if (parsedId === undefined && !parsedQrToken) {
      res.status(400).json({ success: false, error: 'bookingId or qrToken is required' });
      return;
    }

    const now = new Date();
    const txResult = await runWriteTransaction(prisma, async (tx) => {
      const locked = parsedId
        ? await tx.slotBooking.findUnique({
            where: { id: parsedId },
            include: { slot: { include: { section: true } }, member: true },
          })
        : await tx.slotBooking.findFirst({
            where: { qrToken: parsedQrToken! },
            include: { slot: { include: { section: true } }, member: true },
          });
      if (!locked) {
        return { errorStatus: 404, error: 'Booking not found' };
      }
      if (!locked.checkedInAt) {
        return { errorStatus: 400, error: 'Member has not checked in for this booking' };
      }
      if (locked.checkedOutAt) {
        return { errorStatus: 409, error: 'Member has already checked out of this session' };
      }

      const updated = await tx.$executeRaw`
        UPDATE slot_bookings
        SET checked_out_at = ${now}
        WHERE id = ${locked.id} AND checked_in_at IS NOT NULL AND checked_out_at IS NULL
      `;
      if (Number(updated) !== 1) {
        return { errorStatus: 409, error: 'Visit already checked out' };
      }

      await tx.$executeRaw`
        UPDATE gym_sections
        SET current_occupancy = MAX(0, current_occupancy - 1)
        WHERE id = ${locked.slot.sectionId} AND current_occupancy > 0
      `;

      const refreshedSection = await tx.gymSection.findUnique({
        where: { id: locked.slot.sectionId },
        select: { id: true, name: true, currentOccupancy: true, capacity: true },
      });

      return { errorStatus: null, bookingId: locked.id, section: refreshedSection };
    });

    if (txResult.errorStatus) {
      res.status(txResult.errorStatus).json({ success: false, error: txResult.error });
      return;
    }

    res.json({
      success: true,
      message: 'Exit recorded and occupancy updated.',
      data: { bookingId: txResult.bookingId, section: txResult.section },
    });
  } catch (err) {
    console.error('[Booking/checkoutVisit]', err);
    res.status(500).json({ success: false, error: 'Exit checkout failed' });
  }
}
