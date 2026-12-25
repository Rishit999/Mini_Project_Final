/**
 * Consistent calendar-date helpers for GymSlot / Membership `@db.Date` columns.
 * All `@db.Date` values are stored and queried as UTC midnight (`YYYY-MM-DDT00:00:00.000Z`),
 * while "today" is always determined from the server's local calendar date (e.g. IST UTC+05:30).
 */

const YMD_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Format a local Date's calendar year/month/day as `YYYY-MM-DD`. */
export function getLocalCalendarYmd(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Extract the UTC calendar date `YYYY-MM-DD` from a `@db.Date` Date returned by Prisma. */
export function getUtcCalendarYmd(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Parse a `YYYY-MM-DD` string (or Date/ISO string) into UTC midnight (`YYYY-MM-DDT00:00:00.000Z`). */
export function parseToUtcMidnight(input: string | Date): Date {
  if (input instanceof Date) {
    return new Date(Date.UTC(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate()));
  }
  const trimmed = String(input).trim();
  const match = YMD_REGEX.exec(trimmed);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    return new Date(Date.UTC(year, month - 1, day));
  }
  const parsed = new Date(trimmed);
  return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
}

/** Return a UTC-midnight Date for `baseYmd` plus `days` calendar days. */
export function addUtcDaysFromYmd(baseYmd: string, days: number): Date {
  const base = parseToUtcMidnight(baseYmd);
  return new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + days));
}

/** Signed calendar day difference (`targetYmd - baseYmd`) using UTC midnight timestamps. */
export function diffCalendarDaysYmd(targetYmd: string, baseYmd: string): number {
  const targetMs = parseToUtcMidnight(targetYmd).getTime();
  const baseMs = parseToUtcMidnight(baseYmd).getTime();
  return Math.round((targetMs - baseMs) / MS_PER_DAY);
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
    if (match) return trimmed;
    if (trimmed.endsWith('T00:00:00.000Z')) return trimmed.slice(0, 10);
    return normalizeSlotCalendarYmd(new Date(trimmed));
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
    return getLocalCalendarYmd(input);
  }
  return getUtcCalendarYmd(input);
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
