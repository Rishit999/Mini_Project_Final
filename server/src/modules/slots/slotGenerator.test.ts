import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../config/database', () => ({
  default: {
    gymSection: { findMany: vi.fn() },
    trainer: { findMany: vi.fn() },
    gymRule: { findFirst: vi.fn() },
    gymSlot: { count: vi.fn(), createMany: vi.fn(), findMany: vi.fn() },
  },
}));

import prisma from '../../config/database';
import {
  diffCalendarDaysYmd,
  getLocalCalendarYmd,
  getUtcCalendarYmd,
  normalizeSlotCalendarYmd,
  parseToUtcMidnight,
} from '../../utils/slotDate';
import {
  ensureRollingSlots,
  ensureSlotsForRequestedDate,
  STANDARD_TIME_SLOTS,
} from '../../utils/slotGenerator.service';
import { getSlotsByDate } from './slot.controller';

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

  it('ensureRollingSlots is idempotent across 31 days x 4 sections x 12 slots on SQLite', async () => {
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
    (prisma.gymSlot.findMany as any)
      .mockResolvedValueOnce([])
      .mockImplementationOnce(async () => {
        const callData = (prisma.gymSlot.createMany as any).mock.calls[0]?.[0]?.data || [];
        return callData;
      });
    (prisma.gymSlot.createMany as any).mockResolvedValueOnce({
      count: 31 * 4 * STANDARD_TIME_SLOTS.length,
    });

    const firstCount = await ensureRollingSlots(30);
    expect(firstCount).toBe(31 * 4 * 12);
    expect(prisma.gymSlot.createMany).toHaveBeenCalledTimes(1);

    const secondCount = await ensureRollingSlots(30);
    expect(secondCount).toBe(0);
    expect(prisma.gymSlot.createMany).toHaveBeenCalledTimes(1);
  });
});
