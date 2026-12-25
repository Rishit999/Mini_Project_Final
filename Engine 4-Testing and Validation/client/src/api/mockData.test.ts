import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { addDays, format, startOfDay } from 'date-fns';
import {
  getMockResponse,
  saveStoredBookings,
  saveStoredMembership,
  saveStoredRules,
} from './mockData';

function setActiveUser(email: string) {
  localStorage.setItem(
    'gymverse-auth',
    JSON.stringify({
      state: {
        token: `token-${email}`,
        user: { id: 10, email, role: 'MEMBER' },
        member: { id: 10, firstName: 'Test', lastName: 'User', phone: '+91-9999999999' },
        isAuthenticated: true,
      },
      version: 0,
    })
  );
}

function setPlan(email: string, tier: string, daysValid = 30) {
  saveStoredMembership(
    {
      id: 1,
      tier,
      status: 'ACTIVE',
      startDate: new Date().toISOString(),
      endDate: addDays(new Date(), daysValid).toISOString(),
      monthlyFee: 999,
      outstandingDues: 0,
    },
    email
  );
}

describe('Demo / Mock Mode — Membership Benefits & Free Trainer Flow', () => {
  beforeEach(() => {
    localStorage.clear();
    // Pin to a Monday so d0..d2 stay inside a single Monday-to-Sunday week
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 7, 10, 0, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('No-plan user (pay-as-you-go): books any zone, pays slot+trainer-coupon, counts as revenue, cancels with refund', () => {
    const email = 'noplan@test.com';
    setActiveUser(email);
    saveStoredMembership(null, email);
    saveStoredBookings([], email);

    // Weight Training (101) is eligible for pay-as-you-go
    const elig = getMockResponse('POST', '/api/bookings/check-eligibility', { slotId: 101 });
    expect(elig.data.data.eligible).toBe(true);

    const summaryBefore = getMockResponse('GET', '/api/admin/payments/summary').data.data;

    // Checkout slot (Rs. 200) + Trainer 1 (Rs. 299) = 499; FIT10 = 10% (50) -> 449
    const checkout = getMockResponse('POST', '/api/bookings/checkout', {
      slotId: 101,
      trainerId: 1,
      couponCode: 'FIT10',
      paymentMethod: 'UPI',
    });
    expect(checkout.status).toBe(201);
    expect(checkout.data.data.booking.bookingType).toBe('PAY_AS_YOU_GO');
    expect(checkout.data.data.payment.amount).toBe(499);
    expect(checkout.data.data.payment.discount).toBe(50);
    expect(checkout.data.data.payment.finalAmount).toBe(449);
    expect(checkout.data.data.payment.notes).toContain('Pay-as-you-go');

    const summaryAfterPay = getMockResponse('GET', '/api/admin/payments/summary').data.data;
    expect(summaryAfterPay.totalRevenue).toBe(summaryBefore.totalRevenue + 449);

    const adminPayments = getMockResponse('GET', '/api/admin/payments').data.data;
    expect(adminPayments[0].notes).toContain('Pay-as-you-go');

    // Cancelling refunds the paid amount
    const cancelRes = getMockResponse('PUT', `/api/bookings/${checkout.data.data.booking.id}/cancel`, {
      reason: 'Change of plans',
    });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.data.refundedAmount).toBe(449);

    const summaryAfterCancel = getMockResponse('GET', '/api/admin/payments/summary').data.data;
    expect(summaryAfterCancel.refunds).toBe(summaryBefore.refunds + 449);
  });

  it('Non-member cannot book a past date and is limited by global MAX_BOOKINGS_PER_WEEK', () => {
    const email = 'payg-limits@test.com';
    setActiveUser(email);
    saveStoredMembership(null, email);
    saveStoredBookings([], email);

    // Past date check
    const yesterdayStr = format(addDays(startOfDay(new Date()), -1), 'yyyy-MM-dd');
    expect(getMockResponse('GET', '/api/slots/by-date', { date: yesterdayStr }).data.data).toEqual([]);
    const pastElig = getMockResponse('POST', '/api/bookings/check-eligibility', {
      slotId: 101,
      slotDate: yesterdayStr,
    });
    expect(pastElig.data.data.eligible).toBe(false);
    expect(pastElig.data.data.failedRule).toBe('AdvanceBookingWindowRule');

    // Enforce global MAX_BOOKINGS_PER_WEEK = 2
    saveStoredRules([
      { id: 1, ruleKey: 'MAX_BOOKINGS_PER_DAY', ruleValue: '5', isActive: true },
      { id: 2, ruleKey: 'MAX_BOOKINGS_PER_WEEK', ruleValue: '2', isActive: true },
      { id: 3, ruleKey: 'BOOKING_ADVANCE_DAYS', ruleValue: '7', isActive: true },
      { id: 4, ruleKey: 'MAX_OUTSTANDING_DUES', ruleValue: '0', isActive: true },
    ]);

    const d0 = getMockResponse('GET', '/api/slots/by-date', { date: format(startOfDay(new Date()), 'yyyy-MM-dd') }).data.data;
    const distinctD0 = Array.from(new Map(d0.map((s: any) => [s.startTime, s])).values()) as any[];
    expect(getMockResponse('POST', '/api/bookings/checkout', { slotId: distinctD0[0].id, paymentMethod: 'UPI' }).status).toBe(201);
    expect(getMockResponse('POST', '/api/bookings/checkout', { slotId: distinctD0[1].id, paymentMethod: 'UPI' }).status).toBe(201);

    const third = getMockResponse('POST', '/api/bookings/checkout', { slotId: distinctD0[2].id, paymentMethod: 'UPI' });
    expect(third.status).toBe(422);
    expect(third.data.failedRule).toBe('WeeklyBookingLimitRule');
    expect(third.data.reason).toContain('2');
  });

  it('Expired member is treated as pay-as-you-go (all zones open, charged base slot price, no free trainer)', () => {
    const email = 'expired-member@test.com';
    setActiveUser(email);
    saveStoredMembership(
      {
        id: 5,
        tier: 'BASIC',
        status: 'ACTIVE',
        startDate: addDays(new Date(), -40).toISOString(),
        endDate: addDays(new Date(), -2).toISOString(),
        monthlyFee: 999,
        outstandingDues: 0,
      },
      email
    );
    saveStoredBookings([], email);

    // Weight Training (101) allowed for expired BASIC user because they are pay-as-you-go
    const elig = getMockResponse('POST', '/api/bookings/check-eligibility', { slotId: 101 });
    expect(elig.data.data.eligible).toBe(true);

    const checkout = getMockResponse('POST', '/api/bookings/checkout', {
      slotId: 101,
      trainerId: 1,
      paymentMethod: 'CARD',
    });
    expect(checkout.status).toBe(201);
    expect(checkout.data.data.payment.finalAmount).toBe(499);
    expect(checkout.data.data.payment.freeTrainerSessionUsed).toBe(false);
    expect(checkout.data.data.booking.bookingType).toBe('PAY_AS_YOU_GO');
  });

  it('Deterministic per-date slots: each date has its own booked counts, remains stable on reload, and Wednesday booking only affects Wednesday', () => {
    const email = 'perdate@test.com';
    setActiveUser(email);
    setPlan(email, 'PREMIUM');
    saveStoredBookings([], email);

    const tueSlots1 = getMockResponse('GET', '/api/slots/by-date', { date: '2026-12-08' }).data.data;
    const wedSlots1 = getMockResponse('GET', '/api/slots/by-date', { date: '2026-12-09' }).data.data;
    const thuSlots1 = getMockResponse('GET', '/api/slots/by-date', { date: '2026-12-10' }).data.data;

    // Reloading Wednesday returns exact same counts
    const wedSlotsReload = getMockResponse('GET', '/api/slots/by-date', { date: '2026-12-09' }).data.data;
    expect(wedSlotsReload.map((s: any) => s.bookedCount)).toEqual(wedSlots1.map((s: any) => s.bookedCount));

    // Different dates produce different bookedCount distributions
    expect(tueSlots1.map((s: any) => s.bookedCount)).not.toEqual(wedSlots1.map((s: any) => s.bookedCount));
    expect(wedSlots1.map((s: any) => s.bookedCount)).not.toEqual(thuSlots1.map((s: any) => s.bookedCount));

    // Book a slot on Wednesday (2026-12-09)
    const wedTarget = wedSlots1[0];
    const checkout = getMockResponse('POST', '/api/bookings/checkout', {
      slotId: wedTarget.id,
      paymentMethod: 'MEMBERSHIP',
    });
    expect(checkout.status).toBe(201);

    const tueAfter = getMockResponse('GET', '/api/slots/by-date', { date: '2026-12-08' }).data.data;
    const wedAfter = getMockResponse('GET', '/api/slots/by-date', { date: '2026-12-09' }).data.data;
    const thuAfter = getMockResponse('GET', '/api/slots/by-date', { date: '2026-12-10' }).data.data;

    expect(wedAfter[0].bookedCount).toBe(wedTarget.bookedCount + 1);
    expect(tueAfter.map((s: any) => s.bookedCount)).toEqual(tueSlots1.map((s: any) => s.bookedCount));
    expect(thuAfter.map((s: any) => s.bookedCount)).toEqual(thuSlots1.map((s: any) => s.bookedCount));

    // Past date returns empty
    expect(getMockResponse('GET', '/api/slots/by-date', { date: '2026-12-06' }).data.data).toEqual([]);
  });

  it('BASIC user: Cardio 1..5 free with method MEMBERSHIP, blocked on 6th with Monday message, cancel restores count with no refund', () => {
    const email = 'basic@test.com';
    setActiveUser(email);
    setPlan(email, 'basic'); // case-insensitive
    saveStoredBookings([], email);

    // Weight Training (101) rejected
    const weightsElig = getMockResponse('POST', '/api/bookings/check-eligibility', { slotId: 101 });
    expect(weightsElig.data.data.eligible).toBe(false);
    expect(weightsElig.data.data.reason).toBe('Your BASIC plan includes Cardio Zone only. Upgrade to book this zone.');

    // Book 5 Cardio slots across 3 days (Cardio template IDs: 102 at 07:30, 106 at 20:00)
    const d0 = getMockResponse('GET', '/api/slots/by-date', { date: format(startOfDay(new Date()), 'yyyy-MM-dd') }).data.data;
    const d1 = getMockResponse('GET', '/api/slots/by-date', { date: format(addDays(startOfDay(new Date()), 1), 'yyyy-MM-dd') }).data.data;
    const d2 = getMockResponse('GET', '/api/slots/by-date', { date: format(addDays(startOfDay(new Date()), 2), 'yyyy-MM-dd') }).data.data;

    const cardioIds = [
      d0.find((s: any) => s.startTime === '07:30').id,
      d0.find((s: any) => s.startTime === '20:00').id,
      d1.find((s: any) => s.startTime === '07:30').id,
      d1.find((s: any) => s.startTime === '20:00').id,
      d2.find((s: any) => s.startTime === '07:30').id,
    ];

    let secondBookingId = 0;
    for (let i = 0; i < cardioIds.length; i++) {
      const res = getMockResponse('POST', '/api/bookings/checkout', {
        slotId: cardioIds[i],
        trainerId: i === 0 ? 1 : null,
        paymentMethod: i === 0 ? 'UPI' : 'MEMBERSHIP',
      });
      expect(res.status).toBe(201);
      if (i === 0) {
        // BASIC + Trainer (299): slot is free (0), only trainer fee charged
        expect(res.data.data.payment.freeTrainerSessionUsed).toBe(false);
        expect(res.data.data.payment.amount).toBe(299);
        expect(res.data.data.payment.finalAmount).toBe(299);
      } else {
        if (i === 1) secondBookingId = res.data.data.booking.id;
        expect(res.data.data.payment.amount).toBe(0);
        expect(res.data.data.payment.finalAmount).toBe(0);
        expect(res.data.data.payment.method).toBe('MEMBERSHIP');
        expect(res.data.data.payment.notes).toContain('Included in BASIC membership');
      }
    }

    // 6th booking in the same week is blocked with clear Monday reset message
    const sixthId = d2.find((s: any) => s.startTime === '20:00').id;
    const sixth = getMockResponse('POST', '/api/bookings/checkout', { slotId: sixthId, paymentMethod: 'MEMBERSHIP' });
    expect(sixth.status).toBe(422);
    expect(sixth.data.failedRule).toBe('WeeklyBookingLimitRule');
    expect(sixth.data.reason).toBe('You have used all 5 bookings included in your BASIC plan this week. Your allowance resets on Monday, or upgrade your plan.');

    const summaryBeforeCancel = getMockResponse('GET', '/api/admin/payments/summary');
    const refundsBeforeCancel = summaryBeforeCancel.data.data.refunds;

    // Cancel second (free) booking -> no refund created (refundedAmount = 0), weekly count restored
    const cancelRes = getMockResponse('PUT', `/api/bookings/${secondBookingId}/cancel`, { reason: 'Change of plans' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.data.refundedAmount).toBe(0);

    const summaryAfterCancel = getMockResponse('GET', '/api/admin/payments/summary');
    expect(summaryAfterCancel.data.data.refunds).toBe(refundsBeforeCancel);

    // Now the 6th slot succeeds for free
    const retrySixth = getMockResponse('POST', '/api/bookings/checkout', { slotId: sixthId, paymentMethod: 'MEMBERSHIP' });
    expect(retrySixth.status).toBe(201);
    expect(retrySixth.data.data.payment.finalAmount).toBe(0);
    expect(retrySixth.data.data.payment.method).toBe('MEMBERSHIP');
  });

  it('PREMIUM user: slots free, first 2 trainer sessions free then only trainer fee (299), cancel restores free session, 7-day window', () => {
    const email = 'premium@test.com';
    setActiveUser(email);
    setPlan(email, 'Premium');
    saveStoredBookings([], email);

    const d0 = getMockResponse('GET', '/api/slots/by-date', { date: format(startOfDay(new Date()), 'yyyy-MM-dd') }).data.data;
    const distinctD0 = Array.from(new Map(d0.map((s: any) => [s.startTime, s])).values()) as any[];
    const d6 = getMockResponse('GET', '/api/slots/by-date', { date: format(addDays(startOfDay(new Date()), 6), 'yyyy-MM-dd') }).data.data;
    const d7Res = getMockResponse('GET', '/api/slots/by-date', { date: format(addDays(startOfDay(new Date()), 7), 'yyyy-MM-dd') }).data.data;
    expect(d7Res).toEqual([]);

    // 1st trainer booking: slot free + trainer free -> 0, method MEMBERSHIP
    const b1 = getMockResponse('POST', '/api/bookings/checkout', {
      slotId: distinctD0[0].id,
      trainerId: 1,
      paymentMethod: 'MEMBERSHIP',
    });
    expect(b1.status).toBe(201);
    expect(b1.data.data.payment.freeTrainerSessionUsed).toBe(true);
    expect(b1.data.data.payment.amount).toBe(0);
    expect(b1.data.data.payment.finalAmount).toBe(0);
    expect(b1.data.data.payment.method).toBe('MEMBERSHIP');

    // 2nd trainer booking: still free -> 0
    const b2 = getMockResponse('POST', '/api/bookings/checkout', {
      slotId: distinctD0[1].id,
      trainerId: 2,
      paymentMethod: 'MEMBERSHIP',
    });
    expect(b2.status).toBe(201);
    expect(b2.data.data.payment.freeTrainerSessionUsed).toBe(true);
    expect(b2.data.data.payment.finalAmount).toBe(0);
    expect(b2.data.data.payment.method).toBe('MEMBERSHIP');

    // Benefits status shows 0 free trainer sessions left
    const statusAfter2 = getMockResponse('GET', '/api/bookings/benefits-status');
    expect(statusAfter2.data.data.freeTrainerRemainingThisMonth).toBe(0);

    // 3rd trainer booking (6 days ahead): slot free, only trainer fee (299) charged
    const b3 = getMockResponse('POST', '/api/bookings/checkout', {
      slotId: d6[0].id,
      trainerId: 1,
      paymentMethod: 'UPI',
    });
    expect(b3.status).toBe(201);
    expect(b3.data.data.payment.freeTrainerSessionUsed).toBe(false);
    expect(b3.data.data.payment.amount).toBe(299);
    expect(b3.data.data.payment.finalAmount).toBe(299);
    expect(b3.data.data.payment.method).toBe('UPI');

    // 7 days ahead is rejected
    const d7SlotId = 7000 + (d0[0].id % 1000);
    const d7Check = getMockResponse('POST', '/api/bookings/check-eligibility', { slotId: d7SlotId });
    expect(d7Check.data.data.eligible).toBe(false);
    expect(d7Check.data.data.failedRule).toBe('AdvanceBookingWindowRule');

    // Cancel b1 -> restores 1 free trainer session!
    getMockResponse('PUT', `/api/bookings/${b1.data.data.booking.id}/cancel`, { reason: 'Change of plans' });
    const statusAfterCancel = getMockResponse('GET', '/api/bookings/benefits-status');
    expect(statusAfterCancel.data.data.freeTrainerRemainingThisMonth).toBe(1);
  });

  it('VIP user: unlimited bookings & exclusive zones, ₹0 PAID method MEMBERSHIP, unlimited trainer, 7-day window', () => {
    const email = 'vip@test.com';
    setActiveUser(email);
    setPlan(email, 'vip');
    saveStoredBookings([], email);

    const d6 = getMockResponse('GET', '/api/slots/by-date', { date: format(addDays(startOfDay(new Date()), 6), 'yyyy-MM-dd') }).data.data;
    const res = getMockResponse('POST', '/api/bookings/checkout', {
      slotId: d6[0].id,
      trainerId: 4,
    });
    expect(res.status).toBe(201);
    expect(res.data.data.payment.status).toBe('PAID');
    expect(res.data.data.payment.method).toBe('MEMBERSHIP');
    expect(res.data.data.payment.amount).toBe(0);
    expect(res.data.data.payment.finalAmount).toBe(0);
    expect(res.data.data.payment.freeTrainerSessionUsed).toBe(true);
    expect(res.data.data.qrToken).toBeTruthy();

    // Cancel returns 0 with no refund created
    const cancelRes = getMockResponse('PUT', `/api/bookings/${res.data.data.booking.id}/cancel`, { reason: 'Other' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.data.refundedAmount).toBe(0);
  });

  it('STANDARD user: all zones free (method MEMBERSHIP), trainer fee only (with coupon on trainer fee)', () => {
    const email = 'standard@test.com';
    setActiveUser(email);
    setPlan(email, 'STANDARD');
    saveStoredBookings([], email);

    const d0 = getMockResponse('GET', '/api/slots/by-date', { date: format(startOfDay(new Date()), 'yyyy-MM-dd') }).data.data;
    const distinctD0 = Array.from(new Map(d0.map((s: any) => [s.startTime, s])).values()) as any[];

    // Booking without trainer is Rs. 0 and method MEMBERSHIP
    const freeRes = getMockResponse('POST', '/api/bookings/checkout', {
      slotId: distinctD0[1].id,
    });
    expect(freeRes.status).toBe(201);
    expect(freeRes.data.data.payment.finalAmount).toBe(0);
    expect(freeRes.data.data.payment.method).toBe('MEMBERSHIP');

    // Booking with trainer charges only trainer fee (249); FIT10 = 10% of 249 = 25 -> 224
    const trainerRes = getMockResponse('POST', '/api/bookings/checkout', {
      slotId: distinctD0[0].id,
      trainerId: 2, // 249
      couponCode: 'FIT10',
      paymentMethod: 'UPI',
    });
    expect(trainerRes.status).toBe(201);
    expect(trainerRes.data.data.payment.amount).toBe(249);
    expect(trainerRes.data.data.payment.freeTrainerSessionUsed).toBe(false);
    expect(trainerRes.data.data.payment.discount).toBe(25);
    expect(trainerRes.data.data.payment.finalAmount).toBe(224);
  });
});

describe('Demo / Mock Mode — TEAM_ADMINS accounts & Dashboard endpoints', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  const teamAdmins = [
    ['niranjan@gmail.com', '1452006'],
    ['rishit@gmail.com', '2852005'],
    ['akash@gmail.com', '1752006'],
    ['gaurav@gmail.com', '3052006'],
  ] as const;

  it('authenticates all TEAM_ADMINS case-insensitively on admin login, rejects wrong passwords & member login, and blocks duplicate registration', () => {
    const seenIds = new Set<number>();

    for (const [email, password] of teamAdmins) {
      const ok = getMockResponse('POST', '/api/auth/admin/login', {
        email: ` ${email.toUpperCase()} `,
        password,
      });
      expect(ok.status).toBe(200);
      expect(ok.data.data.user.role).toBe('ADMIN');
      expect(ok.data.data.user.email).toBe(email);
      expect(ok.data.data.token).toMatch(new RegExp(`^jwt-token-${email}-`));
      expect(seenIds.has(ok.data.data.user.id)).toBe(false);
      seenIds.add(ok.data.data.user.id);

      const bad = getMockResponse('POST', '/api/auth/admin/login', { email, password: 'wrong' });
      expect(bad.status).toBe(401);

      const memberPortal = getMockResponse('POST', '/api/auth/login', { email, password });
      expect(memberPortal.status).toBe(403);

      const reg = getMockResponse('POST', '/api/auth/register', { email: email.toUpperCase(), password });
      expect(reg.status).toBe(409);
    }

    // admin@gymverse.com and demo@gymverse.com continue working
    const adminOk = getMockResponse('POST', '/api/auth/admin/login', {
      email: 'admin@gymverse.com',
      password: 'admin123',
    });
    expect(adminOk.status).toBe(200);
    expect(adminOk.data.data.user.role).toBe('ADMIN');
    expect(seenIds.has(adminOk.data.data.user.id)).toBe(false);

    const demoOk = getMockResponse('POST', '/api/auth/login', {
      email: 'demo@gymverse.com',
      password: 'member123',
    });
    expect(demoOk.status).toBe(200);
    expect(demoOk.data.data.user.role).toBe('MEMBER');
    expect(seenIds.has(demoOk.data.data.user.id)).toBe(false);
  });

  it('loads Admin Dashboard endpoints (including all-user /bookings) for TEAM_ADMINS and Member Dashboard endpoints for demo member', () => {
    // Seed demo member bookings first
    setActiveUser('demo@gymverse.com');
    expect(getMockResponse('GET', '/api/members/2/stats').status).toBe(200);
    expect(getMockResponse('GET', '/api/memberships').status).toBe(200);
    expect(getMockResponse('GET', '/api/achievements/member/2').status).toBe(200);
    const demoBookings = getMockResponse('GET', '/api/bookings');
    expect(demoBookings.status).toBe(200);
    expect(demoBookings.data.data.length).toBeGreaterThan(0);

    // Log in as a TEAM_ADMINS account and verify Admin Dashboard endpoints + all-user bookings
    const loginRes = getMockResponse('POST', '/api/auth/admin/login', {
      email: 'niranjan@gmail.com',
      password: '1452006',
    });
    localStorage.setItem(
      'gymverse-auth',
      JSON.stringify({
        state: {
          token: loginRes.data.data.token,
          user: loginRes.data.data.user,
          isAuthenticated: true,
        },
        version: 0,
      })
    );

    expect(getMockResponse('GET', '/api/admin/dashboard').status).toBe(200);
    expect(getMockResponse('GET', '/api/admin/rules').status).toBe(200);
    expect(getMockResponse('GET', '/api/members').status).toBe(200);
    const adminBookings = getMockResponse('GET', '/api/bookings');
    expect(adminBookings.status).toBe(200);
    expect(adminBookings.data.data.length).toBeGreaterThan(0);
    expect(getMockResponse('GET', '/api/admin/payments').status).toBe(200);
    expect(getMockResponse('GET', '/api/admin/payments/summary').status).toBe(200);
    expect(getMockResponse('GET', '/api/admin/coupons').status).toBe(200);
    expect(getMockResponse('GET', '/api/admin/trainers').status).toBe(200);
  });
});

describe('Demo / Mock Mode — Live Gym Occupancy', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    // 18:30 local time (any slot today counts toward today's occupancy, 0 walk-in baseline)
    vi.setSystemTime(new Date(2026, 11, 7, 18, 30, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('updates each zone on today booking/cancel, tracks tomorrow as upcomingBooked, sums across users, and matches admin dashboard', () => {
    const getSection = (id: number) =>
      getMockResponse('GET', '/api/gym/occupancy').data.data.sections.find(
        (s: any) => s.id === id
      );

    // 1. User 1 books any Weight Training slot today (slot 101: 06:00-07:00) -> Weight Training goes up by 1
    const user1 = 'user1-occ@test.com';
    setActiveUser(user1);
    saveStoredMembership(null, user1);
    saveStoredBookings([], user1);

    // Initially zero real bookings across users -> all zones 0
    expect(getMockResponse('GET', '/api/gym/occupancy').data.data.totalOccupancy).toBe(0);

    const beforeWeights = getSection(2).currentOccupancy;
    expect(getMockResponse('POST', '/api/bookings/checkout', { slotId: 101, paymentMethod: 'UPI' }).status).toBe(201);
    expect(getSection(2).currentOccupancy).toBe(beforeWeights + 1);

    // 2. Book a slot today in Cardio (102: 07:30) and Yoga (06:30, distinct startTime) -> each goes up by 1;
    //    User 2 books Personal Training (104) today (respecting MAX_BOOKINGS_PER_DAY=3 per user)
    const todayYmd = format(startOfDay(new Date()), 'yyyy-MM-dd');
    const yogaSlot = getMockResponse('GET', '/api/slots/by-date', { date: todayYmd, sectionId: 3 }).data.data.find(
      (s: any) => s.startTime === '06:30'
    );
    const cardioRes = getMockResponse('POST', '/api/bookings/checkout', { slotId: 102, paymentMethod: 'UPI' });
    const yogaRes = getMockResponse('POST', '/api/bookings/checkout', { slotId: yogaSlot.id, paymentMethod: 'UPI' });
    expect(cardioRes.status).toBe(201);
    expect(yogaRes.status).toBe(201);

    const user2 = 'user2-occ@test.com';
    setActiveUser(user2);
    saveStoredMembership(null, user2);
    saveStoredBookings([], user2);
    const ptRes = getMockResponse('POST', '/api/bookings/checkout', { slotId: 104, paymentMethod: 'UPI' });
    expect(ptRes.status).toBe(201);

    expect(getSection(1).currentOccupancy).toBe(1);
    expect(getSection(2).currentOccupancy).toBe(1);
    expect(getSection(3).currentOccupancy).toBe(1);
    expect(getSection(4).currentOccupancy).toBe(1);

    // 3. Cancel Cardio (as user1) -> Cardio goes down by 1
    setActiveUser(user1);
    const cancelCardio = getMockResponse('PUT', `/api/bookings/${cardioRes.data.data.booking.id}/cancel`, {
      reason: 'Change of plans',
    });
    expect(cancelCardio.status).toBe(200);
    expect(getSection(1).currentOccupancy).toBe(0);

    // 4. Booking for tomorrow (slot 1104 = tomorrow PT) does not raise today's count, increases upcomingBooked
    const tomorrowPt = getMockResponse('POST', '/api/bookings/checkout', { slotId: 1104, paymentMethod: 'UPI' });
    expect(tomorrowPt.status).toBe(201);
    expect(getSection(4).currentOccupancy).toBe(1);
    expect(getSection(4).upcomingBooked).toBe(1);

    // 5. Another user books today in Personal Training (104) -> raises PT count again & matches Admin Dashboard
    const user3 = 'user3-occ@test.com';
    setActiveUser(user3);
    saveStoredMembership(null, user3);
    saveStoredBookings([], user3);
    const user3Pt = getMockResponse('POST', '/api/bookings/checkout', { slotId: 104, paymentMethod: 'UPI' });
    expect(user3Pt.status).toBe(201);
    expect(getSection(4).currentOccupancy).toBe(2);

    const liveSections = getMockResponse('GET', '/api/gym/occupancy').data.data.sections;
    const adminSections = getMockResponse('GET', '/api/admin/dashboard').data.data.sections;
    expect(adminSections).toEqual(liveSections);
  });

  it('varies slot counts across Mon, Sat, Sun, and neighbouring weekdays, while past bookings remain in History', () => {
    vi.setSystemTime(new Date(2026, 11, 25, 10, 0, 0)); // Fri 2026-12-25

    const friSlots = getMockResponse('GET', '/api/slots/by-date', { date: '2026-12-25' }).data.data;
    const satSlots = getMockResponse('GET', '/api/slots/by-date', { date: '2026-12-26' }).data.data;
    const sunSlots = getMockResponse('GET', '/api/slots/by-date', { date: '2026-12-27' }).data.data;
    const monSlots = getMockResponse('GET', '/api/slots/by-date', { date: '2026-12-28' }).data.data;
    const tueSlots = getMockResponse('GET', '/api/slots/by-date', { date: '2026-12-29' }).data.data;

    expect(friSlots.length).not.toBe(satSlots.length);
    expect(satSlots.length).not.toBe(sunSlots.length);
    expect(monSlots.length).not.toBe(tueSlots.length);

    // Demo member's past booking (2 days ago) still shows in GET /api/bookings History
    setActiveUser('demo@gymverse.com');
    const history = getMockResponse('GET', '/api/bookings').data.data;
    expect(history.some((b: any) => b.status === 'COMPLETED')).toBe(true);
  });

  it('keeps Admin Dashboard and Payments summary revenue/refunds identical across paid bookings, paid memberships, refunds, and free membership bookings', () => {
    vi.setSystemTime(new Date(2026, 11, 25, 12, 0, 0));

    const assertParity = () => {
      const dash = getMockResponse('GET', '/api/admin/dashboard').data.data;
      const summary = getMockResponse('GET', '/api/admin/payments/summary').data.data;
      expect(dash.totalRevenue).toBe(summary.totalRevenue);
      expect(dash.todayRevenue).toBe(summary.todayRevenue);
      expect(dash.refunds).toBe(summary.refunds);
      return summary;
    };

    const initial = assertParity();

    // 1. Paid membership purchase (BASIC 1 month = Rs. 999) increases revenue by 999
    const memberEmail = 'rev-member@test.com';
    setActiveUser(memberEmail);
    saveStoredMembership(null, memberEmail);
    saveStoredBookings([], memberEmail);

    const memRes = getMockResponse('POST', '/api/memberships', {
      tier: 'BASIC',
      durationMonths: 1,
      paymentMethod: 'UPI',
    });
    expect(memRes.status).toBe(201);
    const afterMem = assertParity();
    expect(afterMem.totalRevenue).toBe(initial.totalRevenue + 999);
    expect(afterMem.todayRevenue).toBe(initial.todayRevenue + 999);
    expect(afterMem.paidMemberships).toBe(initial.paidMemberships + 1);

    // 2. Free membership booking (Cardio 07:30, method MEMBERSHIP, Rs. 0) does NOT change revenue or refunds
    const freeBk = getMockResponse('POST', '/api/bookings/checkout', {
      slotId: 102,
      paymentMethod: 'MEMBERSHIP',
    });
    expect(freeBk.status).toBe(201);
    const afterFreeBk = assertParity();
    expect(afterFreeBk.totalRevenue).toBe(afterMem.totalRevenue);
    expect(afterFreeBk.todayRevenue).toBe(afterMem.todayRevenue);
    expect(afterFreeBk.refunds).toBe(afterMem.refunds);

    // 3. Paid pay-as-you-go booking (Rs. 200) increases revenue by 200
    const paygEmail = 'rev-payg@test.com';
    setActiveUser(paygEmail);
    saveStoredMembership(null, paygEmail);
    saveStoredBookings([], paygEmail);

    const paidBk = getMockResponse('POST', '/api/bookings/checkout', {
      slotId: 101,
      paymentMethod: 'UPI',
    });
    expect(paidBk.status).toBe(201);
    const afterPaidBk = assertParity();
    expect(afterPaidBk.totalRevenue).toBe(afterFreeBk.totalRevenue + 200);
    expect(afterPaidBk.todayRevenue).toBe(afterFreeBk.todayRevenue + 200);

    // 4. Cancel and refund the paid booking -> revenue drops back by 200, refunds increases by 200
    const cancelRes = getMockResponse('PUT', `/api/bookings/${paidBk.data.data.booking.id}/cancel`, {
      reason: 'Change of plans',
    });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.data.refundedAmount).toBe(200);

    const afterRefund = assertParity();
    expect(afterRefund.totalRevenue).toBe(afterFreeBk.totalRevenue);
    expect(afterRefund.todayRevenue).toBe(afterFreeBk.todayRevenue);
    expect(afterRefund.refunds).toBe(afterFreeBk.refunds + 200);
  });
});
