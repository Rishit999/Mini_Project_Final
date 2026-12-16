// ENGINE 2 — BOOKING RULE ENGINE
// Evaluates booking eligibility using configurable gym_rules, shared membershipBenefits,
// gym-timezone wall-clock intervals, and centralized business policy.

import { Prisma } from '@prisma/client';
import prisma from '../config/database';
import {
  getMembershipBenefits,
  isZoneAllowedForTier,
  normalizeTier,
} from '../../../shared/dist/membershipBenefits';
import { getGymPolicy } from '../../../shared/dist/policyConfig';
import {
  diffCalendarDaysYmd,
  getLocalCalendarYmd,
  getUtcWeekBoundsForYmd,
  hasSlotStarted,
  intervalsOverlap,
  normalizeSlotCalendarYmd,
  parseTimeHmToMinutes,
  parseToUtcMidnight,
} from '../utils/slotDate';
import {
  getMemberActiveMembershipState,
  resolveTierWeeklyLimitFromRules,
} from '../utils/membershipBenefits.service';

export type PrismaDbClient = Prisma.TransactionClient | typeof prisma;

export interface RuleContext {
  db: PrismaDbClient;
  memberId: number;
  slotId: number;
  rules: Record<string, string>;
  now: Date;
}

export interface RuleResult {
  passed: boolean;
  ruleName: string;
  reason?: string;
}

function resolveCoverageYmd(slotDate: Date | string, now: Date): string {
  const policy = getGymPolicy();
  if (policy.coverageEvaluationDate === 'SESSION_DATE') {
    return normalizeSlotCalendarYmd(slotDate);
  }
  return getLocalCalendarYmd(now);
}

async function resolveSlotAndMembership(ctx: RuleContext) {
  const slot = await ctx.db.gymSlot.findUnique({
    where: { id: ctx.slotId },
    include: { section: true },
  });
  const evalYmd = slot
    ? resolveCoverageYmd(slot.date, ctx.now)
    : getLocalCalendarYmd(ctx.now);
  const memState = await getMemberActiveMembershipState(ctx.memberId, evalYmd, ctx.db);
  return { slot, memState, evalYmd };
}

function parseMinutesSafe(timeHm: string | undefined, fallbackMinutes: number): number {
  if (!timeHm) return fallbackMinutes;
  try {
    return parseTimeHmToMinutes(timeHm);
  } catch {
    return fallbackMinutes;
  }
}

// ─── Base Rule ────────────────────────────────────────────────
abstract class BookingRule {
  abstract readonly name: string;
  abstract evaluate(ctx: RuleContext): Promise<RuleResult>;
}

// ─── Rule 1: Active Membership / Suspension / Pay-As-You-Go ──
class ActiveMembershipRule extends BookingRule {
  readonly name = 'ActiveMembershipRule';

  async evaluate(ctx: RuleContext): Promise<RuleResult> {
    const policy = getGymPolicy();
    const { memState } = await resolveSlotAndMembership(ctx);

    if (policy.blockSuspendedMembershipBookings && memState.isSuspended) {
      return {
        passed: false,
        ruleName: this.name,
        reason: 'Your membership is currently suspended. Please contact gym administration.',
      };
    }

    if (!policy.allowPayAsYouGoForNoOrExpiredPlan && !memState.hasActiveMembership) {
      return {
        passed: false,
        ruleName: this.name,
        reason: 'An active membership plan is required to book a slot.',
      };
    }

    return { passed: true, ruleName: this.name };
  }
}

// ─── Rule 2: Membership Not Expired (non-blocking when pay-as-you-go enabled) ──
class MembershipExpiryRule extends BookingRule {
  readonly name = 'MembershipExpiryRule';

  async evaluate(ctx: RuleContext): Promise<RuleResult> {
    const policy = getGymPolicy();
    if (policy.allowPayAsYouGoForNoOrExpiredPlan) {
      return { passed: true, ruleName: this.name };
    }
    const { memState } = await resolveSlotAndMembership(ctx);
    if (memState.isExpired) {
      return {
        passed: false,
        ruleName: this.name,
        reason: 'Your membership has expired. Renew your plan to book a slot.',
      };
    }
    return { passed: true, ruleName: this.name };
  }
}

// ─── Rule 3: No Outstanding Dues ─────────────────────────────
class OutstandingDuesRule extends BookingRule {
  readonly name = 'OutstandingDuesRule';

  async evaluate(ctx: RuleContext): Promise<RuleResult> {
    const maxDues = parseFloat(ctx.rules['MAX_OUTSTANDING_DUES'] ?? '0');
    const membership = await ctx.db.membership.findFirst({
      where: { memberId: ctx.memberId, status: { in: ['ACTIVE', 'SUSPENDED'] } },
      orderBy: { endDate: 'desc' },
    });
    if (!membership) return { passed: true, ruleName: this.name };

    const dues = parseFloat(membership.outstandingDues.toString());
    if (dues > maxDues) {
      return {
        passed: false,
        ruleName: this.name,
        reason: `You have outstanding dues of ₹${dues.toFixed(2)}. Please clear all dues before booking a slot.`,
      };
    }
    return { passed: true, ruleName: this.name };
  }
}

// ─── Rule 4: Slot & Section Active and Has Capacity ───────────
class SlotCapacityRule extends BookingRule {
  readonly name = 'SlotCapacityRule';

  async evaluate(ctx: RuleContext): Promise<RuleResult> {
    const slot = await ctx.db.gymSlot.findUnique({
      where: { id: ctx.slotId },
      include: { section: true },
    });
    if (!slot) {
      return { passed: false, ruleName: this.name, reason: 'The selected slot does not exist.' };
    }
    if (!slot.section || !slot.section.isActive) {
      return { passed: false, ruleName: this.name, reason: 'This gym zone is currently closed or inactive.' };
    }
    if (slot.status === 'CANCELLED') {
      return { passed: false, ruleName: this.name, reason: 'This slot has been cancelled.' };
    }
    if (slot.capacity <= 0 || slot.bookedCount >= slot.capacity) {
      return {
        passed: false,
        ruleName: this.name,
        reason: `This slot is fully booked (${slot.bookedCount}/${slot.capacity} spots taken). Please choose another slot.`,
      };
    }
    return { passed: true, ruleName: this.name };
  }
}

// ─── Rule 5: No Duplicate or Overlapping Booking ─────────────
class ConflictingBookingRule extends BookingRule {
  readonly name = 'ConflictingBookingRule';

  async evaluate(ctx: RuleContext): Promise<RuleResult> {
    const policy = getGymPolicy();

    // Check exact same slot active/completed booking
    const duplicate = await ctx.db.slotBooking.findFirst({
      where: {
        memberId: ctx.memberId,
        slotId: ctx.slotId,
        status: { in: ['CONFIRMED', 'PENDING', 'COMPLETED'] },
      },
    });
    if (duplicate) {
      return { passed: false, ruleName: this.name, reason: 'You have already booked this slot.' };
    }

    if (!policy.allowRebookCancelledSlot) {
      const cancelledPrior = await ctx.db.slotBooking.findFirst({
        where: {
          memberId: ctx.memberId,
          slotId: ctx.slotId,
          status: 'CANCELLED',
        },
      });
      if (cancelledPrior) {
        return {
          passed: false,
          ruleName: this.name,
          reason: 'Rebooking a cancelled slot is not allowed under current gym policy.',
        };
      }
    }

    const targetSlot = await ctx.db.gymSlot.findUnique({ where: { id: ctx.slotId } });
    if (!targetSlot) return { passed: true, ruleName: this.name };

    const targetStartMin = parseMinutesSafe(targetSlot.startTime, 0);
    const targetEndMin = parseMinutesSafe(targetSlot.endTime, targetStartMin + 60);

    const sameDayBookings = await ctx.db.slotBooking.findMany({
      where: {
        memberId: ctx.memberId,
        status: { in: ['CONFIRMED', 'PENDING'] },
        slot: {
          date: targetSlot.date,
        },
      },
      include: {
        slot: {
          select: { startTime: true, endTime: true, date: true },
        },
      },
    });

    const conflict = sameDayBookings.find((b) => {
      const exStartMin = parseMinutesSafe(b.slot?.startTime, targetStartMin);
      const exEndMin = parseMinutesSafe(b.slot?.endTime, exStartMin + 60);
      return intervalsOverlap(targetStartMin, targetEndMin, exStartMin, exEndMin);
    });

    if (conflict) {
      const slotYmd = normalizeSlotCalendarYmd(targetSlot.date);
      return {
        passed: false,
        ruleName: this.name,
        reason: `You already have an overlapping booking (${conflict.slot.startTime}–${conflict.slot.endTime}) on ${slotYmd}. Cancel it first to book this slot.`,
      };
    }

    return { passed: true, ruleName: this.name };
  }
}

// ─── Rule 6: Zone Access by Plan (pay-as-you-go allows all zones) ──
class ZoneAccessRule extends BookingRule {
  readonly name = 'ZoneAccessRule';

  async evaluate(ctx: RuleContext): Promise<RuleResult> {
    const { slot, memState } = await resolveSlotAndMembership(ctx);
    if (!memState.hasActiveMembership || !memState.membership || !slot || !slot.section) {
      return { passed: true, ruleName: this.name };
    }

    if (!isZoneAllowedForTier(memState.membership.tier, slot.section)) {
      const tier =
        normalizeTier(memState.membership.tier) || String(memState.membership.tier).toUpperCase();
      const reason =
        tier === 'BASIC'
          ? 'Your BASIC plan includes Cardio Zone only. Upgrade to book this zone.'
          : `Your ${tier} plan does not include ${slot.section.name}. Upgrade to book this zone.`;
      return { passed: false, ruleName: this.name, reason };
    }
    return { passed: true, ruleName: this.name };
  }
}

// ─── Rule 7: Advance Booking Window & Past/Started Session Guard ────
class AdvanceBookingWindowRule extends BookingRule {
  readonly name = 'AdvanceBookingWindowRule';

  async evaluate(ctx: RuleContext): Promise<RuleResult> {
    const { slot, memState } = await resolveSlotAndMembership(ctx);
    if (!slot) return { passed: true, ruleName: this.name };

    const parsedGlobal = parseInt(ctx.rules['BOOKING_ADVANCE_DAYS'] ?? '7', 10);
    const globalAdvanceDays = Number.isFinite(parsedGlobal) && parsedGlobal > 0 ? parsedGlobal : 7;
    const benefits =
      memState.hasActiveMembership && memState.membership
        ? getMembershipBenefits(memState.membership.tier)
        : null;
    const allowedAdvanceDays = benefits
      ? Math.max(globalAdvanceDays, benefits.advanceBookingDays)
      : globalAdvanceDays;

    const todayYmd = getLocalCalendarYmd(ctx.now);
    const slotYmd = normalizeSlotCalendarYmd(slot.date);
    const diffDays = diffCalendarDaysYmd(slotYmd, todayYmd);

    if (diffDays < 0) {
      return { passed: false, ruleName: this.name, reason: 'Cannot book a slot in the past.' };
    }

    if (diffDays === 0 && hasSlotStarted(slotYmd, slot.startTime, ctx.now)) {
      return {
        passed: false,
        ruleName: this.name,
        reason: 'This session has already started or passed.',
      };
    }

    if (diffDays > allowedAdvanceDays) {
      if (benefits) {
        return {
          passed: false,
          ruleName: this.name,
          reason: `Your ${benefits.tier} plan allows booking up to ${allowedAdvanceDays} days in advance.`,
        };
      }
      return {
        passed: false,
        ruleName: this.name,
        reason: `Slots can only be booked up to ${allowedAdvanceDays} days in advance.`,
      };
    }

    return { passed: true, ruleName: this.name };
  }
}

// ─── Rule 8: Global Daily Booking Limit ──────────────────────
class DailyBookingLimitRule extends BookingRule {
  readonly name = 'DailyBookingLimitRule';

  async evaluate(ctx: RuleContext): Promise<RuleResult> {
    const policy = getGymPolicy();
    const parsedMax = parseInt(ctx.rules['MAX_BOOKINGS_PER_DAY'] ?? '3', 10);
    if (!Number.isFinite(parsedMax) || parsedMax <= 0) return { passed: true, ruleName: this.name };

    const { slot, memState } = await resolveSlotAndMembership(ctx);
    if (!slot) return { passed: true, ruleName: this.name };

    if (!policy.vipSubjectToDailyLimit && memState.hasActiveMembership) {
      const tier = normalizeTier(memState.membership?.tier);
      if (tier === 'VIP') {
        return { passed: true, ruleName: this.name };
      }
    }

    const slotYmd = normalizeSlotCalendarYmd(slot.date);
    const slotUtcDate = parseToUtcMidnight(slotYmd);

    const dailyCount = await ctx.db.slotBooking.count({
      where: {
        memberId: ctx.memberId,
        status: { in: ['CONFIRMED', 'PENDING', 'COMPLETED'] },
        slot: { date: slotUtcDate },
      },
    });

    if (dailyCount >= parsedMax) {
      return {
        passed: false,
        ruleName: this.name,
        reason: `Daily booking limit reached (${parsedMax} bookings per day).`,
      };
    }

    return { passed: true, ruleName: this.name };
  }
}

// ─── Rule 9: Plan / Global Weekly Booking Limit ──────────────
class WeeklyBookingLimitRule extends BookingRule {
  readonly name = 'WeeklyBookingLimitRule';

  async evaluate(ctx: RuleContext): Promise<RuleResult> {
    const { slot, memState } = await resolveSlotAndMembership(ctx);
    if (!slot) return { passed: true, ruleName: this.name };

    const benefits =
      memState.hasActiveMembership && memState.membership
        ? getMembershipBenefits(memState.membership.tier)
        : null;

    const effectivePlanLimit = benefits
      ? resolveTierWeeklyLimitFromRules(benefits.tier, ctx.rules)
      : null;

    if (effectivePlanLimit === 'unlimited') {
      return { passed: true, ruleName: this.name };
    }

    const slotYmd = normalizeSlotCalendarYmd(slot.date);
    const { weekStart, weekEnd } = getUtcWeekBoundsForYmd(slotYmd);

    const weeklyCount = await ctx.db.slotBooking.count({
      where: {
        memberId: ctx.memberId,
        status: { in: ['CONFIRMED', 'PENDING', 'COMPLETED'] },
        slot: { date: { gte: weekStart, lte: weekEnd } },
      },
    });

    if (benefits && typeof effectivePlanLimit === 'number') {
      if (weeklyCount >= effectivePlanLimit) {
        return {
          passed: false,
          ruleName: this.name,
          reason: `You have used all ${effectivePlanLimit} bookings included in your ${benefits.tier} plan this week. Your allowance resets on Monday, or upgrade your plan.`,
        };
      }
      return { passed: true, ruleName: this.name };
    }

    const parsedGlobalMax = parseInt(ctx.rules['MAX_BOOKINGS_PER_WEEK'] ?? '10', 10);
    if (Number.isFinite(parsedGlobalMax) && parsedGlobalMax > 0 && weeklyCount >= parsedGlobalMax) {
      return {
        passed: false,
        ruleName: this.name,
        reason: `Weekly booking limit reached (${parsedGlobalMax} bookings per week).`,
      };
    }

    return { passed: true, ruleName: this.name };
  }
}

// ─── Rule Engine Orchestrator ─────────────────────────────────
export class BookingRuleEngine {
  private rules: BookingRule[] = [
    new ActiveMembershipRule(),
    new MembershipExpiryRule(),
    new OutstandingDuesRule(),
    new SlotCapacityRule(),
    new ConflictingBookingRule(),
    new ZoneAccessRule(),
    new AdvanceBookingWindowRule(),
    new DailyBookingLimitRule(),
    new WeeklyBookingLimitRule(),
  ];

  async validate(
    memberId: number,
    slotId: number,
    now: Date = new Date()
  ): Promise<{ eligible: boolean; failedRule?: string; reason?: string }> {
    return this.validateWithDb(prisma, memberId, slotId, now);
  }

  async validateWithDb(
    db: PrismaDbClient,
    memberId: number,
    slotId: number,
    now: Date = new Date()
  ): Promise<{ eligible: boolean; failedRule?: string; reason?: string }> {
    const dbRules = await db.gymRule.findMany({ where: { isActive: true } });
    const rulesMap = Object.fromEntries(dbRules.map((r) => [r.ruleKey, r.ruleValue]));

    const ctx: RuleContext = { db, memberId, slotId, rules: rulesMap, now };

    for (const rule of this.rules) {
      const result = await rule.evaluate(ctx);
      if (!result.passed) {
        return { eligible: false, failedRule: result.ruleName, reason: result.reason };
      }
    }
    return { eligible: true };
  }
}
