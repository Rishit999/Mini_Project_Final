export type ScheduleSectionType = 'CARDIO' | 'WEIGHTS' | 'YOGA' | 'PERSONAL_TRAINING';

export interface BaseTimeSlotDef {
  index: number;
  startTime: string;
  endTime: string;
  period: 'MORNING' | 'MIDDAY' | 'EVENING';
}

export const STANDARD_TIME_SLOTS: readonly BaseTimeSlotDef[] = [
  { index: 0, startTime: '05:30', endTime: '06:30', period: 'MORNING' },
  { index: 1, startTime: '06:30', endTime: '07:30', period: 'MORNING' },
  { index: 2, startTime: '07:30', endTime: '08:30', period: 'MORNING' },
  { index: 3, startTime: '09:00', endTime: '10:00', period: 'MORNING' },
  { index: 4, startTime: '10:00', endTime: '11:00', period: 'MORNING' },
  { index: 5, startTime: '11:00', endTime: '12:00', period: 'MIDDAY' },
  { index: 6, startTime: '14:00', endTime: '15:00', period: 'MIDDAY' },
  { index: 7, startTime: '15:00', endTime: '16:00', period: 'MIDDAY' },
  { index: 8, startTime: '17:00', endTime: '18:00', period: 'EVENING' },
  { index: 9, startTime: '18:00', endTime: '19:00', period: 'EVENING' },
  { index: 10, startTime: '19:00', endTime: '20:00', period: 'EVENING' },
  { index: 11, startTime: '20:00', endTime: '21:00', period: 'EVENING' },
] as const;

export const DEFAULT_SCHEDULE_SECTIONS: ReadonlyArray<{
  id: number;
  type: ScheduleSectionType;
  name: string;
  capacity: number;
}> = [
  { id: 1, type: 'CARDIO', name: 'Cardio Zone', capacity: 30 },
  { id: 2, type: 'WEIGHTS', name: 'Weight Training', capacity: 25 },
  { id: 3, type: 'YOGA', name: 'Yoga Studio', capacity: 20 },
  { id: 4, type: 'PERSONAL_TRAINING', name: 'Personal Training', capacity: 10 },
];

interface DayRule {
  baseIndices: readonly number[];
  droppableMidday: readonly number[];
}

const SCHEDULE_RULES: Record<
  ScheduleSectionType,
  { weekday: DayRule; saturday: DayRule; sunday: DayRule }
> = {
  CARDIO: {
    // Mon-Fri: 12 slots; drop 0..3 midday slots
    weekday: {
      baseIndices: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      droppableMidday: [5, 6, 7],
    },
    // Saturday: 8 slots
    saturday: {
      baseIndices: [0, 1, 2, 3, 5, 6, 8, 9],
      droppableMidday: [5, 6],
    },
    // Sunday: 5 slots (mornings only)
    sunday: {
      baseIndices: [0, 1, 2, 3, 4],
      droppableMidday: [],
    },
  },
  WEIGHTS: {
    // Mon-Fri: 12 slots; drop up to 2 midday slots so neighbouring weekdays never tie
    weekday: {
      baseIndices: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      droppableMidday: [5, 6],
    },
    // Saturday: 9 slots
    saturday: {
      baseIndices: [0, 1, 2, 3, 5, 6, 8, 9, 10],
      droppableMidday: [5, 6],
    },
    // Sunday: 5 slots
    sunday: {
      baseIndices: [0, 1, 2, 8, 9],
      droppableMidday: [],
    },
  },
  YOGA: {
    // Mon-Fri: 6 slots (early mornings and evenings)
    weekday: {
      baseIndices: [0, 1, 2, 8, 9, 10],
      droppableMidday: [],
    },
    // Saturday: 7 slots
    saturday: {
      baseIndices: [0, 1, 2, 5, 8, 9, 10],
      droppableMidday: [5],
    },
    // Sunday: 8 slots
    sunday: {
      baseIndices: [0, 1, 2, 3, 5, 6, 8, 9],
      droppableMidday: [5, 6],
    },
  },
  PERSONAL_TRAINING: {
    // Mon-Fri: 8 slots
    weekday: {
      baseIndices: [1, 2, 3, 5, 8, 9, 10, 11],
      droppableMidday: [5],
    },
    // Saturday: 6 slots
    saturday: {
      baseIndices: [1, 2, 5, 8, 9, 10],
      droppableMidday: [5],
    },
    // Sunday: 3 slots
    sunday: {
      baseIndices: [1, 3, 8],
      droppableMidday: [],
    },
  },
};

// Preserve legacy mock template IDs (101..106) so existing localStorage bookings remain valid
const LEGACY_TEMPLATE_IDS = new Map<string, number>([
  ['2:0', 101], // Weight Training 05:30-06:30
  ['1:2', 102], // Cardio Zone 07:30-08:30
  ['3:0', 103], // Yoga Studio 05:30-06:30
  ['4:8', 104], // Personal Training 17:00-18:00
  ['2:9', 105], // Weight Training 18:00-19:00
  ['1:11', 106], // Cardio Zone 20:00-21:00
]);

export interface ScheduledSlotItem {
  templateId: number;
  sectionId: number;
  sectionType: ScheduleSectionType;
  startTime: string;
  endTime: string;
  index: number;
}

export function getSlotTemplateId(sectionId: number, slotIndex: number): number {
  const legacy = LEGACY_TEMPLATE_IDS.get(`${sectionId}:${slotIndex}`);
  if (legacy !== undefined) return legacy;
  return 200 + (sectionId - 1) * 20 + slotIndex;
}

const TEMPLATE_REVERSE_MAP = new Map<number, { sectionId: number; sectionType: ScheduleSectionType; index: number }>();
for (const sec of DEFAULT_SCHEDULE_SECTIONS) {
  for (const slot of STANDARD_TIME_SLOTS) {
    const tid = getSlotTemplateId(sec.id, slot.index);
    TEMPLATE_REVERSE_MAP.set(tid, { sectionId: sec.id, sectionType: sec.type, index: slot.index });
  }
}

export function resolveScheduledSlotTemplate(templateId: number): ScheduledSlotItem | null {
  const meta = TEMPLATE_REVERSE_MAP.get(templateId);
  if (!meta) return null;
  const base = STANDARD_TIME_SLOTS[meta.index];
  if (!base) return null;
  return {
    templateId,
    sectionId: meta.sectionId,
    sectionType: meta.sectionType,
    startTime: base.startTime,
    endTime: base.endTime,
    index: base.index,
  };
}

function normalizeSectionType(sectionType: string): ScheduleSectionType | null {
  const upper = String(sectionType || '').trim().toUpperCase();
  if (upper in SCHEDULE_RULES) {
    return upper as ScheduleSectionType;
  }
  return null;
}

function parseYmdParts(ymd: string): { year: number; month: number; dayOfMonth: number; dayOfWeek: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || '').trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const dayOfMonth = Number(m[3]);
  const utcDate = new Date(Date.UTC(year, month - 1, dayOfMonth));
  if (Number.isNaN(utcDate.getTime())) return null;
  return {
    year,
    month,
    dayOfMonth,
    dayOfWeek: utcDate.getUTCDay(), // 0 = Sun, 6 = Sat
  };
}

/**
 * Deterministic daily slot schedule for a given YYYY-MM-DD date and zone.
 */
export function getScheduledSlotsForDate(
  ymd: string,
  section: { sectionId: number; sectionType: string }
): ScheduledSlotItem[] {
  const parts = parseYmdParts(ymd);
  const normalizedType = normalizeSectionType(section.sectionType);
  if (!parts || !normalizedType) return [];

  const rules = SCHEDULE_RULES[normalizedType];
  const dayRule =
    parts.dayOfWeek === 0 ? rules.sunday : parts.dayOfWeek === 6 ? rules.saturday : rules.weekday;

  const dropCount = (parts.dayOfMonth * 7 + section.sectionId * 3) % 4;
  const droppedMidday = new Set(dayRule.droppableMidday.slice(0, dropCount));

  return dayRule.baseIndices
    .filter((idx) => !droppedMidday.has(idx))
    .map((idx) => {
      const slotDef = STANDARD_TIME_SLOTS[idx];
      return {
        templateId: getSlotTemplateId(section.sectionId, idx),
        sectionId: section.sectionId,
        sectionType: normalizedType,
        startTime: slotDef.startTime,
        endTime: slotDef.endTime,
        index: idx,
      };
    });
}

/**
 * Total scheduled slots on a given YYYY-MM-DD date (either across all default zones or for one zone).
 */
export function getTotalScheduledSlotsForDate(
  ymd: string,
  section?: { id: number; type: string } | null
): number {
  if (section) {
    return getScheduledSlotsForDate(ymd, {
      sectionId: section.id,
      sectionType: section.type,
    }).length;
  }
  return DEFAULT_SCHEDULE_SECTIONS.reduce(
    (sum, s) => sum + getScheduledSlotsForDate(ymd, { sectionId: s.id, sectionType: s.type }).length,
    0
  );
}
