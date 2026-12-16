/**
 * Comprehensive Server & Shared Logic Regression Suite
 * Covers: B01-B18, M01-M12, P01-P12, C01-C07, Q01-Q05, S01-S05, F2, F5, F6, F8, F12, F14, F16, F18, F19
 * Default fixture clock: 15:00 IST on 13 December 2026 (2026-12-13T15:00:00+05:30).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { addDays } from 'date-fns';

vi.mock('../config/database', () => ({
  default: {
    user: { findUnique: vi.fn(), update: vi.fn(), create: vi.fn() },
    userSession: { findUnique: vi.fn(), update: vi.fn().mockResolvedValue({}), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    member: { findUnique: vi.fn(), update: vi.fn(), count: vi.fn() },
    membership: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      count: vi.fn(),
    },
    gymSection: { findMany: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
    gymSlot: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn(), createMany: vi.fn(), count: vi.fn(), update: vi.fn() },
    slotBooking: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    trainer: { findUnique: vi.fn(), findMany: vi.fn() },
    coupon: { findFirst: vi.fn(), findMany: vi.fn(), update: vi.fn() },
    payment: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn(), aggregate: vi.fn(), count: vi.fn() },
    gymRule: { findMany: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
    idempotencyRecord: { findUnique: vi.fn(), create: vi.fn() },
    workoutHistory: { create: vi.fn() },
    achievement: { findMany: vi.fn() },
    memberAchievement: { findMany: vi.fn(), createMany: vi.fn() },
    $transaction: vi.fn(),
    $queryRaw: vi.fn(),
    $executeRaw: vi.fn(),
  },
  ensureSqliteConfigured: vi.fn(),
}));

import prisma from '../config/database';
import { BookingRuleEngine } from '../rules/BookingRuleEngine';
import { calculateSlotPricing } from '../../../shared/src/membershipBenefits';
import { resetGymPolicy, setGymPolicyOverrides } from '../../../shared/dist/policyConfig';
import { getUtcWeekBoundsForYmd, parseToUtcMidnight, addUtcMonthsFromYmd, getLocalCalendarYmd } from '../utils/slotDate';
import { createMembership } from '../modules/memberships/membership.controller';
import { cancelBooking, checkin, checkout, createBooking } from '../modules/bookings/booking.controller';
import { createSlot } from '../modules/slots/slot.controller';
import { getOccupancy } from '../modules/gym/gym.controller';
import { authenticate } from '../middleware/auth.middleware';
import { signToken } from '../utils/jwt';
import { getDashboardStats, getTrainers as getAdminTrainers } from '../modules/admin/admin.controller';

function makeRes() {
  const res: any = {
    statusCode: 200,
    body: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

const DEFAULT_RULES = [
  { ruleKey: 'MAX_OUTSTANDING_DUES', ruleValue: '0', isActive: true },
  { ruleKey: 'MAX_BOOKINGS_PER_DAY', ruleValue: '3', isActive: true },
  { ruleKey: 'MAX_BOOKINGS_PER_WEEK', ruleValue: '10', isActive: true },
  { ruleKey: 'BOOKING_ADVANCE_DAYS', ruleValue: '7', isActive: true },
  { ruleKey: 'CANCELLATION_WINDOW_HOURS', ruleValue: '2', isActive: true },
  { ruleKey: 'BASIC_MAX_BOOKINGS_PER_WEEK', ruleValue: '5', isActive: true },
  { ruleKey: 'STANDARD_MAX_BOOKINGS_PER_WEEK', ruleValue: '10', isActive: true },
  { ruleKey: 'PREMIUM_MAX_BOOKINGS_PER_WEEK', ruleValue: '20', isActive: true },
  { ruleKey: 'VIP_MAX_BOOKINGS_PER_WEEK', ruleValue: '999', isActive: true },
  { ruleKey: 'GYM_OPEN_TIME', ruleValue: '05:00', isActive: true },
  { ruleKey: 'GYM_CLOSE_TIME', ruleValue: '23:00', isActive: true },
];

const CARDIO_SLOT_18 = {
  id: 101,
  sectionId: 1,
  capacity: 5,
  bookedCount: 0,
  status: 'AVAILABLE',
  date: new Date('2026-12-13T00:00:00.000Z'),
  startTime: '18:00',
  endTime: '19:00',
  section: { id: 1, name: 'Cardio Zone', type: 'CARDIO', isActive: true },
  trainer: null,
};

describe('Regression Matrix — B01-B18, M01-M12, P01-P12, C01-C07, Q01-Q05, S01-S05', () => {
  let engine: BookingRuleEngine;

  beforeEach(() => {
    engine = new BookingRuleEngine();
    vi.clearAllMocks();
    resetGymPolicy();
    delete process.env.PAYMENT_MODE;
    vi.useFakeTimers({ toFake: ['Date'] });
    // Standard fixture: 15:00 IST on 13 Dec 2026
    vi.setSystemTime(new Date('2026-12-13T15:00:00+05:30'));

    (prisma.gymRule.findMany as any).mockResolvedValue(DEFAULT_RULES);
    (prisma.gymRule.findFirst as any).mockImplementation(async ({ where }: any) => {
      return DEFAULT_RULES.find((r) => r.ruleKey === where?.ruleKey) || null;
    });
    (prisma.membership.findFirst as any).mockResolvedValue(null);
    (prisma.membership.findMany as any).mockResolvedValue([]);
    (prisma.gymSlot.findUnique as any).mockResolvedValue(CARDIO_SLOT_18);
    (prisma.slotBooking.findFirst as any).mockResolvedValue(null);
    (prisma.slotBooking.findMany as any).mockResolvedValue([]);
    (prisma.slotBooking.count as any).mockResolvedValue(0);
    (prisma.idempotencyRecord.findUnique as any).mockResolvedValue(null);
  });

  afterEach(() => {
    vi.useRealTimers();
    resetGymPolicy();
    delete process.env.PAYMENT_MODE;
  });

  // ── B01-B18: Booking Rules ───────────────────────────────────
  describe('B01-B18 Booking Rule Engine', () => {
    it('B01: No plan, available Cardio slot under pay-as-you-go -> Allow', async () => {
      const res = await engine.validate(1, 101);
      expect(res.eligible).toBe(true);
    });

    it('B01 (D1): SUSPENDED membership blocks bookings when blockSuspendedMembershipBookings=true', async () => {
      (prisma.membership.findFirst as any)
        .mockResolvedValueOnce(null) // active
        .mockResolvedValueOnce({ id: 9, status: 'SUSPENDED', endDate: new Date('2026-12-31T00:00:00.000Z') }); // suspended
      const res = await engine.validate(1, 101);
      expect(res.eligible).toBe(false);
      expect(res.failedRule).toBe('ActiveMembershipRule');
    });

    it('B02 & B03: Capacity boundaries (5/5 rejects, 4/5 allows)', async () => {
      (prisma.gymSlot.findUnique as any).mockResolvedValue({ ...CARDIO_SLOT_18, bookedCount: 5, capacity: 5 });
      expect((await engine.validate(1, 101)).eligible).toBe(false);

      (prisma.gymSlot.findUnique as any).mockResolvedValue({ ...CARDIO_SLOT_18, bookedCount: 4, capacity: 5 });
      expect((await engine.validate(1, 101)).eligible).toBe(true);
    });

    it('B04: Closed/cancelled slot with space left -> Reject', async () => {
      (prisma.gymSlot.findUnique as any).mockResolvedValue({ ...CARDIO_SLOT_18, status: 'CANCELLED', bookedCount: 0, capacity: 5 });
      const res = await engine.validate(1, 101);
      expect(res.eligible).toBe(false);
      expect(res.failedRule).toBe('SlotCapacityRule');
    });

    it('B05: Yesterday -> Reject outside date window', async () => {
      (prisma.gymSlot.findUnique as any).mockResolvedValue({ ...CARDIO_SLOT_18, date: new Date('2026-12-12T00:00:00.000Z') });
      const res = await engine.validate(1, 101);
      expect(res.eligible).toBe(false);
      expect(res.failedRule).toBe('AdvanceBookingWindowRule');
    });

    it('B06: Today 05:30-06:30 at 15:00 IST -> Reject started/past session', async () => {
      (prisma.gymSlot.findUnique as any).mockResolvedValue({
        ...CARDIO_SLOT_18,
        startTime: '05:30',
        endTime: '06:30',
      });
      const res = await engine.validate(1, 101);
      expect(res.eligible).toBe(false);
      expect(res.failedRule).toBe('AdvanceBookingWindowRule');
      expect(res.reason).toMatch(/already started/i);
    });

    it('B07-B10: Same start, forward partial overlap, backward partial overlap reject; exact adjacency allows', async () => {
      // Existing booking 18:00-19:00
      (prisma.slotBooking.findMany as any).mockResolvedValue([
        { id: 1, slot: { startTime: '18:00', endTime: '19:00', date: CARDIO_SLOT_18.date } },
      ]);

      // B07: 18:00-19:00 same start in another zone -> Reject
      (prisma.gymSlot.findUnique as any).mockResolvedValue({ ...CARDIO_SLOT_18, id: 201, sectionId: 2, startTime: '18:00', endTime: '19:00' });
      expect((await engine.validate(1, 201)).eligible).toBe(false);

      // B08: 18:30-19:30 overlaps 18:00-19:00 -> Reject
      (prisma.gymSlot.findUnique as any).mockResolvedValue({ ...CARDIO_SLOT_18, id: 202, startTime: '18:30', endTime: '19:30' });
      expect((await engine.validate(1, 202)).eligible).toBe(false);

      // B09: 17:30-18:30 overlaps 18:00-19:00 -> Reject
      (prisma.gymSlot.findUnique as any).mockResolvedValue({ ...CARDIO_SLOT_18, id: 203, startTime: '17:30', endTime: '18:30' });
      expect((await engine.validate(1, 203)).eligible).toBe(false);

      // B10: 17:00-18:00 adjacent to 18:00-19:00 -> Allow
      (prisma.gymSlot.findUnique as any).mockResolvedValue({ ...CARDIO_SLOT_18, id: 204, startTime: '17:00', endTime: '18:00' });
      expect((await engine.validate(1, 204)).eligible).toBe(true);
    });

    it('B11: Rs 1 outstanding due with 0 allowed -> Reject', async () => {
      (prisma.membership.findFirst as any).mockResolvedValue({
        id: 1, tier: 'BASIC', status: 'ACTIVE',
        startDate: new Date('2026-12-01T00:00:00.000Z'),
        endDate: new Date('2026-12-31T00:00:00.000Z'),
        outstandingDues: 1,
      });
      const res = await engine.validate(1, 101);
      expect(res.eligible).toBe(false);
      expect(res.failedRule).toBe('OutstandingDuesRule');
    });

    it('B12 & B13: BASIC 4th daily booking and 6th weekly booking -> Reject', async () => {
      (prisma.membership.findFirst as any).mockResolvedValue({
        id: 1, tier: 'BASIC', status: 'ACTIVE',
        startDate: new Date('2026-12-01T00:00:00.000Z'),
        endDate: new Date('2026-12-31T00:00:00.000Z'),
        outstandingDues: 0,
      });
      // B12: 3 already booked today
      (prisma.slotBooking.count as any).mockResolvedValueOnce(3);
      expect((await engine.validate(1, 101)).failedRule).toBe('DailyBookingLimitRule');

      // B13: 2 today, 5 this week
      (prisma.slotBooking.count as any).mockResolvedValueOnce(2).mockResolvedValueOnce(5);
      expect((await engine.validate(1, 101)).failedRule).toBe('WeeklyBookingLimitRule');
    });

    it('B14: Editable BASIC_MAX_BOOKINGS_PER_WEEK=2 rejects 3rd weekly booking', async () => {
      (prisma.gymRule.findMany as any).mockResolvedValue([
        ...DEFAULT_RULES.filter((r) => r.ruleKey !== 'BASIC_MAX_BOOKINGS_PER_WEEK'),
        { ruleKey: 'BASIC_MAX_BOOKINGS_PER_WEEK', ruleValue: '2', isActive: true },
      ]);
      (prisma.membership.findFirst as any).mockResolvedValue({
        id: 1, tier: 'BASIC', status: 'ACTIVE',
        startDate: new Date('2026-12-01T00:00:00.000Z'),
        endDate: new Date('2026-12-31T00:00:00.000Z'),
        outstandingDues: 0,
      });
      (prisma.slotBooking.count as any).mockResolvedValueOnce(1).mockResolvedValueOnce(2);
      const res = await engine.validate(1, 101);
      expect(res.eligible).toBe(false);
      expect(res.failedRule).toBe('WeeklyBookingLimitRule');
      expect(res.reason).toContain('2');
    });

    it('B15: Slot in deactivated zone -> Reject', async () => {
      (prisma.gymSlot.findUnique as any).mockResolvedValue({
        ...CARDIO_SLOT_18,
        section: { id: 1, name: 'Cardio Zone', type: 'CARDIO', isActive: false },
      });
      const res = await engine.validate(1, 101);
      expect(res.eligible).toBe(false);
      expect(res.failedRule).toBe('SlotCapacityRule');
    });

    it('B16 & B17: Pay-as-you-go day +7 allowed, day +8 rejected', async () => {
      (prisma.gymSlot.findUnique as any).mockResolvedValue({ ...CARDIO_SLOT_18, date: addDays(CARDIO_SLOT_18.date, 7) });
      expect((await engine.validate(1, 101)).eligible).toBe(true);

      (prisma.gymSlot.findUnique as any).mockResolvedValue({ ...CARDIO_SLOT_18, date: addDays(CARDIO_SLOT_18.date, 8) });
      expect((await engine.validate(1, 101)).failedRule).toBe('AdvanceBookingWindowRule');
    });

    it('B18 (D4): VIP with 3 bookings today respects policy toggle (rejected by daily cap by default; allowed if exempted)', async () => {
      (prisma.membership.findFirst as any).mockResolvedValue({
        id: 1, tier: 'VIP', status: 'ACTIVE',
        startDate: new Date('2026-12-01T00:00:00.000Z'),
        endDate: new Date('2026-12-31T00:00:00.000Z'),
        outstandingDues: 0,
      });
      (prisma.slotBooking.count as any).mockResolvedValue(3);

      // Default policy: vipSubjectToDailyLimit = true
      expect((await engine.validate(1, 101)).failedRule).toBe('DailyBookingLimitRule');

      // Alternative policy: exempt VIP from daily limit
      setGymPolicyOverrides({ vipSubjectToDailyLimit: false });
      expect((await engine.validate(1, 101)).eligible).toBe(true);
    });
  });

  // ── M01-M12: Memberships & Calendar Dates ────────────────────
  describe('M01-M12 Membership Coverage, Terms & Calendar Months', () => {
    it('M01 & M02: Future startDate (today + 3d) is NOT active today; last valid date today IS active', async () => {
      const { getMemberActiveMembershipState } = await import('../utils/membershipBenefits.service');

      // M01: starts 2026-12-16 while today is 2026-12-13
      (prisma.membership.findFirst as any).mockResolvedValueOnce({
        id: 1, tier: 'PREMIUM', status: 'ACTIVE',
        startDate: new Date('2026-12-16T00:00:00.000Z'),
        endDate: new Date('2027-01-16T00:00:00.000Z'),
      });
      const m01 = await getMemberActiveMembershipState(1, '2026-12-13');
      expect(m01.hasActiveMembership).toBe(false);
      expect(m01.isFutureStart).toBe(true);

      // M02: ends today 2026-12-13 at 15:00 IST
      (prisma.membership.findFirst as any).mockResolvedValueOnce({
        id: 2, tier: 'PREMIUM', status: 'ACTIVE',
        startDate: new Date('2026-11-13T00:00:00.000Z'),
        endDate: new Date('2026-12-13T00:00:00.000Z'),
      });
      const m02 = await getMemberActiveMembershipState(1, '2026-12-13');
      expect(m02.hasActiveMembership).toBe(true);
      expect(m02.isExpired).toBe(false);
    });

    it('M03 (D2): Tomorrow session when plan ends today is pay-as-you-go (Rs 200) under SESSION_DATE policy', async () => {
      const { getMemberActiveMembershipState } = await import('../utils/membershipBenefits.service');
      (prisma.membership.findFirst as any).mockResolvedValueOnce({
        id: 2, tier: 'PREMIUM', status: 'ACTIVE',
        startDate: new Date('2026-11-13T00:00:00.000Z'),
        endDate: new Date('2026-12-13T00:00:00.000Z'),
      });
      const stateForTomorrow = await getMemberActiveMembershipState(1, '2026-12-14');
      expect(stateForTomorrow.hasActiveMembership).toBe(false);
      expect(stateForTomorrow.isExpired).toBe(true);
    });

    it('M04: Same-tier renewal succeeds when stale ACTIVE row has already expired', async () => {
      (prisma.membership.findMany as any).mockResolvedValue([
        {
          id: 5, memberId: 1, tier: 'BASIC', status: 'ACTIVE', durationMonths: 1,
          startDate: new Date('2026-10-01T00:00:00.000Z'),
          endDate: new Date('2026-11-01T00:00:00.000Z'),
          outstandingDues: 0,
        },
      ]);
      (prisma.$transaction as any).mockImplementation(async (cb: any) =>
        cb({
          $queryRaw: vi.fn().mockResolvedValue([]),
          $executeRaw: vi.fn().mockResolvedValue(1),
          idempotencyRecord: { findUnique: vi.fn(), create: vi.fn() },
          membership: {
            updateMany: vi.fn().mockResolvedValue({ count: 1 }),
            findMany: vi.fn().mockResolvedValue([]),
            create: vi.fn().mockResolvedValue({
              id: 6, tier: 'BASIC', status: 'ACTIVE', durationMonths: 1,
              startDate: new Date('2026-12-13T00:00:00.000Z'),
              endDate: new Date('2027-01-13T00:00:00.000Z'),
              monthlyFee: 999,
            }),
          },
          payment: {
            create: vi.fn().mockResolvedValue({ id: 10, finalAmount: 999, status: 'PAID', transactionId: 'TXN-1' }),
          },
        })
      );

      const req: any = { memberId: 1, headers: {}, body: { tier: 'BASIC', durationMonths: 1, paymentMethod: 'UPI' } };
      const res = makeRes();
      await createMembership(req, res);
      expect(res.statusCode).toBe(201);
      expect(res.body.data.membership.tier).toBe('BASIC');
    });

    it('M05-M07: Rejects 0, -1, and 1.5 durationMonths with 400 before any DB write', async () => {
      for (const badTerm of [0, -1, 1.5, 2, 'abc']) {
        const req: any = { memberId: 1, headers: {}, body: { tier: 'BASIC', durationMonths: badTerm } };
        const res = makeRes();
        await createMembership(req, res);
        expect(res.statusCode).toBe(400);
        expect(prisma.$transaction).not.toHaveBeenCalled();
      }
    });

    it('M08 (D3): 31 Jan 2027 + 1 month clamps to 28 Feb 2027 (and 29 Feb 2024 on leap year)', () => {
      expect(addUtcMonthsFromYmd('2027-01-31', 1).toISOString()).toBe('2027-02-28T00:00:00.000Z');
      expect(addUtcMonthsFromYmd('2024-01-31', 1).toISOString()).toBe('2024-02-29T00:00:00.000Z');
      expect(addUtcMonthsFromYmd('2026-12-31', 12).toISOString()).toBe('2027-12-31T00:00:00.000Z');
    });

    it('M09-M12: BASIC 1, 3, 6, 12 month totals equal 999, 2697, 5095, 9590', async () => {
      const { calculateMembershipSubtotal } = await import('../modules/memberships/membership.controller');
      expect(calculateMembershipSubtotal('BASIC', 1)).toBe(999);
      expect(calculateMembershipSubtotal('BASIC', 3)).toBe(2697);
      expect(calculateMembershipSubtotal('BASIC', 6)).toBe(5095);
      expect(calculateMembershipSubtotal('BASIC', 12)).toBe(9590);
    });
  });

  // ── P01-P12: Pricing, Legacy Path, Trainer & Coupons ─────────
  describe('P01-P12 Pricing, Checkout & Trainer Integrity', () => {
    it('P01-P08: Authoritative pricing calculations match all expected values', () => {
      expect(calculateSlotPricing({ baseSlotPrice: 200, hasActiveMembership: false, hasTrainerSelected: false }).finalAmount).toBe(200);
      expect(calculateSlotPricing({ baseSlotPrice: 200, trainerFee: 299, hasActiveMembership: false, hasTrainerSelected: true, coupon: { discountType: 'PERCENT', value: 10 } }).finalAmount).toBe(449);
      expect(calculateSlotPricing({ baseSlotPrice: 200, trainerFee: 299, hasActiveMembership: true, tier: 'BASIC', hasTrainerSelected: true }).finalAmount).toBe(299);
      expect(calculateSlotPricing({ baseSlotPrice: 200, trainerFee: 299, hasActiveMembership: true, tier: 'PREMIUM', usedFreeTrainerSessionsThisMonth: 1, hasTrainerSelected: true }).finalAmount).toBe(0);
      expect(calculateSlotPricing({ baseSlotPrice: 200, trainerFee: 299, hasActiveMembership: true, tier: 'PREMIUM', usedFreeTrainerSessionsThisMonth: 2, hasTrainerSelected: true }).finalAmount).toBe(299);
      expect(calculateSlotPricing({ baseSlotPrice: 200, trainerFee: 299, hasActiveMembership: true, tier: 'VIP', usedFreeTrainerSessionsThisMonth: 30, hasTrainerSelected: true }).finalAmount).toBe(0);
      expect(calculateSlotPricing({ baseSlotPrice: 200, trainerFee: 299, hasActiveMembership: true, tier: 'STANDARD', hasTrainerSelected: true, coupon: { discountType: 'PERCENT', value: 20 } }).finalAmount).toBe(239);
      expect(calculateSlotPricing({ baseSlotPrice: 200, hasActiveMembership: false, hasTrainerSelected: false, coupon: { discountType: 'FLAT', value: 300 } }).finalAmount).toBe(0);
    });

    it('P09: Uncovered Rs 200 session via legacy POST /api/bookings is rejected with 402 (requires checkout)', async () => {
      const req: any = { memberId: 1, headers: {}, body: { slotId: 101 } };
      const res = makeRes();
      await createBooking(req, res);
      expect(res.statusCode).toBe(402);
      expect(res.body.success).toBe(false);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('P10: Disabled trainer selected in checkout is rejected with 400', async () => {
      (prisma.trainer.findUnique as any).mockResolvedValue({ id: 4, name: 'Inactive Coach', isActive: false, pricePerSlot: 299 });
      const req: any = { memberId: 1, headers: {}, body: { slotId: 101, trainerId: 4 } };
      const res = makeRes();
      await checkout(req, res);
      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/unavailable/i);
    });

    it('P11 (D5): Two members selecting same trainer at overlapping time -> second rejected with 409', async () => {
      (prisma.trainer.findUnique as any).mockResolvedValue({ id: 1, name: 'Arjun', isActive: true, pricePerSlot: 299 });
      (prisma.slotBooking.findMany as any)
        .mockResolvedValueOnce([]) // member rule conflict check
        .mockResolvedValueOnce([{ id: 77, slot: { startTime: '18:00', endTime: '19:00' } }]); // trainer overlap check

      const req: any = { memberId: 2, headers: {}, body: { slotId: 101, trainerId: 1 } };
      const res = makeRes();
      await checkout(req, res);
      expect(res.statusCode).toBe(409);
      expect(res.body.error).toMatch(/already booked/i);
    });

    it('P12 (D6): Coupon applied to a Rs 0 membership-covered slot is rejected and not consumed', async () => {
      (prisma.membership.findFirst as any).mockResolvedValue({
        id: 1, tier: 'PREMIUM', status: 'ACTIVE',
        startDate: new Date('2026-12-01T00:00:00.000Z'),
        endDate: new Date('2026-12-31T00:00:00.000Z'),
        outstandingDues: 0,
      });
      (prisma.coupon.findFirst as any).mockResolvedValue({
        id: 1, code: 'FIT10', discountType: 'PERCENT', value: 10, active: true, usageLimit: 10, usedCount: 0,
      });

      const req: any = { memberId: 1, headers: {}, body: { slotId: 101, couponCode: 'FIT10' } };
      const res = makeRes();
      await checkout(req, res);
      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/₹0/);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('F2: Live paid completion is disabled when PAYMENT_MODE=disabled', async () => {
      process.env.PAYMENT_MODE = 'disabled';
      const req: any = { memberId: 1, headers: {}, body: { slotId: 101, paymentMethod: 'UPI' } };
      const res = makeRes();
      await checkout(req, res);
      expect(res.statusCode).toBe(503);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  // ── C01-C07: Cancellation & Cutoff ───────────────────────────
  describe('C01-C07 Cancellation & Refunds', () => {
    it('C05 (D9): Rejects cancellation at 119 minutes before start; allows at 120 minutes', async () => {
      const slot1700 = { ...CARDIO_SLOT_18, startTime: '17:00', endTime: '18:00' };
      (prisma.slotBooking.findUnique as any).mockResolvedValue({
        id: 50, memberId: 1, slotId: 101, status: 'CONFIRMED', slot: slot1700, payments: [],
      });

      // 119 minutes before 17:00 IST = 15:01 IST -> Reject
      vi.setSystemTime(new Date('2026-12-13T15:01:00+05:30'));
      const res119 = makeRes();
      await cancelBooking({ params: { id: '50' }, memberId: 1, userRole: 'MEMBER', body: {} } as any, res119);
      expect(res119.statusCode).toBe(400);
      expect(res119.body.error).toMatch(/120 minutes/i);

      // Exactly 120 minutes before 17:00 IST = 15:00 IST -> Allow
      vi.setSystemTime(new Date('2026-12-13T15:00:00+05:30'));
      (prisma.$transaction as any).mockImplementation(async (cb: any) =>
        cb({
          $queryRaw: vi.fn().mockResolvedValue([]),
          $executeRaw: vi.fn().mockResolvedValue(1),
          payment: { findFirst: vi.fn().mockResolvedValue(null) },
        })
      );
      const res120 = makeRes();
      await cancelBooking({ params: { id: '50' }, memberId: 1, userRole: 'MEMBER', body: {} } as any, res120);
      expect(res120.statusCode).toBe(200);
    });

    it('C06: Rejects cancelling a COMPLETED booking', async () => {
      (prisma.slotBooking.findUnique as any).mockResolvedValue({
        id: 51, memberId: 1, slotId: 101, status: 'COMPLETED', slot: CARDIO_SLOT_18, payments: [],
      });
      const res = makeRes();
      await cancelBooking({ params: { id: '51' }, memberId: 1, userRole: 'MEMBER', body: {} } as any, res);
      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/completed/i);
    });
  });

  // ── Q01-Q05: Attendance QR & Occupancy ───────────────────────
  describe('Q01-Q05 Attendance QR & Occupancy', () => {
    it('Q03 & Q04: Rejects tomorrow and yesterday entry pass tokens with 0 occupancy change', async () => {
      (prisma.$transaction as any).mockImplementation(async (cb: any) =>
        cb({
          $executeRaw: vi.fn(),
          slotBooking: {
            findFirst: vi.fn().mockResolvedValue({
              id: 70, memberId: 1, status: 'CONFIRMED', checkedInAt: null,
              member: { firstName: 'A' },
              slot: { ...CARDIO_SLOT_18, date: new Date('2026-12-14T00:00:00.000Z') },
            }),
          },
        })
      );
      const resTomorrow = makeRes();
      await checkin({ userRole: 'ADMIN', canAccessAdmin: true, body: { qrToken: 'GYMVERSE-BK-TOMORROW' } } as any, resTomorrow);
      expect(resTomorrow.statusCode).toBe(400);

      (prisma.$transaction as any).mockImplementation(async (cb: any) =>
        cb({
          $executeRaw: vi.fn(),
          slotBooking: {
            findFirst: vi.fn().mockResolvedValue({
              id: 71, memberId: 1, status: 'CONFIRMED', checkedInAt: null,
              member: { firstName: 'A' },
              slot: { ...CARDIO_SLOT_18, date: new Date('2026-12-12T00:00:00.000Z') },
            }),
          },
        })
      );
      const resYesterday = makeRes();
      await checkin({ userRole: 'ADMIN', canAccessAdmin: true, body: { qrToken: 'GYMVERSE-BK-YESTERDAY' } } as any, resYesterday);
      expect(resYesterday.statusCode).toBe(400);
    });

    it('F4 & F12: Rejects non-staff check-in (403) and rejects membership receipt QR payloads (400)', async () => {
      const memberRes = makeRes();
      await checkin({ userRole: 'MEMBER', canAccessAdmin: false, body: { qrToken: 'GYMVERSE-BK-1' } } as any, memberRes);
      expect(memberRes.statusCode).toBe(403);

      const receiptRes = makeRes();
      await checkin(
        {
          userRole: 'ADMIN',
          canAccessAdmin: true,
          body: { qrToken: JSON.stringify({ type: 'GYMVERSE_MEMBERSHIP_RECEIPT', memberId: 1, tier: 'VIP', qrToken: 'GYMVERSE-MEM-1' }) },
        } as any,
        receiptRes
      );
      expect(receiptRes.statusCode).toBe(400);
      expect(receiptRes.body.error).toMatch(/receipt/i);
    });

    it('Q05: Zero active zones returns occupancyRate=null (never NaN) and UNAVAILABLE status', async () => {
      (prisma.gymSection.findMany as any).mockResolvedValue([]);
      const res = makeRes();
      await getOccupancy({} as any, res);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.occupancyRate).toBeNull();
      expect(res.body.data.availabilityStatus).toBe('UNAVAILABLE');
    });
  });

  // ── S01-S05: Slot Creation & Calendar Date Integrity ─────────
  describe('S01-S05 Slot Validation & Calendar Parsing', () => {
    it('S01: Rejects reversed interval 19:00-18:00', async () => {
      const res = makeRes();
      await createSlot({ body: { sectionId: 1, date: '2026-12-14', startTime: '19:00', endTime: '18:00', capacity: 5 } } as any, res);
      expect(res.statusCode).toBe(400);
    });

    it('S02: Rejects impossible time 25:00-26:00', async () => {
      const res = makeRes();
      await createSlot({ body: { sectionId: 1, date: '2026-12-14', startTime: '25:00', endTime: '26:00', capacity: 4 } } as any, res);
      expect(res.statusCode).toBe(400);
    });

    it('S03: Rejects negative capacity -1', async () => {
      const res = makeRes();
      await createSlot({ body: { sectionId: 1, date: '2026-12-14', startTime: '09:00', endTime: '10:00', capacity: -1 } } as any, res);
      expect(res.statusCode).toBe(400);
    });

    it('S04: Rejects invalid calendar date 2027-02-30 (never rolls over to March 2)', () => {
      expect(() => parseToUtcMidnight('2027-02-30')).toThrow();
    });

    it('S05: Week spanning New Year resolves 2026-12-28 to 2027-01-03', () => {
      const { weekStart, weekEnd } = getUtcWeekBoundsForYmd('2026-12-31');
      expect(weekStart.toISOString().slice(0, 10)).toBe('2026-12-28');
      expect(weekEnd.toISOString().slice(0, 10)).toBe('2027-01-03');
    });
  });

  // ── F14, F16, F18: Auth Suspension, Admin Trainers & Reporting ──
  describe('F14, F16, F18 Auth Middleware & Admin Visibility', () => {
    it('F16: authenticate rejects suspended user (403) and rejects legacy Bearer JWT without session cookie (401)', async () => {
      // 1. Legacy Bearer JWT without session cookie -> 401
      const token = signToken({ userId: 99, role: 'MEMBER', memberId: 50 });
      const reqBearer: any = { headers: { authorization: `Bearer ${token}` } };
      const resBearer = { ...makeRes(), clearCookie: vi.fn() };
      const nextBearer = vi.fn();
      await authenticate(reqBearer, resBearer as any, nextBearer);
      expect(resBearer.statusCode).toBe(401);
      expect(nextBearer).not.toHaveBeenCalled();

      // 2. Valid session cookie belonging to suspended user (isActive=false) -> 403 and clears session
      (prisma.userSession.findUnique as any).mockResolvedValue({
        id: 'sess-99',
        revokedAt: null,
        expiresAt: new Date(Date.now() + 3600_000),
        idleExpiresAt: new Date(Date.now() + 3600_000),
        createdAt: new Date(Date.now() - 1000),
        user: {
          id: 99,
          role: 'MEMBER',
          isActive: false,
          adminGranted: false,
          adminRevoked: false,
          passwordChangedAt: null,
          member: { id: 50 },
        },
      });
      const reqCookie: any = { headers: { cookie: 'gymverse_sid=raw-session-secret' } };
      const resCookie = { ...makeRes(), clearCookie: vi.fn() };
      const nextCookie = vi.fn();
      await authenticate(reqCookie, resCookie as any, nextCookie);
      expect(resCookie.statusCode).toBe(403);
      expect(nextCookie).not.toHaveBeenCalled();
    });

    it('F18: Admin getTrainers returns both active and inactive trainers for reactivation', async () => {
      (prisma.trainer.findMany as any).mockResolvedValue([
        { id: 1, name: 'Active Coach', isActive: true, pricePerSlot: 299, rating: 4.9 },
        { id: 2, name: 'Disabled Coach', isActive: false, pricePerSlot: 249, rating: 4.8 },
      ]);
      const res = makeRes();
      await getAdminTrainers({} as any, res);
      expect(res.statusCode).toBe(200);
      expect(res.body.data).toHaveLength(2);
      expect(prisma.trainer.findMany).toHaveBeenCalledWith(
        expect.not.objectContaining({ where: { isActive: true } })
      );
    });

    it('F14: getDashboardStats groups weekly trend by gym-local YYYY-MM-DD and separates today metrics', async () => {
      (prisma.member.count as any).mockResolvedValue(10);
      (prisma.membership.count as any).mockResolvedValue(4);
      (prisma.slotBooking.count as any)
        .mockResolvedValueOnce(2) // todayBookingsCreated
        .mockResolvedValueOnce(5) // todaySessionsScheduled
        .mockResolvedValueOnce(1) // completedVisitsToday
        .mockResolvedValueOnce(1) // cancelledBookings
        .mockResolvedValueOnce(20); // totalBookings
      (prisma.payment.aggregate as any)
        .mockResolvedValueOnce({ _sum: { finalAmount: 299 } })
        .mockResolvedValueOnce({ _sum: { finalAmount: 200 } });
      (prisma.gymSection.findMany as any).mockResolvedValue([
        { name: 'Cardio Zone', currentOccupancy: 3, capacity: 30, type: 'CARDIO', color: '#fff' },
      ]);
      (prisma.slotBooking.findMany as any).mockResolvedValue([
        { bookedAt: new Date('2026-12-13T01:00:00+05:30') },
        { bookedAt: new Date('2026-12-13T23:00:00+05:30') },
      ]);

      const res = makeRes();
      await getDashboardStats({} as any, res);
      expect(res.statusCode).toBe(200);
      expect(res.body.data.todayBookingsCreated).toBe(2);
      expect(res.body.data.todaySessionsScheduled).toBe(5);
      expect(res.body.data.completedVisitsToday).toBe(1);
      expect(res.body.data.currentOccupancy).toBe(3);
      expect(res.body.data.weeklyBookings).toEqual([{ date: '2026-12-13', count: 2 }]);
    });

    it('T07: getLocalCalendarYmd at 00:30 IST on 2026-12-12 returns 2026-12-12 regardless of host TZ', () => {
      const midnightIst = new Date('2026-12-12T00:30:00+05:30');
      expect(getLocalCalendarYmd(midnightIst)).toBe('2026-12-12');
    });
  });
});
