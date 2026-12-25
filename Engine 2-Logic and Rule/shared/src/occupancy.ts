export interface OccupancySectionInput {
  id: number;
  name: string;
  type: string;
  capacity: number;
  color: string;
}

export interface OccupancySlotInput {
  id?: number;
  sectionId: number;
  date: Date | string;
  startTime?: string;
  endTime?: string;
  status?: string;
  bookedBookingsCount?: number;
}

export interface OccupancyBookingInput {
  status?: string | null;
  slot?: {
    id?: number;
    date?: Date | string | null;
    startTime?: string | null;
    endTime?: string | null;
    sectionId?: number | null;
    section?: {
      id?: number | null;
      type?: string | null;
      name?: string | null;
    } | null;
  } | null;
}

export interface ComputedSectionOccupancy {
  id: number;
  name: string;
  type: string;
  capacity: number;
  currentOccupancy: number;
  color: string;
  upcomingBooked: number;
}

export interface ComputedGymOccupancy {
  sections: ComputedSectionOccupancy[];
  totalOccupancy: number;
  totalCapacity: number;
  occupancyRate: number;
}

/** Walk-in baseline disabled (0) so occupancy reflects real bookings only. */
export const WALK_IN_ESTIMATE = 0;

const COUNTED_BOOKING_STATUSES = new Set(['CONFIRMED', 'PENDING', 'COMPLETED']);

export function isOccupancyCountedStatus(status?: string | null): boolean {
  if (!status) return false;
  return COUNTED_BOOKING_STATUSES.has(String(status).trim().toUpperCase());
}

export function formatLocalYmd(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatLocalHms(date: Date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/**
 * Normalize a Date or date string to YYYY-MM-DD.
 * Prisma @db.Date columns arrive as UTC midnight (T00:00:00.000Z), whereas local ISO strings
 * produced by startOfDay(new Date()).toISOString() or new Date().toISOString() represent local dates.
 */
export function normalizeOccupancyCalendarYmd(input: Date | string): string {
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    if (trimmed.endsWith('T00:00:00.000Z')) return trimmed.slice(0, 10);
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return '';
    return formatLocalYmd(parsed);
  }
  if (Number.isNaN(input.getTime())) return '';
  const isUtcMidnight =
    input.getUTCHours() === 0 &&
    input.getUTCMinutes() === 0 &&
    input.getUTCSeconds() === 0 &&
    input.getUTCMilliseconds() === 0;
  if (isUtcMidnight) {
    const y = input.getUTCFullYear();
    const m = String(input.getUTCMonth() + 1).padStart(2, '0');
    const d = String(input.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return formatLocalYmd(input);
}

function bookingMatchesSection(
  booking: OccupancyBookingInput,
  section: OccupancySectionInput
): boolean {
  const slotSectionId = booking.slot?.sectionId ?? booking.slot?.section?.id;
  if (slotSectionId !== undefined && slotSectionId !== null) {
    return Number(slotSectionId) === section.id;
  }
  const slotType = String(booking.slot?.section?.type || '').trim().toUpperCase();
  if (slotType && slotType === String(section.type || '').trim().toUpperCase()) {
    return true;
  }
  const slotName = String(booking.slot?.section?.name || '').trim().toLowerCase();
  return Boolean(slotName && slotName === section.name.trim().toLowerCase());
}

export function computeOccupancySnapshot(params: {
  sections: OccupancySectionInput[];
  slots?: OccupancySlotInput[];
  bookings?: OccupancyBookingInput[];
  now?: Date;
}): ComputedGymOccupancy {
  const now = params.now ?? new Date();
  const todayYmd = formatLocalYmd(now);

  const countedBookingsWithYmd = (params.bookings || [])
    .filter((b) => isOccupancyCountedStatus(b?.status) && Boolean(b?.slot?.date))
    .map((b) => ({
      booking: b,
      ymd: normalizeOccupancyCalendarYmd(b.slot!.date!),
    }))
    .filter((item) => item.ymd !== '');

  const slotsWithYmd = (params.slots || [])
    .map((s) => ({
      slot: s,
      ymd: normalizeOccupancyCalendarYmd(s.date),
    }))
    .filter((item) => item.ymd !== '');

  const computedSections: ComputedSectionOccupancy[] = params.sections.map((section) => {
    const cap = Math.max(0, Number(section.capacity) || 0);

    let todayBooked = 0;
    let upcomingBooked = 0;

    if (params.bookings !== undefined) {
      for (const { booking, ymd } of countedBookingsWithYmd) {
        if (!bookingMatchesSection(booking, section)) continue;
        if (ymd === todayYmd) {
          todayBooked += 1;
        } else if (ymd > todayYmd) {
          upcomingBooked += 1;
        }
      }
    } else {
      for (const { slot, ymd } of slotsWithYmd) {
        if (Number(slot.sectionId) !== section.id) continue;
        const count = Math.max(0, Number(slot.bookedBookingsCount) || 0);
        if (ymd === todayYmd) {
          todayBooked += count;
        } else if (ymd > todayYmd) {
          upcomingBooked += count;
        }
      }
    }

    const currentOccupancy = Math.min(cap, todayBooked + WALK_IN_ESTIMATE);

    return {
      id: section.id,
      name: section.name,
      type: section.type,
      capacity: cap,
      currentOccupancy,
      color: section.color,
      upcomingBooked,
    };
  });

  const totalOccupancy = computedSections.reduce((sum, s) => sum + s.currentOccupancy, 0);
  const totalCapacity = computedSections.reduce((sum, s) => sum + s.capacity, 0);
  const occupancyRate = totalCapacity > 0 ? Math.round((totalOccupancy / totalCapacity) * 100) : 0;

  return {
    sections: computedSections,
    totalOccupancy,
    totalCapacity,
    occupancyRate,
  };
}
