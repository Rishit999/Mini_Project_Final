import { endOfMonth, startOfMonth } from 'date-fns';
import prisma from '../config/database';
import {
  BenefitLimit,
  BOOKING_WINDOW_DAYS,
  getMembershipBenefits,
  getRemainingBenefit,
  MembershipBenefitConfig,
  MembershipTierKey,
} from '../../../shared/dist/membershipBenefits';
import {
  diffCalendarDaysYmd,
  getLocalCalendarYmd,
  getUtcWeekBoundsForYmd,
  normalizeSlotCalendarYmd,
} from './slotDate';

export interface MemberBenefitsSummary {
  tier: MembershipTierKey | null;
  hasActiveMembership: boolean;
  isExpired: boolean;
  benefits: MembershipBenefitConfig | null;
  effectiveAdvanceDays: number;
  weeklyBookingsUsed: number;
  weeklyBookingsLimit: BenefitLimit;
  weeklyBookingsRemaining: BenefitLimit;
  freeTrainerUsedThisMonth: number;
  freeTrainerLimitPerMonth: BenefitLimit;
  freeTrainerRemainingThisMonth: BenefitLimit;
  guestPassesUsedThisMonth: number;
  guestPassesLimitPerMonth: BenefitLimit;
  guestPassesRemainingThisMonth: BenefitLimit;
}

export async function getMemberActiveMembershipState(memberId: number) {
  const membership = await prisma.membership.findFirst({
    where: { memberId, status: 'ACTIVE' },
    orderBy: { endDate: 'desc' },
  });

  if (!membership) {
    return { membership: null, isExpired: false, hasActiveMembership: false };
  }

  const todayYmd = getLocalCalendarYmd();
  const endYmd = normalizeSlotCalendarYmd(membership.endDate);
  const isExpired = diffCalendarDaysYmd(endYmd, todayYmd) < 0;

  return {
    membership,
    isExpired,
    hasActiveMembership: !isExpired,
  };
}

export async function getWeeklyBookingCount(memberId: number, referenceDate = new Date()): Promise<number> {
  const refYmd = getLocalCalendarYmd(referenceDate);
  const { weekStart, weekEnd } = getUtcWeekBoundsForYmd(refYmd);

  return prisma.slotBooking.count({
    where: {
      memberId,
      status: { in: ['CONFIRMED', 'PENDING', 'COMPLETED'] },
      slot: {
        date: {
          gte: weekStart,
          lte: weekEnd,
        },
      },
    },
  });
}

export async function getMonthlyFreeTrainerSessionsUsed(memberId: number, referenceDate = new Date()): Promise<number> {
  const monthStart = startOfMonth(referenceDate);
  const monthEnd = endOfMonth(referenceDate);

  return prisma.slotBooking.count({
    where: {
      memberId,
      status: { in: ['CONFIRMED', 'PENDING', 'COMPLETED'] },
      freeTrainerSessionUsed: true,
      bookedAt: {
        gte: monthStart,
        lte: monthEnd,
      },
    },
  });
}

export async function getEffectiveAdvanceDays(tier?: string | null): Promise<number> {
  const advanceRule = await prisma.gymRule.findFirst({
    where: { ruleKey: 'BOOKING_ADVANCE_DAYS', isActive: true },
  });
  const parsed = advanceRule ? parseInt(advanceRule.ruleValue, 10) : BOOKING_WINDOW_DAYS;
  const globalAdvanceDays = Math.min(
    BOOKING_WINDOW_DAYS,
    Number.isFinite(parsed) && parsed > 0 ? parsed : BOOKING_WINDOW_DAYS
  );
  const benefits = getMembershipBenefits(tier);
  return Math.min(
    BOOKING_WINDOW_DAYS,
    benefits ? Math.max(globalAdvanceDays, benefits.advanceBookingDays) : globalAdvanceDays
  );
}

export async function getMemberBenefitsSummary(memberId: number): Promise<MemberBenefitsSummary> {
  const now = new Date();
  const { membership, isExpired, hasActiveMembership } = await getMemberActiveMembershipState(memberId);
  const benefits = hasActiveMembership && membership ? getMembershipBenefits(membership.tier) : null;

  const [weeklyBookingsUsed, freeTrainerUsedThisMonth, effectiveAdvanceDays] = await Promise.all([
    getWeeklyBookingCount(memberId, now),
    getMonthlyFreeTrainerSessionsUsed(memberId, now),
    getEffectiveAdvanceDays(benefits?.tier ?? null),
  ]);

  const weeklyLimit: BenefitLimit = benefits ? benefits.includedBookingsPerWeek : 0;
  const trainerLimit: BenefitLimit = benefits ? benefits.freeTrainerSessionsPerMonth : 0;
  const guestLimit: BenefitLimit = benefits ? (benefits.tier === 'VIP' ? 'unlimited' : benefits.tier === 'PREMIUM' ? 2 : 0) : 0;
  const guestPassesUsedThisMonth = 0;

  return {
    tier: benefits?.tier ?? null,
    hasActiveMembership,
    isExpired,
    benefits,
    effectiveAdvanceDays,
    weeklyBookingsUsed,
    weeklyBookingsLimit: weeklyLimit,
    weeklyBookingsRemaining: benefits ? getRemainingBenefit(weeklyLimit, weeklyBookingsUsed) : 0,
    freeTrainerUsedThisMonth,
    freeTrainerLimitPerMonth: trainerLimit,
    freeTrainerRemainingThisMonth: benefits ? getRemainingBenefit(trainerLimit, freeTrainerUsedThisMonth) : 0,
    guestPassesUsedThisMonth,
    guestPassesLimitPerMonth: guestLimit,
    guestPassesRemainingThisMonth: benefits ? getRemainingBenefit(guestLimit, guestPassesUsedThisMonth) : 0,
  };
}
