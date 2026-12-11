// ENGINE 2 — BOOKING RULE ENGINE
// Each rule is a separate class. Rules read their config from gym_rules table
// and apply membership tier benefits from the shared membershipBenefits config.

import { differenceInCalendarDays, endOfDay, endOfWeek, startOfDay, startOfWeek } from 'date-fns';
import prisma from '../config/database';
import {
  getMembershipBenefits,
  isZoneAllowedForTier,
  normalizeTier,
} from '../../../shared/dist/membershipBenefits';

export interface RuleContext {
  memberId: number;
  slotId: number;
  rules: Record<string, string>;
}

export interface RuleResult {
  passed: boolean;
  ruleName: string;
  reason?: string;
}

// ─── Base Rule ────────────────────────────────────────────────
abstract class BookingRule {
  abstract readonly name: string;
  abstract evaluate(ctx: RuleContext): Promise<RuleResult>;
}

// ─── Rule 1: Active Membership ────────────────────────────────
class ActiveMembershipRule extends BookingRule {
  readonly name = 'ActiveMembershipRule';

  async evaluate(ctx: RuleContext): Promise<RuleResult> {
    const membership = await prisma.membership.findFirst({
      where: { memberId: ctx.memberId, status: 'ACTIVE' },
    });
    if (!membership) {
      return { passed: false, ruleName: this.name, reason: 'You do not have an active membership. Please subscribe to a plan to book slots.' };
    }
    return { passed: true, ruleName: this.name };
  }
}

// ─── Rule 2: Membership Not Expired ──────────────────────────
class MembershipExpiryRule extends BookingRule {
  readonly name = 'MembershipExpiryRule';

  async evaluate(ctx: RuleContext): Promise<RuleResult> {
    const membership = await prisma.membership.findFirst({
      where: { memberId: ctx.memberId, status: 'ACTIVE' },
      orderBy: { endDate: 'desc' },
    });
    if (!membership) return { passed: true, ruleName: this.name }; // Rule 1 handles no membership

    const today = startOfDay(new Date());
    if (new Date(membership.endDate) < today) {
      return {
        passed: false, ruleName: this.name,
        reason: `Your membership expired on ${new Date(membership.endDate).toLocaleDateString('en-IN')}. Please renew to continue booking.`,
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
    const membership = await prisma.membership.findFirst({
      where: { memberId: ctx.memberId, status: 'ACTIVE' },
    });
    if (!membership) return { passed: true, ruleName: this.name };

    const dues = parseFloat(membership.outstandingDues.toString());
    if (dues > maxDues) {
      return {
        passed: false, ruleName: this.name,
        reason: `You have outstanding dues of ₹${dues.toFixed(2)}. Please clear all dues before booking a slot.`,
      };
    }
    return { passed: true, ruleName: this.name };
  }
}

// ─── Rule 4: Slot Has Capacity ────────────────────────────────
class SlotCapacityRule extends BookingRule {
  readonly name = 'SlotCapacityRule';

  async evaluate(ctx: RuleContext): Promise<RuleResult> {
    const slot = await prisma.gymSlot.findUnique({ where: { id: ctx.slotId } });
    if (!slot) {
      return { passed: false, ruleName: this.name, reason: 'The selected slot does not exist.' };
    }
    if (slot.status === 'CANCELLED') {
      return { passed: false, ruleName: this.name, reason: 'This slot has been cancelled.' };
    }
    if (slot.bookedCount >= slot.capacity) {
      return {
        passed: false, ruleName: this.name,
        reason: `This slot is fully booked (${slot.bookedCount}/${slot.capacity} spots taken). Please choose another slot.`,
      };
    }
    return { passed: true, ruleName: this.name };
  }
}

// ─── Rule 5: No Conflicting Booking ──────────────────────────
class ConflictingBookingRule extends BookingRule {
  readonly name = 'ConflictingBookingRule';

  async evaluate(ctx: RuleContext): Promise<RuleResult> {
    // Check exact same slot
    const duplicate = await prisma.slotBooking.findFirst({
      where: { memberId: ctx.memberId, slotId: ctx.slotId, status: { in: ['CONFIRMED', 'PENDING'] } },
    });
    if (duplicate) {
      return { passed: false, ruleName: this.name, reason: 'You have already booked this slot.' };
    }

    // Check time conflict (same date + overlapping time range)
    const targetSlot = await prisma.gymSlot.findUnique({ where: { id: ctx.slotId } });
    if (!targetSlot) return { passed: true, ruleName: this.name };

    const conflict = await prisma.slotBooking.findFirst({
      where: {
        memberId: ctx.memberId,
        status: { in: ['CONFIRMED', 'PENDING'] },
        slot: {
          date: targetSlot.date,
          startTime: targetSlot.startTime,
        },
      },
    });
    if (conflict) {
      return {
        passed: false, ruleName: this.name,
        reason: `You already have a booking at ${targetSlot.startTime} on ${new Date(targetSlot.date).toLocaleDateString('en-IN')}. Cancel it first to book this slot.`,
      };
    }
    return { passed: true, ruleName: this.name };
  }
}

// ─── Rule 6: Zone Access by Plan ─────────────────────────────
class ZoneAccessRule extends BookingRule {
  readonly name = 'ZoneAccessRule';

  async evaluate(ctx: RuleContext): Promise<RuleResult> {
    const [membership, slot] = await Promise.all([
      prisma.membership.findFirst({ where: { memberId: ctx.memberId, status: 'ACTIVE' }, orderBy: { endDate: 'desc' } }),
      prisma.gymSlot.findUnique({ where: { id: ctx.slotId }, include: { section: true } }),
    ]);

    if (!membership || !slot || !slot.section) return { passed: true, ruleName: this.name };

    if (!isZoneAllowedForTier(membership.tier, slot.section)) {
      const tier = normalizeTier(membership.tier) || String(membership.tier).toUpperCase();
      const reason =
        tier === 'BASIC'
          ? 'Your BASIC plan includes Cardio Zone only. Upgrade to book this zone.'
          : `Your ${tier} plan does not include ${slot.section.name}. Upgrade to book this zone.`;
      return { passed: false, ruleName: this.name, reason };
    }
    return { passed: true, ruleName: this.name };
  }
}

// ─── Rule 7: Advance Booking Window ──────────────────────────
class AdvanceBookingWindowRule extends BookingRule {
  readonly name = 'AdvanceBookingWindowRule';

  async evaluate(ctx: RuleContext): Promise<RuleResult> {
    const [membership, slot] = await Promise.all([
      prisma.membership.findFirst({ where: { memberId: ctx.memberId, status: 'ACTIVE' }, orderBy: { endDate: 'desc' } }),
      prisma.gymSlot.findUnique({ where: { id: ctx.slotId } }),
    ]);

    if (!membership || !slot) return { passed: true, ruleName: this.name };

    const parsedGlobal = parseInt(ctx.rules['BOOKING_ADVANCE_DAYS'] ?? '7', 10);
    const globalAdvanceDays = Number.isFinite(parsedGlobal) && parsedGlobal > 0 ? parsedGlobal : 7;
    const benefits = getMembershipBenefits(membership.tier);
    const allowedAdvanceDays = Math.max(globalAdvanceDays, benefits?.advanceBookingDays ?? 7);

    const today = startOfDay(new Date());
    const slotDay = startOfDay(new Date(slot.date));
    const diffDays = differenceInCalendarDays(slotDay, today);

    if (diffDays < 0) {
      return { passed: false, ruleName: this.name, reason: 'Cannot book a slot in the past.' };
    }

    if (diffDays > allowedAdvanceDays) {
      const tier = benefits?.tier ?? String(membership.tier).toUpperCase();
      return {
        passed: false,
        ruleName: this.name,
        reason: `Your ${tier} plan allows booking up to ${allowedAdvanceDays} days in advance.`,
      };
    }

    return { passed: true, ruleName: this.name };
  }
}

// ─── Rule 8: Global Daily Booking Limit ──────────────────────
class DailyBookingLimitRule extends BookingRule {
  readonly name = 'DailyBookingLimitRule';

  async evaluate(ctx: RuleContext): Promise<RuleResult> {
    const parsedMax = parseInt(ctx.rules['MAX_BOOKINGS_PER_DAY'] ?? '3', 10);
    if (!Number.isFinite(parsedMax) || parsedMax <= 0) return { passed: true, ruleName: this.name };

    const slot = await prisma.gymSlot.findUnique({ where: { id: ctx.slotId } });
    if (!slot) return { passed: true, ruleName: this.name };

    const dayStart = startOfDay(new Date(slot.date));
    const dayEnd = endOfDay(new Date(slot.date));

    const dailyCount = await prisma.slotBooking.count({
      where: {
        memberId: ctx.memberId,
        status: { in: ['CONFIRMED', 'PENDING', 'COMPLETED'] },
        slot: { date: { gte: dayStart, lte: dayEnd } },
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

// ─── Rule 9: Plan Weekly Booking Limit ───────────────────────
class WeeklyBookingLimitRule extends BookingRule {
  readonly name = 'WeeklyBookingLimitRule';

  async evaluate(ctx: RuleContext): Promise<RuleResult> {
    const [membership, slot] = await Promise.all([
      prisma.membership.findFirst({ where: { memberId: ctx.memberId, status: 'ACTIVE' }, orderBy: { endDate: 'desc' } }),
      prisma.gymSlot.findUnique({ where: { id: ctx.slotId } }),
    ]);

    if (!membership || !slot) return { passed: true, ruleName: this.name };

    const benefits = getMembershipBenefits(membership.tier);
    if (!benefits || benefits.includedBookingsPerWeek === 'unlimited') {
      return { passed: true, ruleName: this.name };
    }

    const weekStart = startOfWeek(new Date(slot.date), { weekStartsOn: 1 });
    const weekEnd = endOfWeek(new Date(slot.date), { weekStartsOn: 1 });

    const weeklyCount = await prisma.slotBooking.count({
      where: {
        memberId: ctx.memberId,
        status: { in: ['CONFIRMED', 'PENDING', 'COMPLETED'] },
        slot: { date: { gte: weekStart, lte: weekEnd } },
      },
    });

    if (weeklyCount >= benefits.includedBookingsPerWeek) {
      return {
        passed: false,
        ruleName: this.name,
        reason: `You have used all ${benefits.includedBookingsPerWeek} bookings included in your ${benefits.tier} plan this week. Your allowance resets on Monday, or upgrade your plan.`,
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

  async validate(memberId: number, slotId: number): Promise<{ eligible: boolean; failedRule?: string; reason?: string }> {
    // Load all active rules from DB
    const dbRules = await prisma.gymRule.findMany({ where: { isActive: true } });
    const rulesMap = Object.fromEntries(dbRules.map((r) => [r.ruleKey, r.ruleValue]));

    const ctx: RuleContext = { memberId, slotId, rules: rulesMap };

    for (const rule of this.rules) {
      const result = await rule.evaluate(ctx);
      if (!result.passed) {
        return { eligible: false, failedRule: result.ruleName, reason: result.reason };
      }
    }
    return { eligible: true };
  }
}
