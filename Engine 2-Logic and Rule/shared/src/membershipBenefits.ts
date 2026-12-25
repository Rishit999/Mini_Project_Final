export type MembershipTierKey = 'BASIC' | 'STANDARD' | 'PREMIUM' | 'VIP';

export type BenefitLimit = number | 'unlimited';

export type ZoneAccessRule = string[] | 'ALL' | 'ALL_PLUS_EXCLUSIVE';

export interface MembershipBenefitConfig {
  tier: MembershipTierKey;
  includedBookingsPerWeek: BenefitLimit;
  zones: ZoneAccessRule;
  freeTrainerSessionsPerMonth: BenefitLimit;
  advanceBookingDays: number;
}

export const BOOKING_WINDOW_DAYS = 7;

export const MEMBERSHIP_BENEFITS: Record<MembershipTierKey, MembershipBenefitConfig> = {
  BASIC: {
    tier: 'BASIC',
    includedBookingsPerWeek: 5,
    zones: ['CARDIO'],
    freeTrainerSessionsPerMonth: 0,
    advanceBookingDays: BOOKING_WINDOW_DAYS,
  },
  STANDARD: {
    tier: 'STANDARD',
    includedBookingsPerWeek: 10,
    zones: 'ALL',
    freeTrainerSessionsPerMonth: 0,
    advanceBookingDays: BOOKING_WINDOW_DAYS,
  },
  PREMIUM: {
    tier: 'PREMIUM',
    includedBookingsPerWeek: 20,
    zones: 'ALL',
    freeTrainerSessionsPerMonth: 2,
    advanceBookingDays: BOOKING_WINDOW_DAYS,
  },
  VIP: {
    tier: 'VIP',
    includedBookingsPerWeek: 'unlimited',
    zones: 'ALL_PLUS_EXCLUSIVE',
    freeTrainerSessionsPerMonth: 'unlimited',
    advanceBookingDays: BOOKING_WINDOW_DAYS,
  },
};

export function normalizeTier(tier?: string | null): MembershipTierKey | null {
  if (!tier) return null;
  const normalized = String(tier).trim().toUpperCase();
  if (normalized in MEMBERSHIP_BENEFITS) {
    return normalized as MembershipTierKey;
  }
  return null;
}

export function getMembershipBenefits(tier?: string | null): MembershipBenefitConfig | null {
  const key = normalizeTier(tier);
  return key ? MEMBERSHIP_BENEFITS[key] : null;
}

export interface ZoneDescriptor {
  type?: string | null;
  name?: string | null;
  isExclusive?: boolean;
}

export function isExclusiveZone(section?: ZoneDescriptor | null): boolean {
  if (!section) return false;
  if (section.isExclusive) return true;
  const typeUpper = String(section.type || '').trim().toUpperCase();
  if (typeUpper === 'POOL' || typeUpper === 'SAUNA') return true;
  const nameLower = String(section.name || '').trim().toLowerCase();
  return nameLower.includes('exclusive') || nameLower.includes('vip');
}

export function isZoneAllowedForTier(
  tier?: string | null,
  section?: ZoneDescriptor | null
): boolean {
  const benefits = getMembershipBenefits(tier);
  if (!benefits) return false;

  if (benefits.zones === 'ALL_PLUS_EXCLUSIVE') {
    return true;
  }

  if (isExclusiveZone(section)) {
    return false;
  }

  if (benefits.zones === 'ALL') {
    return true;
  }

  const typeUpper = String(section?.type || '').trim().toUpperCase();
  const nameLower = String(section?.name || '').trim().toLowerCase();

  return benefits.zones.some((allowed) => {
    const allowedUpper = allowed.toUpperCase();
    return typeUpper === allowedUpper || nameLower.includes(allowed.toLowerCase());
  });
}

export function isFreeTrainerCovered(params: {
  hasActiveMembership: boolean;
  isExpired?: boolean;
  tier?: string | null;
  usedFreeSessionsThisMonth?: number;
}): {
  covered: boolean;
  limit: BenefitLimit;
  used: number;
  remaining: BenefitLimit;
} {
  if (!params.hasActiveMembership || params.isExpired) {
    return { covered: false, limit: 0, used: 0, remaining: 0 };
  }

  const benefits = getMembershipBenefits(params.tier);
  if (!benefits) {
    return { covered: false, limit: 0, used: 0, remaining: 0 };
  }

  const used = Math.max(0, Number(params.usedFreeSessionsThisMonth ?? 0));
  const limit = benefits.freeTrainerSessionsPerMonth;

  if (limit === 'unlimited') {
    return { covered: true, limit: 'unlimited', used, remaining: 'unlimited' };
  }

  const remaining = Math.max(0, limit - used);
  return {
    covered: remaining > 0,
    limit,
    used,
    remaining,
  };
}

export interface CouponDescriptor {
  discountType: string;
  value: number;
}

export interface SlotPricingResult {
  baseSlotPrice: number;
  slotPricePayable: number;
  slotIncludedInMembership: boolean;
  trainerFee: number;
  effectiveTrainerFee: number;
  freeTrainerSessionUsed: boolean;
  membershipTier: MembershipTierKey | null;
  amountBeforeCoupon: number;
  couponDiscount: number;
  grossAmount: number;
  finalAmount: number;
}

export function calculateSlotPricing(params: {
  baseSlotPrice: number;
  trainerFee?: number;
  hasActiveMembership: boolean;
  isExpired?: boolean;
  tier?: string | null;
  usedFreeTrainerSessionsThisMonth?: number;
  hasTrainerSelected: boolean;
  coupon?: CouponDescriptor | null;
}): SlotPricingResult {
  const baseSlotPrice = Math.max(0, Number(params.baseSlotPrice) || 0);
  const rawTrainerFee = params.hasTrainerSelected ? Math.max(0, Number(params.trainerFee) || 0) : 0;

  const benefits = params.hasActiveMembership && !params.isExpired
    ? getMembershipBenefits(params.tier)
    : null;

  // Included bookings in active, non-expired plans are FREE (Rs. 0).
  const slotIncludedInMembership = Boolean(benefits);
  const slotPricePayable = slotIncludedInMembership ? 0 : baseSlotPrice;

  const trainerCoverage = params.hasTrainerSelected
    ? isFreeTrainerCovered({
        hasActiveMembership: params.hasActiveMembership,
        isExpired: params.isExpired,
        tier: params.tier,
        usedFreeSessionsThisMonth: params.usedFreeTrainerSessionsThisMonth,
      })
    : { covered: false };

  const freeTrainerSessionUsed = Boolean(params.hasTrainerSelected && trainerCoverage.covered);
  const effectiveTrainerFee = freeTrainerSessionUsed ? 0 : rawTrainerFee;

  const grossAmount = slotPricePayable + effectiveTrainerFee;
  const amountBeforeCoupon = grossAmount;

  let couponDiscount = 0;
  if (params.coupon && amountBeforeCoupon > 0) {
    const val = Math.max(0, Number(params.coupon.value) || 0);
    if (String(params.coupon.discountType).toUpperCase() === 'PERCENT') {
      couponDiscount = Math.min(amountBeforeCoupon, Math.round((amountBeforeCoupon * val) / 100));
    } else {
      couponDiscount = Math.min(amountBeforeCoupon, val);
    }
  }

  const finalAmount = Math.max(0, amountBeforeCoupon - couponDiscount);

  return {
    baseSlotPrice,
    slotPricePayable,
    slotIncludedInMembership,
    trainerFee: rawTrainerFee,
    effectiveTrainerFee,
    freeTrainerSessionUsed,
    membershipTier: benefits?.tier ?? null,
    amountBeforeCoupon,
    couponDiscount,
    grossAmount,
    finalAmount,
  };
}

export function getRemainingBenefit(limit: BenefitLimit, used: number): BenefitLimit {
  if (limit === 'unlimited') return 'unlimited';
  return Math.max(0, limit - Math.max(0, used));
}

export function formatWeeklyAllowanceLine(
  tier?: string | null,
  remaining?: BenefitLimit,
  limit?: BenefitLimit
): string | null {
  const benefits = getMembershipBenefits(tier);
  if (!benefits) return null;

  const effectiveLimit = limit ?? benefits.includedBookingsPerWeek;
  if (effectiveLimit === 'unlimited') {
    return `Included in your ${benefits.tier} plan: Unlimited bookings this week. Free of charge.`;
  }

  const rem = remaining === undefined || remaining === 'unlimited' ? effectiveLimit : Math.max(0, Number(remaining));
  return `Included in your ${benefits.tier} plan: ${rem} of ${effectiveLimit} bookings left this week. Free of charge.`;
}

export function formatSlotBenefitSummary(tier?: string | null, effectiveAdvanceDays?: number): string {
  const benefits = getMembershipBenefits(tier);
  if (!benefits) {
    return 'No active membership — pay-as-you-go (all zones available, ₹200/slot).';
  }

  const advDays = effectiveAdvanceDays ?? benefits.advanceBookingDays;
  const weeklyText =
    benefits.includedBookingsPerWeek === 'unlimited'
      ? 'Unlimited free bookings/week'
      : `${benefits.includedBookingsPerWeek} free bookings/week`;

  const trainerText =
    benefits.freeTrainerSessionsPerMonth === 'unlimited'
      ? 'unlimited free trainer sessions'
      : benefits.freeTrainerSessionsPerMonth > 0
      ? `${benefits.freeTrainerSessionsPerMonth} free trainer sessions per month`
      : null;

  const zoneText = benefits.tier === 'BASIC' ? 'Cardio Zone only' : null;

  const parts = [weeklyText, `${advDays} days advance booking`];
  if (trainerText) parts.push(trainerText);
  if (zoneText) parts.push(zoneText);

  return `${benefits.tier} benefit: ${parts.join(', ')}`;
}
