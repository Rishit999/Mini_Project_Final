// ENGINE 4 — BOOKING RULE ENGINE & MEMBERSHIP BENEFITS UNIT TESTS
// Tests the booking rule engine (membership, expiry, dues, capacity, conflict, zone, advance window, daily & weekly limits)
// and shared membershipBenefits pricing/trainer calculations.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { addDays } from 'date-fns';

// Mock Prisma so tests run without a DB
vi.mock('../config/database', () => ({
  default: {
    gymRule: { findMany: vi.fn() },
    membership: { findFirst: vi.fn() },
    gymSlot: { findUnique: vi.fn() },
    slotBooking: { findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn() },
  },
}));

import prisma from '../config/database';
import { BookingRuleEngine } from './BookingRuleEngine';
import {
  calculateSlotPricing,
  isFreeTrainerCovered,
  isZoneAllowedForTier,
  normalizeTier,
} from '../../../shared/src/membershipBenefits';

const mockRules = [
  { ruleKey: 'MAX_OUTSTANDING_DUES', ruleValue: '0', isActive: true },
  { ruleKey: 'MAX_BOOKINGS_PER_DAY', ruleValue: '3', isActive: true },
  { ruleKey: 'MAX_BOOKINGS_PER_WEEK', ruleValue: '10', isActive: true },
  { ruleKey: 'BOOKING_ADVANCE_DAYS', ruleValue: '7', isActive: true },
];

const activeMembership = {
  id: 1,
  memberId: 1,
  tier: 'PREMIUM',
  status: 'ACTIVE',
  startDate: new Date('2024-01-01'),
  endDate: new Date('2099-12-31'),
  outstandingDues: 0,
};

const availableSlot = {
  id: 1,
  capacity: 20,
  bookedCount: 5,
  status: 'AVAILABLE',
  date: new Date('2026-12-13T00:00:00.000Z'),
  startTime: '09:00',
  endTime: '10:00',
  section: { name: 'Cardio Zone', type: 'CARDIO', isActive: true },
};

describe('BookingRuleEngine — ENGINE 2 + Membership Benefits', () => {
  let engine: BookingRuleEngine;

  beforeEach(() => {
    engine = new BookingRuleEngine();
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-13T08:00:00+05:30'));
    (prisma.gymRule.findMany as any).mockResolvedValue(mockRules);
    (prisma.slotBooking.count as any).mockResolvedValue(0);
    (prisma.slotBooking.findMany as any).mockResolvedValue([]);
    (prisma.membership.findFirst as any).mockResolvedValue(null);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('Pay-as-you-go PASS — user with no membership is eligible across all zones', async () => {
    (prisma.membership.findFirst as any).mockResolvedValue(null);
    (prisma.gymSlot.findUnique as any).mockResolvedValue({
      ...availableSlot,
      section: { name: 'Weight Training', type: 'WEIGHTS', isActive: true },
    });
    (prisma.slotBooking.findFirst as any).mockResolvedValue(null);

    const result = await engine.validate(1, 1);
    expect(result.eligible).toBe(true);
    expect(result.failedRule).toBeUndefined();
  });

  it('Pay-as-you-go PASS — expired membership is treated as pay-as-you-go (not blocked)', async () => {
    (prisma.membership.findFirst as any).mockResolvedValue({
      ...activeMembership,
      tier: 'BASIC',
      endDate: new Date('2020-01-01'),
    });
    // Even Weight Training (normally blocked for active BASIC) is allowed for expired pay-as-you-go
    (prisma.gymSlot.findUnique as any).mockResolvedValue({
      ...availableSlot,
      section: { name: 'Weight Training', type: 'WEIGHTS', isActive: true },
    });
    (prisma.slotBooking.findFirst as any).mockResolvedValue(null);

    const result = await engine.validate(1, 1);
    expect(result.eligible).toBe(true);
  });

  it('Pay-as-you-go rules — rejects past dates, enforces global BOOKING_ADVANCE_DAYS and MAX_BOOKINGS_PER_WEEK', async () => {
    (prisma.membership.findFirst as any).mockResolvedValue(null);
    (prisma.slotBooking.findFirst as any).mockResolvedValue(null);

    // Past date rejected
    (prisma.gymSlot.findUnique as any).mockResolvedValue({
      ...availableSlot,
      date: addDays(new Date('2026-12-13T00:00:00.000Z'), -1),
    });
    const pastRes = await engine.validate(1, 1);
    expect(pastRes.eligible).toBe(false);
    expect(pastRes.failedRule).toBe('AdvanceBookingWindowRule');

    // Beyond global BOOKING_ADVANCE_DAYS (7) rejected
    (prisma.gymSlot.findUnique as any).mockResolvedValue({
      ...availableSlot,
      date: addDays(new Date('2026-12-13T00:00:00.000Z'), 8),
    });
    const advRes = await engine.validate(1, 1);
    expect(advRes.eligible).toBe(false);
    expect(advRes.failedRule).toBe('AdvanceBookingWindowRule');

    // Global MAX_BOOKINGS_PER_WEEK enforced
    (prisma.gymSlot.findUnique as any).mockResolvedValue(availableSlot);
    (prisma.slotBooking.count as any)
      .mockResolvedValueOnce(1) // daily count
      .mockResolvedValueOnce(10); // weekly count === MAX_BOOKINGS_PER_WEEK
    const weekRes = await engine.validate(1, 1);
    expect(weekRes.eligible).toBe(false);
    expect(weekRes.failedRule).toBe('WeeklyBookingLimitRule');
    expect(weekRes.reason).toContain('10');
  });

  it('Rule 3 FAIL — outstanding dues', async () => {
    (prisma.membership.findFirst as any)
      .mockResolvedValue({ ...activeMembership, outstandingDues: 500 });
    const result = await engine.validate(1, 1);
    expect(result.eligible).toBe(false);
    expect(result.failedRule).toBe('OutstandingDuesRule');
    expect(result.reason).toContain('500');
  });

  it('Rule 4 FAIL — slot is full', async () => {
    (prisma.membership.findFirst as any).mockResolvedValue(activeMembership);
    (prisma.gymSlot.findUnique as any).mockResolvedValue({ ...availableSlot, bookedCount: 20, capacity: 20 });
    const result = await engine.validate(1, 1);
    expect(result.eligible).toBe(false);
    expect(result.failedRule).toBe('SlotCapacityRule');
  });

  it('Rule 5 FAIL — conflicting booking', async () => {
    (prisma.membership.findFirst as any).mockResolvedValue(activeMembership);
    (prisma.gymSlot.findUnique as any).mockResolvedValue(availableSlot);
    (prisma.slotBooking.findFirst as any).mockResolvedValueOnce(null); // no duplicate
    (prisma.slotBooking.findMany as any).mockResolvedValueOnce([
      { id: 99, slot: { startTime: '09:00', endTime: '10:00', date: availableSlot.date } },
    ]);
    const result = await engine.validate(1, 1);
    expect(result.eligible).toBe(false);
    expect(result.failedRule).toBe('ConflictingBookingRule');
  });

  it('ALL RULES PASS — booking eligible', async () => {
    (prisma.membership.findFirst as any).mockResolvedValue(activeMembership);
    (prisma.gymSlot.findUnique as any).mockResolvedValue(availableSlot);
    (prisma.slotBooking.findFirst as any).mockResolvedValue(null);
    const result = await engine.validate(1, 1);
    expect(result.eligible).toBe(true);
    expect(result.failedRule).toBeUndefined();
  });

  it('Rule 4 BOUNDARY — slot at capacity - 1 (should pass)', async () => {
    (prisma.membership.findFirst as any).mockResolvedValue(activeMembership);
    (prisma.gymSlot.findUnique as any).mockResolvedValue({ ...availableSlot, bookedCount: 19, capacity: 20 });
    (prisma.slotBooking.findFirst as any).mockResolvedValue(null);
    const result = await engine.validate(1, 1);
    expect(result.eligible).toBe(true);
  });

  it('Rule 4 BOUNDARY — slot exactly at capacity (should fail)', async () => {
    (prisma.membership.findFirst as any).mockResolvedValue(activeMembership);
    (prisma.gymSlot.findUnique as any).mockResolvedValue({ ...availableSlot, bookedCount: 20, capacity: 20 });
    const result = await engine.validate(1, 1);
    expect(result.eligible).toBe(false);
    expect(result.failedRule).toBe('SlotCapacityRule');
  });

  it('ZoneAccessRule — BASIC can book Cardio Zone but is rejected on Weight Training', async () => {
    (prisma.membership.findFirst as any).mockResolvedValue({ ...activeMembership, tier: 'basic' });
    (prisma.slotBooking.findFirst as any).mockResolvedValue(null);

    (prisma.gymSlot.findUnique as any).mockResolvedValue({
      ...availableSlot,
      section: { name: 'Cardio Zone', type: 'CARDIO', isActive: true },
    });
    const cardioRes = await engine.validate(1, 1);
    expect(cardioRes.eligible).toBe(true);

    (prisma.gymSlot.findUnique as any).mockResolvedValue({
      ...availableSlot,
      section: { name: 'Weight Training', type: 'WEIGHTS', isActive: true },
    });
    const weightsRes = await engine.validate(1, 1);
    expect(weightsRes.eligible).toBe(false);
    expect(weightsRes.failedRule).toBe('ZoneAccessRule');
    expect(weightsRes.reason).toBe('Your BASIC plan includes Cardio Zone only. Upgrade to book this zone.');
  });

  it('WeeklyBookingLimitRule — BASIC blocked on 6th booking in a week', async () => {
    (prisma.membership.findFirst as any).mockResolvedValue({ ...activeMembership, tier: 'BASIC' });
    (prisma.gymSlot.findUnique as any).mockResolvedValue(availableSlot);
    (prisma.slotBooking.findFirst as any).mockResolvedValue(null);
    // Daily count = 1 (< 3), weekly count = 5 (reached BASIC limit of 5)
    (prisma.slotBooking.count as any)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(5);

    const res = await engine.validate(1, 1);
    expect(res.eligible).toBe(false);
    expect(res.failedRule).toBe('WeeklyBookingLimitRule');
    expect(res.reason).toBe('You have used all 5 bookings included in your BASIC plan this week. Your allowance resets on Monday, or upgrade your plan.');
  });

  it('AdvanceBookingWindowRule — PREMIUM allows 14 days ahead, rejects 15; VIP allows 30 days ahead', async () => {
    (prisma.slotBooking.findFirst as any).mockResolvedValue(null);

    (prisma.membership.findFirst as any).mockResolvedValue({ ...activeMembership, tier: 'PREMIUM' });
    (prisma.gymSlot.findUnique as any).mockResolvedValue({
      ...availableSlot,
      date: addDays(new Date('2026-12-13T00:00:00.000Z'), 14),
    });
    expect((await engine.validate(1, 1)).eligible).toBe(true);

    (prisma.gymSlot.findUnique as any).mockResolvedValue({
      ...availableSlot,
      date: addDays(new Date('2026-12-13T00:00:00.000Z'), 15),
    });
    const prem15 = await engine.validate(1, 1);
    expect(prem15.eligible).toBe(false);
    expect(prem15.failedRule).toBe('AdvanceBookingWindowRule');

    (prisma.membership.findFirst as any).mockResolvedValue({ ...activeMembership, tier: 'vip' });
    (prisma.gymSlot.findUnique as any).mockResolvedValue({
      ...availableSlot,
      date: addDays(new Date('2026-12-13T00:00:00.000Z'), 30),
    });
    expect((await engine.validate(1, 1)).eligible).toBe(true);
  });

  it('Global BOOKING_ADVANCE_DAYS applies when larger than plan advance days', async () => {
    (prisma.gymRule.findMany as any).mockResolvedValue([
      ...mockRules.filter((r) => r.ruleKey !== 'BOOKING_ADVANCE_DAYS'),
      { ruleKey: 'BOOKING_ADVANCE_DAYS', ruleValue: '20', isActive: true },
    ]);
    (prisma.membership.findFirst as any).mockResolvedValue({ ...activeMembership, tier: 'BASIC' });
    (prisma.slotBooking.findFirst as any).mockResolvedValue(null);
    (prisma.gymSlot.findUnique as any).mockResolvedValue({
      ...availableSlot,
      date: addDays(new Date('2026-12-13T00:00:00.000Z'), 18),
    });

    expect((await engine.validate(1, 1)).eligible).toBe(true);
  });
});

describe('membershipBenefits config & pricing calculations', () => {
  it('normalizes tiers case-insensitively and checks zone access', () => {
    expect(normalizeTier(' basic ')).toBe('BASIC');
    expect(normalizeTier('PreMium')).toBe('PREMIUM');
    expect(isZoneAllowedForTier('basic', { name: 'Cardio Zone', type: 'CARDIO' })).toBe(true);
    expect(isZoneAllowedForTier('basic', { name: 'Yoga Studio', type: 'YOGA' })).toBe(false);
    expect(isZoneAllowedForTier('standard', { name: 'Yoga Studio', type: 'YOGA' })).toBe(true);
    expect(isZoneAllowedForTier('premium', { name: 'VIP Sauna', type: 'SAUNA' })).toBe(false);
    expect(isZoneAllowedForTier('vip', { name: 'VIP Sauna', type: 'SAUNA' })).toBe(true);
  });

  it('evaluates free trainer coverage correctly across tiers and monthly usage', () => {
    expect(isFreeTrainerCovered({ hasActiveMembership: true, tier: 'vip', usedFreeSessionsThisMonth: 10 }).covered).toBe(true);
    expect(isFreeTrainerCovered({ hasActiveMembership: true, tier: 'premium', usedFreeSessionsThisMonth: 0 })).toMatchObject({
      covered: true,
      limit: 2,
      remaining: 2,
    });
    expect(isFreeTrainerCovered({ hasActiveMembership: true, tier: 'premium', usedFreeSessionsThisMonth: 2 })).toMatchObject({
      covered: false,
      limit: 2,
      remaining: 0,
    });
    expect(isFreeTrainerCovered({ hasActiveMembership: true, tier: 'BASIC', usedFreeSessionsThisMonth: 0 }).covered).toBe(false);
    expect(isFreeTrainerCovered({ hasActiveMembership: true, tier: 'STANDARD', usedFreeSessionsThisMonth: 0 }).covered).toBe(false);
    expect(isFreeTrainerCovered({ hasActiveMembership: false, tier: 'VIP', usedFreeSessionsThisMonth: 0 }).covered).toBe(false);
    expect(isFreeTrainerCovered({ hasActiveMembership: true, isExpired: true, tier: 'VIP', usedFreeSessionsThisMonth: 0 }).covered).toBe(false);
  });

  it('charges 0 for included bookings and only charges trainer fee (with optional coupon) when no free trainer session applies', () => {
    // BASIC without trainer -> slot is free (Rs. 0)
    const basicSlotOnly = calculateSlotPricing({
      baseSlotPrice: 200,
      trainerFee: 0,
      hasActiveMembership: true,
      tier: 'BASIC',
      usedFreeTrainerSessionsThisMonth: 0,
      hasTrainerSelected: false,
    });
    expect(basicSlotOnly.slotIncludedInMembership).toBe(true);
    expect(basicSlotOnly.slotPricePayable).toBe(0);
    expect(basicSlotOnly.finalAmount).toBe(0);

    // BASIC with trainer (299) -> slot 0 + trainer 299 = 299; FIT10 applies only to trainer fee (10% of 299 = 30 -> 269)
    const basicWithTrainer = calculateSlotPricing({
      baseSlotPrice: 200,
      trainerFee: 299,
      hasActiveMembership: true,
      tier: 'BASIC',
      usedFreeTrainerSessionsThisMonth: 0,
      hasTrainerSelected: true,
      coupon: { discountType: 'PERCENT', value: 10 },
    });
    expect(basicWithTrainer.slotIncludedInMembership).toBe(true);
    expect(basicWithTrainer.slotPricePayable).toBe(0);
    expect(basicWithTrainer.freeTrainerSessionUsed).toBe(false);
    expect(basicWithTrainer.couponDiscount).toBe(30);
    expect(basicWithTrainer.finalAmount).toBe(269);

    // PREMIUM first 2 trainer sessions are completely free (Rs. 0)
    const premFreeTrainer = calculateSlotPricing({
      baseSlotPrice: 200,
      trainerFee: 299,
      hasActiveMembership: true,
      tier: 'PREMIUM',
      usedFreeTrainerSessionsThisMonth: 1,
      hasTrainerSelected: true,
    });
    expect(premFreeTrainer.freeTrainerSessionUsed).toBe(true);
    expect(premFreeTrainer.effectiveTrainerFee).toBe(0);
    expect(premFreeTrainer.finalAmount).toBe(0);

    // PREMIUM 3rd trainer session charges only trainer fee (299)
    const premThirdTrainer = calculateSlotPricing({
      baseSlotPrice: 200,
      trainerFee: 299,
      hasActiveMembership: true,
      tier: 'PREMIUM',
      usedFreeTrainerSessionsThisMonth: 2,
      hasTrainerSelected: true,
    });
    expect(premThirdTrainer.freeTrainerSessionUsed).toBe(false);
    expect(premThirdTrainer.effectiveTrainerFee).toBe(299);
    expect(premThirdTrainer.finalAmount).toBe(299);

    // VIP: slot free, unlimited trainer -> 0
    const vipWithTrainer = calculateSlotPricing({
      baseSlotPrice: 200,
      trainerFee: 349,
      hasActiveMembership: true,
      tier: 'VIP',
      usedFreeTrainerSessionsThisMonth: 5,
      hasTrainerSelected: true,
    });
    expect(vipWithTrainer.freeTrainerSessionUsed).toBe(true);
    expect(vipWithTrainer.finalAmount).toBe(0);
  });
});
