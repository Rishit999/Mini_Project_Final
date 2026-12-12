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
    expect(getMockResponse('POST', '/api/bookings/checkout', { slotId: d0[0].id, paymentMethod: 'UPI' }).status).toBe(201);
    expect(getMockResponse('POST', '/api/bookings/checkout', { slotId: d0[1].id, paymentMethod: 'UPI' }).status).toBe(201);

    const third = getMockResponse('POST', '/api/bookings/checkout', { slotId: d0[2].id, paymentMethod: 'UPI' });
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

  it('PREMIUM user: slots free, first 2 trainer sessions free then only trainer fee (299), cancel restores free session, 14-day window', () => {
    const email = 'premium@test.com';
    setActiveUser(email);
    setPlan(email, 'Premium');
    saveStoredBookings([], email);

    const d0 = getMockResponse('GET', '/api/slots/by-date', { date: format(startOfDay(new Date()), 'yyyy-MM-dd') }).data.data;
    const d14 = getMockResponse('GET', '/api/slots/by-date', { date: format(addDays(startOfDay(new Date()), 14), 'yyyy-MM-dd') }).data.data;
    const d15 = getMockResponse('GET', '/api/slots/by-date', { date: format(addDays(startOfDay(new Date()), 15), 'yyyy-MM-dd') }).data.data;

    // 1st trainer booking: slot free + trainer free -> 0, method MEMBERSHIP
    const b1 = getMockResponse('POST', '/api/bookings/checkout', {
      slotId: d0[0].id,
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
      slotId: d0[1].id,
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

    // 3rd trainer booking (14 days ahead): slot free, only trainer fee (299) charged
    const b3 = getMockResponse('POST', '/api/bookings/checkout', {
      slotId: d14[0].id,
      trainerId: 1,
      paymentMethod: 'UPI',
    });
    expect(b3.status).toBe(201);
    expect(b3.data.data.payment.freeTrainerSessionUsed).toBe(false);
    expect(b3.data.data.payment.amount).toBe(299);
    expect(b3.data.data.payment.finalAmount).toBe(299);
    expect(b3.data.data.payment.method).toBe('UPI');

    // 15 days ahead is rejected
    const d15Check = getMockResponse('POST', '/api/bookings/check-eligibility', { slotId: d15[0].id });
    expect(d15Check.data.data.eligible).toBe(false);
    expect(d15Check.data.data.failedRule).toBe('AdvanceBookingWindowRule');

    // Cancel b1 -> restores 1 free trainer session!
    getMockResponse('PUT', `/api/bookings/${b1.data.data.booking.id}/cancel`, { reason: 'Change of plans' });
    const statusAfterCancel = getMockResponse('GET', '/api/bookings/benefits-status');
    expect(statusAfterCancel.data.data.freeTrainerRemainingThisMonth).toBe(1);
  });

  it('VIP user: unlimited bookings & exclusive zones, ₹0 PAID method MEMBERSHIP, unlimited trainer, 30-day window', () => {
    const email = 'vip@test.com';
    setActiveUser(email);
    setPlan(email, 'vip');
    saveStoredBookings([], email);

    const d30 = getMockResponse('GET', '/api/slots/by-date', { date: format(addDays(startOfDay(new Date()), 30), 'yyyy-MM-dd') }).data.data;
    const res = getMockResponse('POST', '/api/bookings/checkout', {
      slotId: d30[0].id,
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

    // Booking without trainer is Rs. 0 and method MEMBERSHIP
    const freeRes = getMockResponse('POST', '/api/bookings/checkout', {
      slotId: d0[2].id, // Yoga Studio
    });
    expect(freeRes.status).toBe(201);
    expect(freeRes.data.data.payment.finalAmount).toBe(0);
    expect(freeRes.data.data.payment.method).toBe('MEMBERSHIP');

    // Booking with trainer charges only trainer fee (249); FIT10 = 10% of 249 = 25 -> 224
    const trainerRes = getMockResponse('POST', '/api/bookings/checkout', {
      slotId: d0[0].id,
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
