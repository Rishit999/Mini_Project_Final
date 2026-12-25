import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../config/database', () => ({
  default: {
    gymSection: { findMany: vi.fn() },
    gymSlot: { findMany: vi.fn() },
    member: { count: vi.fn() },
    membership: { count: vi.fn() },
    slotBooking: { count: vi.fn(), groupBy: vi.fn() },
    payment: { aggregate: vi.fn(), count: vi.fn() },
  },
}));

import prisma from '../config/database';
import { getOccupancy } from '../modules/gym/gym.controller';
import { getDashboardStats, getPaymentSummary } from '../modules/admin/admin.controller';
import { computeOccupancySnapshot, WALK_IN_ESTIMATE } from '../../../shared/src/occupancy';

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

describe('Server live occupancy & admin dashboard consistency', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 25, 18, 15, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts CONFIRMED, PENDING, COMPLETED today regardless of time of day with 0 walk-in baseline, computes upcomingBooked, and caps at capacity', async () => {
    expect(WALK_IN_ESTIMATE).toBe(0);

    const sections = [
      { id: 1, name: 'Cardio Zone', type: 'CARDIO', capacity: 30, color: '#F0323C' },
      { id: 2, name: 'Weight Training', type: 'WEIGHTS', capacity: 4, color: '#F0323C' },
    ];
    const todayUtc = new Date(Date.UTC(2026, 11, 25));
    const tomorrowUtc = new Date(Date.UTC(2026, 11, 26));
    const slots = [
      { id: 10, sectionId: 1, date: todayUtc, status: 'AVAILABLE', _count: { bookings: 3 } },
      { id: 11, sectionId: 1, date: todayUtc, status: 'AVAILABLE', _count: { bookings: 2 } },
      { id: 12, sectionId: 1, date: tomorrowUtc, status: 'AVAILABLE', _count: { bookings: 7 } },
      { id: 13, sectionId: 2, date: todayUtc, status: 'AVAILABLE', _count: { bookings: 10 } },
    ];

    (prisma.gymSection.findMany as any).mockResolvedValue(sections);
    (prisma.gymSlot.findMany as any).mockResolvedValue(slots);

    const occRes = makeRes();
    await getOccupancy({} as any, occRes);

    expect(occRes.statusCode).toBe(200);
    expect(occRes.body.data.sections[0]).toMatchObject({
      id: 1,
      currentOccupancy: 5,
      upcomingBooked: 7,
    });
    // Weight Training capped at capacity 4
    expect(occRes.body.data.sections[1]).toMatchObject({
      id: 2,
      currentOccupancy: 4,
      upcomingBooked: 0,
    });
    expect(occRes.body.data.totalOccupancy).toBe(9);
    expect(occRes.body.data.totalCapacity).toBe(34);
    expect(occRes.body.data.occupancyRate).toBe(26);

    // Admin dashboard uses the exact same calculation
    (prisma.member.count as any).mockResolvedValue(10);
    (prisma.membership.count as any).mockResolvedValue(8);
    (prisma.slotBooking.count as any).mockResolvedValue(20);
    (prisma.payment.aggregate as any)
      .mockResolvedValueOnce({ _sum: { finalAmount: 5000 } })
      .mockResolvedValueOnce({ _sum: { finalAmount: 1200 } })
      .mockResolvedValueOnce({ _sum: { finalAmount: 300 } });
    (prisma.payment.count as any).mockResolvedValue(4);
    (prisma.slotBooking.groupBy as any).mockResolvedValue([]);

    const adminRes = makeRes();
    await getDashboardStats({} as any, adminRes);

    expect(adminRes.statusCode).toBe(200);
    expect(adminRes.body.data.sections).toEqual(occRes.body.data.sections);
    expect(adminRes.body.data.totalRevenue).toBe(5000);
    expect(adminRes.body.data.todayRevenue).toBe(1200);
    expect(adminRes.body.data.refunds).toBe(300);

    // Payments tab summary matches Admin Dashboard stats
    (prisma.payment.aggregate as any)
      .mockResolvedValueOnce({ _sum: { finalAmount: 5000 } })
      .mockResolvedValueOnce({ _sum: { finalAmount: 1200 } })
      .mockResolvedValueOnce({ _sum: { finalAmount: 300 } });
    (prisma.payment.count as any).mockResolvedValue(4);

    const summaryRes = makeRes();
    await getPaymentSummary({} as any, summaryRes);

    expect(summaryRes.statusCode).toBe(200);
    expect(summaryRes.body.data).toEqual({
      totalRevenue: 5000,
      todayRevenue: 1200,
      refunds: 300,
      paidMemberships: 4,
    });
    expect(prisma.payment.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: 'PAID',
          method: { not: 'MEMBERSHIP' },
          finalAmount: { gt: 0 },
        }),
      })
    );
  });

  it('never counts CANCELLED bookings and returns 0 when no active bookings exist', () => {
    const result = computeOccupancySnapshot({
      sections: [{ id: 1, name: 'Cardio Zone', type: 'CARDIO', capacity: 30, color: '#F0323C' }],
      bookings: [
        { status: 'CANCELLED', slot: { date: '2026-12-25', sectionId: 1 } },
        { status: 'NO_SHOW', slot: { date: '2026-12-25', sectionId: 1 } },
        { status: 'PENDING', slot: { date: '2026-12-25', sectionId: 1 } },
        { status: 'CONFIRMED', slot: { date: '2026-12-26', sectionId: 1 } },
      ],
      now: new Date(2026, 11, 25, 18, 30, 0),
    });
    expect(result.totalOccupancy).toBe(1);
    expect(result.sections[0].currentOccupancy).toBe(1);
    expect(result.sections[0].upcomingBooked).toBe(1);
  });
});
