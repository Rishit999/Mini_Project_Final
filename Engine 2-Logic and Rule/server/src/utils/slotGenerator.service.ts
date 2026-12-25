import prisma from '../config/database';
import {
  addUtcDaysFromYmd,
  diffCalendarDaysYmd,
  getLocalCalendarYmd,
  getUtcCalendarYmd,
  parseToUtcMidnight,
} from './slotDate';
import {
  getScheduledSlotsForDate,
  STANDARD_TIME_SLOTS,
} from '../../../shared/dist/slotSchedule';

export { STANDARD_TIME_SLOTS };

export const DEFAULT_ROLLING_WINDOW_DAYS = 30;
export const DEFAULT_SLOT_HORIZON_DAYS = 31;

function pickTrainerForSection(
  sectionType: string,
  sectionIndex: number,
  trainers: Array<{ id: number; specialty: string }>
): number | null {
  if (trainers.length === 0) return null;

  const specialtyHints: Record<string, string[]> = {
    CARDIO: ['cardio', 'hiit'],
    WEIGHTS: ['strength', 'conditioning'],
    YOGA: ['yoga', 'mindfulness'],
    PERSONAL_TRAINING: ['personal', 'nutrition'],
  };

  const hints = specialtyHints[String(sectionType).toUpperCase()];
  if (hints) {
    const matched = trainers.find((t) => {
      const spec = String(t.specialty || '').toLowerCase();
      return hints.some((h) => spec.includes(h));
    });
    if (matched) return matched.id;
  }

  return trainers[sectionIndex % trainers.length].id;
}

/**
 * Idempotently generate slots for a specific list of UTC-midnight dates across all active sections
 * using the shared deterministic schedule. Never deletes or modifies existing slots or bookings.
 */
export async function ensureSlotsForUtcDates(utcDates: Date[]): Promise<number> {
  if (utcDates.length === 0) return 0;

  const [sections, trainers] = await Promise.all([
    prisma.gymSection.findMany({
      where: { isActive: true },
      orderBy: { id: 'asc' },
      select: { id: true, type: true, capacity: true },
    }),
    prisma.trainer.findMany({
      where: { isActive: true },
      orderBy: { id: 'asc' },
      select: { id: true, specialty: true },
    }),
  ]);

  if (sections.length === 0) return 0;

  const slotsToCreate: Array<{
    sectionId: number;
    trainerId: number | null;
    date: Date;
    startTime: string;
    endTime: string;
    capacity: number;
    bookedCount: number;
  }> = [];

  for (const slotDate of utcDates) {
    const ymd = getUtcCalendarYmd(slotDate);
    for (let si = 0; si < sections.length; si++) {
      const section = sections[si];
      const trainerId = pickTrainerForSection(section.type, si, trainers);
      const scheduled = getScheduledSlotsForDate(ymd, {
        sectionId: section.id,
        sectionType: section.type,
      });

      for (const ts of scheduled) {
        slotsToCreate.push({
          sectionId: section.id,
          trainerId,
          date: slotDate,
          startTime: ts.startTime,
          endTime: ts.endTime,
          capacity: section.capacity,
          bookedCount: 0,
        });
      }
    }
  }

  if (slotsToCreate.length === 0) return 0;

  const result = await prisma.gymSlot.createMany({
    data: slotsToCreate,
    skipDuplicates: true,
  });

  return result.count;
}

/**
 * Ensure scheduled slots exist for the next `days` calendar days starting from local today (inclusive).
 * Safe to call repeatedly (idempotent via unique `[sectionId, date, startTime]`).
 */
export async function ensureSlotsForNextDays(days = DEFAULT_SLOT_HORIZON_DAYS): Promise<number> {
  if (days <= 0) return 0;
  const todayYmd = getLocalCalendarYmd();
  const dates: Date[] = [];
  for (let d = 0; d < days; d++) {
    dates.push(addUtcDaysFromYmd(todayYmd, d));
  }
  return ensureSlotsForUtcDates(dates);
}

/**
 * One-time safe cleanup: deletes ONLY today/future slots that are off-schedule AND have bookedCount === 0
 * and zero bookings, then ensures the next `days` days are populated with the deterministic schedule.
 * Past slots and slots with bookings are never touched.
 */
export async function cleanupAndRegenerateFutureSlots(
  days = DEFAULT_SLOT_HORIZON_DAYS
): Promise<{ deleted: number; created: number }> {
  const todayUtc = parseToUtcMidnight(getLocalCalendarYmd());

  const [sections, unbookedFutureSlots] = await Promise.all([
    prisma.gymSection.findMany({
      where: { isActive: true },
      select: { id: true, type: true },
    }),
    prisma.gymSlot.findMany({
      where: {
        date: { gte: todayUtc },
        bookedCount: 0,
        bookings: { none: {} },
      },
      select: { id: true, sectionId: true, date: true, startTime: true },
    }),
  ]);

  const sectionTypeById = new Map(sections.map((s) => [s.id, s.type]));
  const offScheduleIds: number[] = [];

  for (const slot of unbookedFutureSlots) {
    const sectionType = sectionTypeById.get(slot.sectionId);
    if (!sectionType) continue;
    const ymd = getUtcCalendarYmd(slot.date);
    const expected = getScheduledSlotsForDate(ymd, {
      sectionId: slot.sectionId,
      sectionType,
    });
    const isExpected = expected.some((e) => e.startTime === slot.startTime);
    if (!isExpected) {
      offScheduleIds.push(slot.id);
    }
  }

  let deleted = 0;
  if (offScheduleIds.length > 0) {
    const delRes = await prisma.gymSlot.deleteMany({
      where: {
        id: { in: offScheduleIds },
        bookedCount: 0,
        bookings: { none: {} },
      },
    });
    deleted = delRes.count;
  }

  const created = await ensureSlotsForNextDays(days);
  return { deleted, created };
}

/**
 * Generate slots for every calendar date from local today through `today + windowDays` (inclusive).
 */
export async function ensureRollingSlots(windowDays = DEFAULT_ROLLING_WINDOW_DAYS): Promise<number> {
  return ensureSlotsForNextDays(windowDays + 1);
}

/**
 * On-demand slot generation for a single requested `YYYY-MM-DD` date inside the allowed window.
 * Past dates (`diffDays < 0`) and dates beyond the max window are never generated.
 */
export async function ensureSlotsForRequestedDate(
  ymd: string,
  maxWindowDays = DEFAULT_ROLLING_WINDOW_DAYS
): Promise<boolean> {
  const todayYmd = getLocalCalendarYmd();
  const diffDays = diffCalendarDaysYmd(ymd, todayYmd);
  if (diffDays < 0 || diffDays > maxWindowDays) {
    return false;
  }

  const targetDate = parseToUtcMidnight(ymd);
  const existingCount = await prisma.gymSlot.count({
    where: { date: targetDate },
  });

  if (existingCount === 0) {
    await ensureSlotsForUtcDates([targetDate]);
  }
  return true;
}
