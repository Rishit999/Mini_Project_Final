/**
 * Consistent calendar-date and gym-timezone helpers for GymSlot / Membership `@db.Date` columns.
 * All `@db.Date` values are stored and queried as UTC midnight (`YYYY-MM-DDT00:00:00.000Z`),
 * while "today" and clock comparisons always use the configured gym IANA timezone (default Asia/Kolkata).
 */
import {
  addCalendarMonthsYmd,
  getGymCalendarYmd,
  getGymDayUtcRange,
  getGymMonthUtcRange,
  getGymNowParts,
  gymWallTimeToUtcMs,
  intervalsOverlap,
  isValidTimeHm,
  isValidYmd,
  parseStrictYmd,
  parseTimeHmToMinutes,
} from '../../../shared/dist/gymTime';
import { getGymPolicy } from '../../../shared/dist/policyConfig';

const YMD_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function getGymTimeZone(): string {
  return process.env.GYM_TIMEZONE || getGymPolicy().gymTimeZone || 'Asia/Kolkata';
}

/** Format an instant's calendar `YYYY-MM-DD` in the configured gym timezone (independent of host TZ). */
export function getLocalCalendarYmd(date: Date = new Date()): string {
  return getGymCalendarYmd(date, getGymTimeZone());
}

/** Get full gym-timezone clock parts for an instant. */
export function getGymNow(date: Date = new Date()) {
  return getGymNowParts(date, getGymTimeZone());
}

/** Extract the UTC calendar date `YYYY-MM-DD` from a `@db.Date` Date returned by Prisma. */
export function getUtcCalendarYmd(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid date value: ${String(date)}`);
  }
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Parse a strict `YYYY-MM-DD` string (or Date/ISO string) into UTC midnight (`YYYY-MM-DDT00:00:00.000Z`). */
export function parseToUtcMidnight(input: string | Date): Date {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) {
      throw new Error('Invalid Date object');
    }
    return new Date(Date.UTC(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate()));
  }
  const trimmed = String(input ?? '').trim();
  if (!trimmed) {
    throw new Error('Date string is required');
  }
  const match = YMD_REGEX.exec(trimmed);
  if (match) {
    const { year, month, day } = parseStrictYmd(trimmed);
    return new Date(Date.UTC(year, month - 1, day));
  }
  const isoDateMatch = /^(\d{4}-\d{2}-\d{2})T/.exec(trimmed);
  if (isoDateMatch) {
    parseStrictYmd(isoDateMatch[1]);
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid date string "${input}"`);
  }
  return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
}

/** Return a UTC-midnight Date for `baseYmd` plus `days` calendar days. */
export function addUtcDaysFromYmd(baseYmd: string, days: number): Date {
  const base = parseToUtcMidnight(baseYmd);
  return new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + days));
}

/** Return a UTC-midnight Date for `baseYmd` plus `months` calendar months (clamping month-end if policy enabled). */
export function addUtcMonthsFromYmd(baseYmd: string, months: number): Date {
  const nextYmd = addCalendarMonthsYmd(baseYmd, months, getGymPolicy().clampCalendarMonthEnd);
  return parseToUtcMidnight(nextYmd);
}

/** Signed calendar day difference (`targetYmd - baseYmd`) using UTC midnight timestamps. */
export function diffCalendarDaysYmd(targetYmd: string, baseYmd: string): number {
  const targetMs = parseToUtcMidnight(targetYmd).getTime();
  const baseMs = parseToUtcMidnight(baseYmd).getTime();
  return Math.round((targetMs - baseMs) / MS_PER_DAY);
}

function getHostLocalCalendarYmd(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Resolve a Date or string to its `YYYY-MM-DD` calendar date.
 * Prisma `@db.Date` columns are always returned at UTC midnight (`T00:00:00.000Z`),
 * whereas in-memory local `startOfDay(new Date())` dates have local midnight (`00:00:00`).
 */
export function normalizeSlotCalendarYmd(input: Date | string): string {
  if (typeof input === 'string') {
    const trimmed = input.trim();
    const match = YMD_REGEX.exec(trimmed);
    if (match) {
      parseStrictYmd(trimmed);
      return trimmed;
    }
    if (trimmed.endsWith('T00:00:00.000Z')) {
      const ymd = trimmed.slice(0, 10);
      parseStrictYmd(ymd);
      return ymd;
    }
    return normalizeSlotCalendarYmd(new Date(trimmed));
  }
  if (Number.isNaN(input.getTime())) {
    throw new Error('Invalid date');
  }
  const isUtcMidnight =
    input.getUTCHours() === 0 &&
    input.getUTCMinutes() === 0 &&
    input.getUTCSeconds() === 0 &&
    input.getUTCMilliseconds() === 0;
  if (isUtcMidnight) {
    return getUtcCalendarYmd(input);
  }
  const isLocalMidnight =
    input.getHours() === 0 &&
    input.getMinutes() === 0 &&
    input.getSeconds() === 0 &&
    input.getMilliseconds() === 0;
  if (isLocalMidnight) {
    return getHostLocalCalendarYmd(input);
  }
  return getGymCalendarYmd(input, getGymTimeZone());
}

/** Monday-to-Sunday week bounds (UTC midnight) for a given `YYYY-MM-DD` calendar date. */
export function getUtcWeekBoundsForYmd(ymd: string): { weekStart: Date; weekEnd: Date } {
  const date = parseToUtcMidnight(ymd);
  const utcDay = date.getUTCDay(); // 0 = Sun, 1 = Mon, ... 6 = Sat
  const diffToMonday = utcDay === 0 ? -6 : 1 - utcDay;
  const weekStart = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + diffToMonday));
  const weekEnd = new Date(Date.UTC(weekStart.getUTCFullYear(), weekStart.getUTCMonth(), weekStart.getUTCDate() + 6));
  return { weekStart, weekEnd };
}

/** First-to-last day of the calendar month (UTC midnight) for a given `YYYY-MM-DD` calendar date. */
export function getUtcMonthBoundsForYmd(ymd: string): { monthStart: Date; monthEnd: Date } {
  const { year, month } = parseStrictYmd(ymd);
  const monthStart = new Date(Date.UTC(year, month - 1, 1));
  const monthEnd = new Date(Date.UTC(year, month, 0));
  return { monthStart, monthEnd };
}

export function getSlotStartUtcMs(slotDate: Date | string, startTime: string): number {
  const ymd = normalizeSlotCalendarYmd(slotDate);
  return gymWallTimeToUtcMs(ymd, startTime, getGymTimeZone());
}

export function getSlotEndUtcMs(slotDate: Date | string, endTime: string): number {
  const ymd = normalizeSlotCalendarYmd(slotDate);
  return gymWallTimeToUtcMs(ymd, endTime, getGymTimeZone());
}

export function hasSlotStarted(slotDate: Date | string, startTime: string, now: Date = new Date()): boolean {
  return getSlotStartUtcMs(slotDate, startTime) <= now.getTime();
}

export function hasSlotEnded(slotDate: Date | string, endTime: string, now: Date = new Date()): boolean {
  return getSlotEndUtcMs(slotDate, endTime) <= now.getTime();
}

export function getGymDayRangeUtc(ymd: string) {
  return getGymDayUtcRange(ymd, getGymTimeZone());
}

export function getGymMonthRangeUtc(year: number, month1Based: number) {
  return getGymMonthUtcRange(year, month1Based, getGymTimeZone());
}

export {
  addCalendarMonthsYmd,
  intervalsOverlap,
  isValidTimeHm,
  isValidYmd,
  parseStrictYmd,
  parseTimeHmToMinutes,
};
