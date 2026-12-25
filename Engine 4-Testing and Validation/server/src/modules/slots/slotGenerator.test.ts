import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../config/database', () => ({
  default: {
    gymSection: { findMany: vi.fn() },
    trainer: { findMany: vi.fn() },
    gymRule: { findFirst: vi.fn() },
    gymSlot: { count: vi.fn(), createMany: vi.fn(), findMany: vi.fn(), deleteMany: vi.fn() },
  },
}));

import prisma from '../../config/database';
import {
  addUtcDaysFromYmd,
  diffCalendarDaysYmd,
  getLocalCalendarYmd,
  getUtcCalendarYmd,
  normalizeSlotCalendarYmd,
  parseToUtcMidnight,
} from '../../utils/slotDate';
import {
  cleanupAndRegenerateFutureSlots,
  ensureRollingSlots,
  ensureSlotsForNextDays,
  ensureSlotsForRequestedDate,
} from '../../utils/slotGenerator.service';
import {
  getScheduledSlotsForDate,
  getTotalScheduledSlotsForDate,
} from '../../../../shared/src/slotSchedule';
import { getSlots, getSlotsByDate } from './slot.controller';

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

describe('slotDate & rolling slot generation (IST / UTC+05:30 safe)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    // Saturday 2026-12-12 00:30 IST (+05:30) — still 2026-12-11 19:00 UTC!
    vi.setSystemTime(new Date('2026-12-12T00:30:00+05:30'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('parses 2026-12-14 to exact UTC midnight and never shifts to 13th or 15th', () => {
    const parsed = parseToUtcMidnight('2026-12-14');
    expect(parsed.toISOString()).toBe('2026-12-14T00:00:00.000Z');
    expect(getUtcCalendarYmd(parsed)).toBe('2026-12-14');
    expect(normalizeSlotCalendarYmd(parsed)).toBe('2026-12-14');
    expect(diffCalendarDaysYmd('2026-12-14', '2026-12-12')).toBe(2);
  });

  it('getSlotsByDate queries 2026-12-14 at exact UTC midnight and triggers on-demand generation once when empty', async () => {
    (prisma.gymRule.findFirst as any).mockResolvedValue({ ruleKey: 'BOOKING_ADVANCE_DAYS', ruleValue: '7' });
    (prisma.gymSlot.count as any).mockResolvedValueOnce(0).mockResolvedValueOnce(48);
    (prisma.gymSection.findMany as any).mockResolvedValue([
      { id: 1, type: 'CARDIO', capacity: 30 },
      { id: 2, type: 'WEIGHTS', capacity: 25 },
      { id: 3, type: 'YOGA', capacity: 20 },
      { id: 4, type: 'PERSONAL_TRAINING', capacity: 10 },
    ]);
    (prisma.trainer.findMany as any).mockResolvedValue([
      { id: 1, specialty: 'Strength & Conditioning' },
      { id: 2, specialty: 'Yoga & Mindfulness' },
      { id: 3, specialty: 'Cardio & HIIT' },
      { id: 4, specialty: 'Personal Training & Nutrition' },
    ]);
    (prisma.gymSlot.createMany as any).mockResolvedValue({ count: 48 });
    (prisma.gymSlot.findMany as any).mockResolvedValue([
      { id: 501, date: new Date('2026-12-14T00:00:00.000Z'), startTime: '06:30', endTime: '07:30' },
    ]);

    const res1 = makeRes();
    await getSlotsByDate({ query: { date: '2026-12-14' } } as any, res1);
    expect(res1.statusCode).toBe(200);
    expect(prisma.gymSlot.createMany).toHaveBeenCalledTimes(1);
    expect(prisma.gymSlot.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          date: new Date('2026-12-14T00:00:00.000Z'),
        }),
      })
    );
    expect(res1.body.data).toHaveLength(1);

    // Second request when slots already exist does NOT call createMany again
    const res2 = makeRes();
    await getSlotsByDate({ query: { date: '2026-12-14' } } as any, res2);
    expect(res2.statusCode).toBe(200);
    expect(prisma.gymSlot.createMany).toHaveBeenCalledTimes(1);
  });

  it('past dates return empty without generating slots', async () => {
    const todayLocalYmd = getLocalCalendarYmd();
    expect(todayLocalYmd).toBe('2026-12-12');

    const res = makeRes();
    await getSlotsByDate({ query: { date: '2026-12-11' } } as any, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(prisma.gymSlot.createMany).not.toHaveBeenCalled();

    const generated = await ensureSlotsForRequestedDate('2026-12-11', 30);
    expect(generated).toBe(false);
  });

  it('ensureRollingSlots and ensureSlotsForNextDays(31) are idempotent and follow the deterministic schedule', async () => {
    (prisma.gymSection.findMany as any).mockResolvedValue([
      { id: 1, type: 'CARDIO', capacity: 30 },
      { id: 2, type: 'WEIGHTS', capacity: 25 },
      { id: 3, type: 'YOGA', capacity: 20 },
      { id: 4, type: 'PERSONAL_TRAINING', capacity: 10 },
    ]);
    (prisma.trainer.findMany as any).mockResolvedValue([
      { id: 1, specialty: 'Strength' },
      { id: 2, specialty: 'Yoga' },
      { id: 3, specialty: 'Cardio' },
      { id: 4, specialty: 'Personal' },
    ]);

    const todayYmd = getLocalCalendarYmd();
    let expectedTotal = 0;
    for (let d = 0; d < 31; d++) {
      expectedTotal += getTotalScheduledSlotsForDate(getUtcCalendarYmd(addUtcDaysFromYmd(todayYmd, d)));
    }

    (prisma.gymSlot.createMany as any)
      .mockResolvedValueOnce({ count: expectedTotal })
      .mockResolvedValueOnce({ count: 0 });

    const firstCount = await ensureRollingSlots(30);
    expect(firstCount).toBe(expectedTotal);
    expect(prisma.gymSlot.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skipDuplicates: true,
      })
    );

    const secondCount = await ensureSlotsForNextDays(31);
    expect(secondCount).toBe(0);
  });

  it('produces different slot counts across Mon, Sat, Sun, and neighbouring weekdays; cleanup deletes only off-schedule unbooked future slots', async () => {
    const fri = getTotalScheduledSlotsForDate('2026-12-25'); // Fri
    const sat = getTotalScheduledSlotsForDate('2026-12-26'); // Sat
    const sun = getTotalScheduledSlotsForDate('2026-12-27'); // Sun
    const mon = getTotalScheduledSlotsForDate('2026-12-28'); // Mon
    const tue = getTotalScheduledSlotsForDate('2026-12-29'); // Tue

    expect(fri).not.toBe(sat);
    expect(sat).not.toBe(sun);
    expect(mon).not.toBe(tue);

    // Cardio Sunday is mornings only (<= 11:00)
    const sunCardio = getScheduledSlotsForDate('2026-12-27', { sectionId: 1, sectionType: 'CARDIO' });
    expect(sunCardio).toHaveLength(5);
    expect(sunCardio.every((s) => s.startTime < '11:00')).toBe(true);

    // Yoga Mon-Fri has 6 early morning & evening slots
    const monYoga = getScheduledSlotsForDate('2026-12-28', { sectionId: 3, sectionType: 'YOGA' });
    expect(monYoga).toHaveLength(6);

    // Cleanup only deletes unbooked future slots not in the schedule
    (prisma.gymSection.findMany as any).mockResolvedValue([
      { id: 1, type: 'CARDIO' },
      { id: 3, type: 'YOGA' },
    ]);
    (prisma.trainer.findMany as any).mockResolvedValue([]);
    (prisma.gymSlot.findMany as any).mockResolvedValue([
      // Sunday Cardio 19:00 is off-schedule -> should be deleted
      { id: 9001, sectionId: 1, date: new Date('2026-12-27T00:00:00.000Z'), startTime: '19:00' },
      // Sunday Cardio 07:30 is on-schedule -> must NOT be deleted
      { id: 9002, sectionId: 1, date: new Date('2026-12-27T00:00:00.000Z'), startTime: '07:30' },
    ]);
    (prisma.gymSlot.deleteMany as any).mockResolvedValue({ count: 1 });
    (prisma.gymSlot.createMany as any).mockResolvedValue({ count: 0 });

    const cleanupRes = await cleanupAndRegenerateFutureSlots(31);
    expect(cleanupRes.deleted).toBe(1);
    expect(prisma.gymSlot.deleteMany).toHaveBeenCalledWith({
      where: {
        id: { in: [9001] },
        bookedCount: 0,
        bookings: { none: {} },
      },
    });
  });

  it('getSlots merges exact date filter with gte todayUtc so exact dates work and past dates stay excluded', async () => {
    (prisma.gymSlot.findMany as any).mockResolvedValue([]);

    // 1. Exact future date merges gte todayUtc + equals target date
    await getSlots({ query: { date: '2026-12-14' } } as any, makeRes());
    expect(prisma.gymSlot.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          date: {
            gte: new Date('2026-12-12T00:00:00.000Z'),
            equals: new Date('2026-12-14T00:00:00.000Z'),
          },
        }),
      })
    );

    // 2. Past date still keeps gte todayUtc so past slots remain excluded
    await getSlots({ query: { date: '2026-12-10' } } as any, makeRes());
    expect(prisma.gymSlot.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          date: {
            gte: new Date('2026-12-12T00:00:00.000Z'),
            equals: new Date('2026-12-10T00:00:00.000Z'),
          },
        }),
      })
    );

    // 3. No date uses gte todayUtc
    await getSlots({ query: {} } as any, makeRes());
    expect(prisma.gymSlot.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          date: {
            gte: new Date('2026-12-12T00:00:00.000Z'),
          },
        }),
      })
    );
  });
});
