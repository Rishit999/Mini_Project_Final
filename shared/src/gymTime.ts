export const DEFAULT_GYM_TIMEZONE = 'Asia/Kolkata';

const YMD_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const HM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export interface GymDateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  ymd: string;
  hm: string;
  minutesSinceMidnight: number;
}

/** Format an instant into calendar/clock parts in the configured gym IANA timezone. */
export function getGymNowParts(
  date: Date = new Date(),
  timeZone: string = DEFAULT_GYM_TIMEZONE
): GymDateTimeParts {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const rawHour = Number(map.hour);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(map.minute);
  const second = Number(map.second);

  const ymd = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const hm = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    ymd,
    hm,
    minutesSinceMidnight: hour * 60 + minute,
  };
}

/** Get the current `YYYY-MM-DD` calendar date in the gym timezone. */
export function getGymCalendarYmd(
  date: Date = new Date(),
  timeZone: string = DEFAULT_GYM_TIMEZONE
): string {
  return getGymNowParts(date, timeZone).ymd;
}

/** Validate and decompose a strict `YYYY-MM-DD` calendar date (rejects e.g. `2027-02-30`). */
export function parseStrictYmd(ymd: string): { year: number; month: number; day: number } {
  const trimmed = String(ymd || '').trim();
  const match = YMD_REGEX.exec(trimmed);
  if (!match) {
    throw new Error(`Invalid date format "${ymd}". Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date "${ymd}".`);
  }
  return { year, month, day };
}

export function isValidYmd(ymd: string): boolean {
  try {
    parseStrictYmd(ymd);
    return true;
  } catch {
    return false;
  }
}

/** Parse strict 24h `HH:MM` (00:00..23:59) into minutes since midnight. Rejects 24:00/25:00 etc. */
export function parseTimeHmToMinutes(hm: string): number {
  const trimmed = String(hm || '').trim();
  const match = HM_REGEX.exec(trimmed);
  if (!match) {
    throw new Error(`Invalid time format "${hm}". Expected 24h HH:MM.`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

export function isValidTimeHm(hm: string): boolean {
  return HM_REGEX.test(String(hm || '').trim());
}

/** True iff two half-open intervals [startA, endA) and [startB, endB) overlap. Exact adjacency returns false. */
export function intervalsOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number
): boolean {
  return startA < endB && startB < endA;
}

/** Return the number of days in a given 1-based month of a year. */
export function daysInCalendarMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

/**
 * Add `months` calendar months to `YYYY-MM-DD`.
 * When `clampMonthEnd` is true (default), day overflows like Jan 31 + 1 month clamp to Feb 28/29.
 */
export function addCalendarMonthsYmd(
  ymd: string,
  months: number,
  clampMonthEnd: boolean = true
): string {
  const { year, month, day } = parseStrictYmd(ymd);
  if (!Number.isInteger(months)) {
    throw new Error(`months must be an integer, got ${months}`);
  }

  if (!clampMonthEnd) {
    const d = new Date(Date.UTC(year, month - 1 + months, day));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  }

  const totalMonths = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12 + 1;
  const maxDay = daysInCalendarMonth(targetYear, targetMonth);
  const targetDay = Math.min(day, maxDay);

  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
}

/**
 * Convert a gym-local `(YYYY-MM-DD, HH:MM)` wall time to an exact UTC epoch timestamp in milliseconds.
 */
export function gymWallTimeToUtcMs(
  ymd: string,
  hm: string,
  timeZone: string = DEFAULT_GYM_TIMEZONE
): number {
  const { year, month, day } = parseStrictYmd(ymd);
  const mins = parseTimeHmToMinutes(hm);
  const hour = Math.floor(mins / 60);
  const minute = mins % 60;

  // Initial guess treating wall clock as UTC, then converge using Intl timezone offset.
  let guessMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const targetAsUtcMs = guessMs;

  for (let i = 0; i < 3; i++) {
    const parts = getGymNowParts(new Date(guessMs), timeZone);
    const renderedAsUtcMs = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
      0
    );
    const delta = targetAsUtcMs - renderedAsUtcMs;
    if (delta === 0) break;
    guessMs += delta;
  }

  return guessMs;
}

/** Get the start and end UTC instants [startMs, endMsExclusive) for a gym-local calendar date `YYYY-MM-DD`. */
export function getGymDayUtcRange(
  ymd: string,
  timeZone: string = DEFAULT_GYM_TIMEZONE
): { start: Date; endExclusive: Date } {
  const startMs = gymWallTimeToUtcMs(ymd, '00:00', timeZone);
  const { year, month, day } = parseStrictYmd(ymd);
  const nextUtc = new Date(Date.UTC(year, month - 1, day + 1));
  const nextYmd = `${nextUtc.getUTCFullYear()}-${String(nextUtc.getUTCMonth() + 1).padStart(2, '0')}-${String(nextUtc.getUTCDate()).padStart(2, '0')}`;
  const endMs = gymWallTimeToUtcMs(nextYmd, '00:00', timeZone);
  return { start: new Date(startMs), endExclusive: new Date(endMs) };
}

/** Get the start and end UTC instants [start, endExclusive) for a gym-local calendar month `YYYY-MM`. */
export function getGymMonthUtcRange(
  year: number,
  month1Based: number,
  timeZone: string = DEFAULT_GYM_TIMEZONE
): { start: Date; endExclusive: Date } {
  const startYmd = `${String(year).padStart(4, '0')}-${String(month1Based).padStart(2, '0')}-01`;
  const nextMonth = month1Based === 12 ? 1 : month1Based + 1;
  const nextYear = month1Based === 12 ? year + 1 : year;
  const endYmd = `${String(nextYear).padStart(4, '0')}-${String(nextMonth).padStart(2, '0')}-01`;
  return {
    start: new Date(gymWallTimeToUtcMs(startYmd, '00:00', timeZone)),
    endExclusive: new Date(gymWallTimeToUtcMs(endYmd, '00:00', timeZone)),
  };
}

const MONTH_SHORT_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function getTzDisplayShort(timeZone: string): string {
  return timeZone === 'Asia/Kolkata' ? 'IST' : timeZone;
}

/**
 * Extract a calendar `YYYY-MM-DD` date safely without host-TZ shifts.
 * Treats date-only strings and `T00:00:00` UTC-midnight instants as exact calendar dates.
 */
export function normalizeCalendarDateYmd(
  input: Date | string | null | undefined,
  timeZone: string = DEFAULT_GYM_TIMEZONE
): string | null {
  if (input === null || input === undefined || input === '') return null;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (YMD_REGEX.test(trimmed)) {
      return isValidYmd(trimmed) ? trimmed : null;
    }
    const utcMidnightMatch = /^(\d{4}-\d{2}-\d{2})T00:00:00(?:\.\d+)?(?:Z|\+00:00)?$/i.exec(trimmed);
    if (utcMidnightMatch) {
      return isValidYmd(utcMidnightMatch[1]) ? utcMidnightMatch[1] : null;
    }
  }
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return null;
  if (
    d.getUTCHours() === 0 &&
    d.getUTCMinutes() === 0 &&
    d.getUTCSeconds() === 0 &&
    d.getUTCMilliseconds() === 0
  ) {
    const utcYmd = `${String(d.getUTCFullYear()).padStart(4, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    if (isValidYmd(utcYmd)) return utcYmd;
  }
  return getGymCalendarYmd(d, timeZone);
}

/** Format `YYYY-MM-DD` deterministically as e.g. `12 Dec 2026`. */
export function formatAbsoluteCalendarYmd(ymd: string): string {
  const { year, month, day } = parseStrictYmd(ymd);
  return `${day} ${MONTH_SHORT_NAMES[month - 1]} ${year}`;
}

/** Return `'Today'`, `'Yesterday'`, `'2 days ago'`, `'Tomorrow'`, or `null` relative to `now` in gym time. */
export function getRelativeDayLabel(
  targetYmd: string,
  now: Date = new Date(),
  timeZone: string = DEFAULT_GYM_TIMEZONE
): 'Today' | 'Yesterday' | '2 days ago' | 'Tomorrow' | null {
  const { year: ty, month: tm, day: td } = parseStrictYmd(targetYmd);
  const todayYmd = getGymCalendarYmd(now, timeZone);
  const { year: ny, month: nm, day: nd } = parseStrictYmd(todayYmd);
  const diffDays = Math.round(
    (Date.UTC(ty, tm - 1, td) - Date.UTC(ny, nm - 1, nd)) / 86400000
  );
  if (diffDays === 0) return 'Today';
  if (diffDays === -1) return 'Yesterday';
  if (diffDays === -2) return '2 days ago';
  if (diffDays === 1) return 'Tomorrow';
  return null;
}

/** Format a 24h `HH:MM` pair like `18:00`–`19:00` -> `6:00–7:00 PM IST`. */
export function formatSessionTimeRange(
  startTime?: string | null,
  endTime?: string | null,
  timeZone: string = DEFAULT_GYM_TIMEZONE
): string | null {
  if (!startTime || !isValidTimeHm(startTime)) return null;
  const startMins = parseTimeHmToMinutes(startTime);
  const sHour24 = Math.floor(startMins / 60);
  const sMin = startMins % 60;
  const sPeriod = sHour24 >= 12 ? 'PM' : 'AM';
  const sHour12 = sHour24 % 12 === 0 ? 12 : sHour24 % 12;
  const startClock = `${sHour12}:${String(sMin).padStart(2, '0')}`;
  const tzLabel = getTzDisplayShort(timeZone);

  if (!endTime || !isValidTimeHm(endTime)) {
    return `${startClock} ${sPeriod} ${tzLabel}`;
  }

  const endMins = parseTimeHmToMinutes(endTime);
  const eHour24 = Math.floor(endMins / 60);
  const eMin = endMins % 60;
  const ePeriod = eHour24 >= 12 ? 'PM' : 'AM';
  const eHour12 = eHour24 % 12 === 0 ? 12 : eHour24 % 12;
  const endClock = `${eHour12}:${String(eMin).padStart(2, '0')}`;

  if (sPeriod === ePeriod) {
    return `${startClock}–${endClock} ${ePeriod} ${tzLabel}`;
  }
  return `${startClock} ${sPeriod}–${endClock} ${ePeriod} ${tzLabel}`;
}

/** Format a gym session line: e.g. `Yesterday, 12 Dec 2026 · 6:00–7:00 PM IST` or `'Date unavailable'`. */
export function formatTicketSessionDate(
  slotDate: Date | string | null | undefined,
  startTime?: string | null,
  endTime?: string | null,
  now: Date = new Date(),
  timeZone: string = DEFAULT_GYM_TIMEZONE
): string {
  const ymd = normalizeCalendarDateYmd(slotDate, timeZone);
  if (!ymd) return 'Date unavailable';
  const abs = formatAbsoluteCalendarYmd(ymd);
  const rel = getRelativeDayLabel(ymd, now, timeZone);
  const datePart = rel ? `${rel}, ${abs}` : abs;
  const timePart = formatSessionTimeRange(startTime, endTime, timeZone);
  return timePart ? `${datePart} · ${timePart}` : datePart;
}

/** Format an instant (`bookedAt` or `checkedInAt`) in gym time: e.g. `2 days ago, 11 Dec 2026 · 8:15 PM IST`. */
export function formatTicketTimestamp(
  timestamp: Date | string | null | undefined,
  now: Date = new Date(),
  timeZone: string = DEFAULT_GYM_TIMEZONE
): string | null {
  if (timestamp === null || timestamp === undefined || timestamp === '') return null;
  const d = timestamp instanceof Date ? timestamp : new Date(timestamp);
  if (Number.isNaN(d.getTime())) return null;

  const parts = getGymNowParts(d, timeZone);
  const abs = formatAbsoluteCalendarYmd(parts.ymd);
  const rel = getRelativeDayLabel(parts.ymd, now, timeZone);
  const datePart = rel ? `${rel}, ${abs}` : abs;

  const period = parts.hour >= 12 ? 'PM' : 'AM';
  const hour12 = parts.hour % 12 === 0 ? 12 : parts.hour % 12;
  const clock = `${hour12}:${String(parts.minute).padStart(2, '0')} ${period} ${getTzDisplayShort(timeZone)}`;

  return `${datePart} · ${clock}`;
}

/** Returns true if a CONFIRMED/PENDING booking's scheduled session end time is in the past (missed/expired). */
export function isTicketSessionExpired(
  status: string | undefined,
  slotDate: Date | string | null | undefined,
  endTime?: string | null,
  now: Date = new Date(),
  timeZone: string = DEFAULT_GYM_TIMEZONE
): boolean {
  const normalizedStatus = String(status || '').toUpperCase();
  if (normalizedStatus !== 'CONFIRMED' && normalizedStatus !== 'PENDING') {
    return false;
  }
  const ymd = normalizeCalendarDateYmd(slotDate, timeZone);
  if (!ymd || !endTime || !isValidTimeHm(endTime)) {
    return false;
  }
  try {
    return gymWallTimeToUtcMs(ymd, endTime, timeZone) <= now.getTime();
  } catch {
    return false;
  }
}
