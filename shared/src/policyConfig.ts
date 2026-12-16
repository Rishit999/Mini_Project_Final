/**
 * Centralized business policy configuration for GymVerse 3D.
 * Unresolved policy items (D1-D10) are isolated here with documented options
 * so college stakeholders can review/adjust them without hunting through code.
 */
export interface GymBusinessPolicy {
  /** D1: Allow non-members and expired plans to book pay-as-you-go at defaultSlotPrice (Rs. 200). */
  allowPayAsYouGoForNoOrExpiredPlan: boolean;
  /** D1: Block all slot bookings when a member's latest/current membership is SUSPENDED. */
  blockSuspendedMembershipBookings: boolean;
  /** D2: Evaluate membership coverage & expiry on 'SESSION_DATE' (recommended) or 'BOOKING_DATE'. */
  coverageEvaluationDate: 'SESSION_DATE' | 'BOOKING_DATE';
  /** D3: Clamp month-end renewals (e.g. Jan 31 + 1m -> Feb 28/29) instead of overflowing to March. */
  clampCalendarMonthEnd: boolean;
  /** D4: Subject VIP tier to global MAX_BOOKINGS_PER_DAY capacity control. */
  vipSubjectToDailyLimit: boolean;
  /** D5: Enforce exclusive private trainer appointments (reject overlapping bookings for same trainer). */
  exclusiveTrainerAppointment: boolean;
  /** D6: Reject/skip coupon consumption when amountBeforeCoupon === 0 or discount === 0. */
  requirePositiveCouponDiscount: boolean;
  /** D6: Restore coupon usage count when a paid booking using a coupon is cancelled. */
  restoreCouponUsageOnCancel: boolean;
  /** D7: Period basis for monthly free trainer credits ('SESSION_DATE' aligns with weekly quota). */
  trainerCreditPeriodBy: 'SESSION_DATE' | 'BOOKING_DATE';
  /** D7: Restore weekly slot allowance & free trainer credit upon cancellation. */
  restoreWeeklyAndTrainerCreditsOnCancel: boolean;
  /** D8: Roles permitted to scan QR passes for gym admission. */
  checkinAllowedRoles: Array<'ADMIN' | 'TRAINER' | 'MEMBER'>;
  /** D8: Minutes before slot startTime when entry check-in opens. */
  checkinWindowMinutesBeforeStart: number;
  /** D8: Allow check-in until slot endTime (vs only before startTime). */
  allowCheckinUntilSessionEnd: boolean;
  /** D9: Allow members to rebook a slot after cancelling a prior booking for that slot. */
  allowRebookCancelledSlot: boolean;
  /** Default pay-as-you-go price per slot in INR. */
  defaultSlotPrice: number;
  /** Authoritative gym IANA timezone, independent of host OS timezone. */
  gymTimeZone: string;
}

export const DEFAULT_GYM_POLICY: GymBusinessPolicy = {
  allowPayAsYouGoForNoOrExpiredPlan: true,
  blockSuspendedMembershipBookings: true,
  coverageEvaluationDate: 'SESSION_DATE',
  clampCalendarMonthEnd: true,
  vipSubjectToDailyLimit: true,
  exclusiveTrainerAppointment: true,
  requirePositiveCouponDiscount: true,
  restoreCouponUsageOnCancel: true,
  trainerCreditPeriodBy: 'SESSION_DATE',
  restoreWeeklyAndTrainerCreditsOnCancel: true,
  checkinAllowedRoles: ['ADMIN', 'TRAINER'],
  checkinWindowMinutesBeforeStart: 15,
  allowCheckinUntilSessionEnd: true,
  allowRebookCancelledSlot: true,
  defaultSlotPrice: 200,
  gymTimeZone: 'Asia/Kolkata',
};

let activePolicy: GymBusinessPolicy = { ...DEFAULT_GYM_POLICY };

export function getGymPolicy(): Readonly<GymBusinessPolicy> {
  return activePolicy;
}

export function setGymPolicyOverrides(overrides: Partial<GymBusinessPolicy>): GymBusinessPolicy {
  activePolicy = { ...DEFAULT_GYM_POLICY, ...overrides };
  return activePolicy;
}

export function resetGymPolicy(): GymBusinessPolicy {
  activePolicy = { ...DEFAULT_GYM_POLICY };
  return activePolicy;
}
