import prisma from '../config/database';
import {
  BenefitLimit,
  getMembershipBenefits,
  getRemainingBenefit,
  MembershipBenefitConfig,
  MembershipTierKey,
  normalizeTier,
} from '../../../shared/dist/membershipBenefits';
import { getGymPolicy } from '../../../shared/dist/policyConfig';
import {
  diffCalendarDaysYmd,
  getGymMonthRangeUtc,
  getGymNow,
  getLocalCalendarYmd,
  getUtcMonthBoundsForYmd,
  getUtcWeekBoundsForYmd,
  normalizeSlotCalendarYmd,
} from './slotDate';

export interface MemberBenefitsSummary {
  tier: MembershipTierKey | null;
  hasActiveMembership: boolean;
  isExpired: boolean;
  isSuspended: boolean;
  benefits: MembershipBenefitConfig | null;
  effectiveAdvanceDays: number;
  weeklyBookingsUsed: number;
  weeklyBookingsLimit: BenefitLimit;
  weeklyBookingsRemaining: BenefitLimit;
  freeTrainerUsedThisMonth: number;
  freeTrainerLimitPerMonth: BenefitLimit;
  freeTrainerRemainingThisMonth: BenefitLimit;
  trainerCreditPeriodLabel: string;
  guestPassesTracked: boolean;
  guestPassesUsedThisMonth: number;
  guestPassesLimitPerMonth: BenefitLimit;
  guestPassesRemainingThisMonth: BenefitLimit;
}

type DbClient = Pick<typeof prisma, 'membership' | 'slotBooking' | 'gymRule'>;

export function resolveTierWeeklyLimitFromRules(
  tier: MembershipTierKey,
  rulesMap: Record<string, string>
): BenefitLimit {
  const ruleKey = `${tier}_MAX_BOOKINGS_PER_WEEK`;
  const raw = rulesMap[ruleKey];
  if (raw !== undefined) {
    const parsed = parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      if (parsed >= 999) return 'unlimited';
      return parsed;
    }
  }
  const fallback = getMembershipBenefits(tier);
  return fallback ? fallback.includedBookingsPerWeek : 0;
}

export async function getMemberActiveMembershipState(
  memberId: number,
  referenceYmd?: string,
  db: DbClient = prisma
) {
  const targetYmd = referenceYmd || getLocalCalendarYmd();

  const [activeCandidate, suspendedCandidate] = await Promise.all([
    db.membership.findFirst({
      where: { memberId, status: 'ACTIVE' },
      orderBy: { endDate: 'desc' },
    }),
    db.membership.findFirst({
      where: { memberId, status: 'SUSPENDED' },
      orderBy: { endDate: 'desc' },
    }),
  ]);

  if (!activeCandidate) {
    const isSuspended = Boolean(
      suspendedCandidate &&
        diffCalendarDaysYmd(normalizeSlotCalendarYmd(suspendedCandidate.endDate), targetYmd) >= 0
    );
    return {
      membership: null,
      suspendedMembership: isSuspended ? suspendedCandidate : null,
      isSuspended,
      isExpired: false,
      isFutureStart: false,
      hasActiveMembership: false,
    };
  }

  const startYmd = activeCandidate.startDate ? normalizeSlotCalendarYmd(activeCandidate.startDate) : targetYmd;
  const endYmd = normalizeSlotCalendarYmd(activeCandidate.endDate);
  const isFutureStart = activeCandidate.startDate ? diffCalendarDaysYmd(targetYmd, startYmd) < 0 : false;
  const isExpired = diffCalendarDaysYmd(endYmd, targetYmd) < 0;
  const isEffective = !isFutureStart && !isExpired;

  return {
    membership: activeCandidate,
    suspendedMembership: null,
    isSuspended: false,
    isExpired,
    isFutureStart,
    hasActiveMembership: isEffective,
  };
}

export async function getWeeklyBookingCount(
  memberId: number,
  referenceDateOrYmd: Date | string = new Date(),
  db: DbClient = prisma
): Promise<number> {
  const refYmd =
    typeof referenceDateOrYmd === 'string'
      ? referenceDateOrYmd
      : getLocalCalendarYmd(referenceDateOrYmd);
  const { weekStart, weekEnd } = getUtcWeekBoundsForYmd(refYmd);

  return db.slotBooking.count({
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

export async function getMonthlyFreeTrainerSessionsUsed(
  memberId: number,
  referenceDateOrYmd: Date | string = new Date(),
  db: DbClient = prisma
): Promise<number> {
  const policy = getGymPolicy();
  const refYmd =
    typeof referenceDateOrYmd === 'string'
      ? referenceDateOrYmd
      : getLocalCalendarYmd(referenceDateOrYmd);

  if (policy.trainerCreditPeriodBy === 'SESSION_DATE') {
    const { monthStart, monthEnd } = getUtcMonthBoundsForYmd(refYmd);
    return db.slotBooking.count({
      where: {
        memberId,
        status: { in: ['CONFIRMED', 'PENDING', 'COMPLETED'] },
        freeTrainerSessionUsed: true,
        slot: {
          date: {
            gte: monthStart,
            lte: monthEnd,
          },
        },
      },
    });
  }

  const parts =
    typeof referenceDateOrYmd === 'string'
      ? { year: Number(refYmd.slice(0, 4)), month: Number(refYmd.slice(5, 7)) }
      : getGymNow(referenceDateOrYmd);
  const { start, endExclusive } = getGymMonthRangeUtc(parts.year, parts.month);

  return db.slotBooking.count({
    where: {
      memberId,
      status: { in: ['CONFIRMED', 'PENDING', 'COMPLETED'] },
      freeTrainerSessionUsed: true,
      bookedAt: {
        gte: start,
        lt: endExclusive,
      },
    },
  });
}

export async function getEffectiveAdvanceDays(
  tier?: string | null,
  db: DbClient = prisma
): Promise<number> {
  const advanceRule = await db.gymRule.findFirst({
    where: { ruleKey: 'BOOKING_ADVANCE_DAYS', isActive: true },
  });
  const parsed = advanceRule ? parseInt(advanceRule.ruleValue, 10) : 7;
  const globalAdvanceDays = Number.isFinite(parsed) && parsed > 0 ? parsed : 7;
  const benefits = getMembershipBenefits(tier);
  return benefits ? Math.max(globalAdvanceDays, benefits.advanceBookingDays) : globalAdvanceDays;
}

export async function getMemberBenefitsSummary(
  memberId: number,
  referenceDateOrYmd?: Date | string
): Promise<MemberBenefitsSummary> {
  const policy = getGymPolicy();
  const refYmd =
    typeof referenceDateOrYmd === 'string'
      ? referenceDateOrYmd
      : getLocalCalendarYmd(referenceDateOrYmd ?? new Date());

  const { membership, isExpired, isSuspended, hasActiveMembership } =
    await getMemberActiveMembershipState(memberId, refYmd);

  const baseBenefits = hasActiveMembership && membership ? getMembershipBenefits(membership.tier) : null;
  const tierKey = baseBenefits?.tier ?? normalizeTier(membership?.tier) ?? null;

  const [weeklyBookingsUsed, freeTrainerUsedThisMonth, effectiveAdvanceDays, activeRules] =
    await Promise.all([
      getWeeklyBookingCount(memberId, refYmd),
      getMonthlyFreeTrainerSessionsUsed(memberId, refYmd),
      getEffectiveAdvanceDays(baseBenefits?.tier ?? null),
      prisma.gymRule.findMany({ where: { isActive: true } }),
    ]);

  const rulesMap = Object.fromEntries(activeRules.map((r) => [r.ruleKey, r.ruleValue]));
  const effectiveWeeklyLimit: BenefitLimit =
    baseBenefits && tierKey
      ? resolveTierWeeklyLimitFromRules(baseBenefits.tier, rulesMap)
      : 0;

  const benefits: MembershipBenefitConfig | null = baseBenefits
    ? {
        ...baseBenefits,
        includedBookingsPerWeek: effectiveWeeklyLimit,
      }
    : null;

  const trainerLimit: BenefitLimit = benefits ? benefits.freeTrainerSessionsPerMonth : 0;
  const guestLimit: BenefitLimit = benefits
    ? benefits.tier === 'VIP'
      ? 'unlimited'
      : benefits.tier === 'PREMIUM'
      ? 2
      : 0
    : 0;
  const guestPassesUsedThisMonth = 0;

  return {
    tier: benefits?.tier ?? null,
    hasActiveMembership,
    isExpired,
    isSuspended,
    benefits,
    effectiveAdvanceDays,
    weeklyBookingsUsed,
    weeklyBookingsLimit: effectiveWeeklyLimit,
    weeklyBookingsRemaining: benefits ? getRemainingBenefit(effectiveWeeklyLimit, weeklyBookingsUsed) : 0,
    freeTrainerUsedThisMonth,
    freeTrainerLimitPerMonth: trainerLimit,
    freeTrainerRemainingThisMonth: benefits
      ? getRemainingBenefit(trainerLimit, freeTrainerUsedThisMonth)
      : 0,
    trainerCreditPeriodLabel:
      policy.trainerCreditPeriodBy === 'SESSION_DATE'
        ? 'Scheduled session month (IST)'
        : 'Booking creation month (IST)',
    guestPassesTracked: false,
    guestPassesUsedThisMonth,
    guestPassesLimitPerMonth: guestLimit,
    guestPassesRemainingThisMonth: benefits
      ? getRemainingBenefit(guestLimit, guestPassesUsedThisMonth)
      : 0,
  };
}
