import prisma from '../config/database';
import {
  addUtcDaysFromYmd,
  diffCalendarDaysYmd,
  getLocalCalendarYmd,
  isValidTimeHm,
  parseTimeHmToMinutes,
  parseToUtcMidnight,
} from './slotDate';

export const STANDARD_TIME_SLOTS = [
  { start: '05:30', end: '06:30' },
  { start: '06:30', end: '07:30' },
  { start: '07:30', end: '08:30' },
  { start: '09:00', end: '10:00' },
  { start: '10:00', end: '11:00' },
  { start: '11:00', end: '12:00' },
  { start: '14:00', end: '15:00' },
  { start: '15:00', end: '16:00' },
  { start: '17:00', end: '18:00' },
  { start: '18:00', end: '19:00' },
  { start: '19:00', end: '20:00' },
  { start: '20:00', end: '21:00' },
] as const;

export const DEFAULT_ROLLING_WINDOW_DAYS = 30;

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

export async function getConfiguredGymHours(): Promise<{ openMin: number; closeMin: number; openTime: string; closeTime: string }> {
  const rules = typeof prisma.gymRule?.findMany === 'function'
    ? await prisma.gymRule.findMany({
        where: { ruleKey: { in: ['GYM_OPEN_TIME', 'GYM_CLOSE_TIME'] }, isActive: true },
      }).catch(() => [])
    : [];

  const map = Object.fromEntries(rules.map((r) => [r.ruleKey, r.ruleValue]));
  const openTime = isValidTimeHm(map.GYM_OPEN_TIME) ? map.GYM_OPEN_TIME : '05:00';
  const closeTime = isValidTimeHm(map.GYM_CLOSE_TIME) ? map.GYM_CLOSE_TIME : '23:00';
  const openMin = parseTimeHmToMinutes(openTime);
  const closeMin = parseTimeHmToMinutes(closeTime);
  if (openMin >= closeMin) {
    return { openMin: 300, closeMin: 1380, openTime: '05:00', closeTime: '23:00' };
  }
  return { openMin, closeMin, openTime, closeTime };
}

/**
 * Idempotently generate slots for a specific list of UTC-midnight dates across all active sections.
 * Respects GYM_OPEN_TIME and GYM_CLOSE_TIME from gym_rules.
 * Never deletes or modifies existing slots or bookings (`skipDuplicates: true`).
 */
export async function ensureSlotsForUtcDates(utcDates: Date[]): Promise<number> {
  if (utcDates.length === 0) return 0;

  const [sections, trainers, hours] = await Promise.all([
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
    getConfiguredGymHours(),
  ]);

  if (sections.length === 0) return 0;

  const activeTimeSlots = STANDARD_TIME_SLOTS.filter((ts) => {
    const startMin = parseTimeHmToMinutes(ts.start);
    const endMin = parseTimeHmToMinutes(ts.end);
    return startMin >= hours.openMin && endMin <= hours.closeMin;
  });

  if (activeTimeSlots.length === 0) return 0;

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
    for (let si = 0; si < sections.length; si++) {
      const section = sections[si];
      if (section.capacity <= 0) continue;
      const trainerId = pickTrainerForSection(section.type, si, trainers);
      for (const ts of activeTimeSlots) {
        slotsToCreate.push({
          sectionId: section.id,
          trainerId,
          date: slotDate,
          startTime: ts.start,
          endTime: ts.end,
          capacity: section.capacity,
          bookedCount: 0,
        });
      }
    }
  }

  if (slotsToCreate.length === 0) return 0;

  const existingSlots =
    typeof prisma.gymSlot?.findMany === 'function'
      ? await prisma.gymSlot.findMany({
          where: { date: { in: utcDates } },
          select: { sectionId: true, date: true, startTime: true },
        })
      : [];

  const existingKeys = new Set(
    (existingSlots || []).map((s) => `${s.sectionId}|${getLocalCalendarYmd(s.date)}|${s.startTime}`)
  );

  const missingSlots = slotsToCreate.filter(
    (s) => !existingKeys.has(`${s.sectionId}|${getLocalCalendarYmd(s.date)}|${s.startTime}`)
  );

  if (missingSlots.length === 0) return 0;

  try {
    const result = await prisma.gymSlot.createMany({
      data: missingSlots,
    });
    return result.count;
  } catch (err: any) {
    if (err?.code === 'P2002') {
      return 0;
    }
    throw err;
  }
}

/**
 * Generate slots for every calendar date from gym-local today through `today + windowDays` (inclusive).
 * Safe to call repeatedly (idempotent via unique `[sectionId, date, startTime]`).
 */
export async function ensureRollingSlots(windowDays = DEFAULT_ROLLING_WINDOW_DAYS): Promise<number> {
  const todayYmd = getLocalCalendarYmd();
  const dates: Date[] = [];
  for (let d = 0; d <= windowDays; d++) {
    dates.push(addUtcDaysFromYmd(todayYmd, d));
  }
  return ensureSlotsForUtcDates(dates);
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
