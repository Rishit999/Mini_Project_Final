// Mock data fallback for standalone frontend mode (when backend is offline)
// Uses per-user storage in localStorage so user actions persist isolated per account!
import {
  addDays,
  differenceInCalendarDays,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import {
  BOOKING_WINDOW_DAYS,
  calculateSlotPricing,
  getMembershipBenefits,
  getRemainingBenefit,
  isZoneAllowedForTier,
  normalizeTier,
} from '../../../shared/src/membershipBenefits';
import {
  computeOccupancySnapshot,
} from '../../../shared/src/occupancy';
import {
  getScheduledSlotsForDate,
  resolveScheduledSlotTemplate,
} from '../../../shared/src/slotSchedule';

const TEAM_ADMINS = [
  { id: 3, email: 'niranjan@gmail.com', password: '1452006' },
  { id: 4, email: 'rishit@gmail.com', password: '2852005' },
  { id: 5, email: 'akash@gmail.com', password: '1752006' },
  { id: 6, email: 'gaurav@gmail.com', password: '3052006' },
] as const;

const STORAGE_KEY_USER_BOOKINGS = 'gymverse_mock_user_bookings_v2';
const STORAGE_KEY_USER_MEMBERSHIPS = 'gymverse_mock_user_memberships_v2';
const STORAGE_KEY_REGISTERED_USERS = 'gymverse_mock_registered_users_v2';
const STORAGE_KEY_PAYMENTS = 'gymverse_mock_payments';
const STORAGE_KEY_COUPONS = 'gymverse_mock_coupons';
const STORAGE_KEY_TRAINERS = 'gymverse_mock_trainers';
const STORAGE_KEY_RULES = 'gymverse_mock_rules';

// Legacy keys for one-time safe migration
const LEGACY_STORAGE_KEY_BOOKINGS = 'gymverse_mock_bookings';
const LEGACY_STORAGE_KEY_MEMBERSHIP = 'gymverse_mock_membership';

export function getActiveUserEmail(): string {
  try {
    const raw = localStorage.getItem('gymverse-auth');
    if (raw) {
      const parsed = JSON.parse(raw);
      const email = parsed?.state?.user?.email;
      if (email) return String(email).trim().toLowerCase();
    }
  } catch { }
  return 'demo@gymverse.com';
}

// One-time safe migration of legacy global data to demo@gymverse.com only
function runLegacyMigration() {
  try {
    const legacyMem = localStorage.getItem(LEGACY_STORAGE_KEY_MEMBERSHIP);
    const existingUserMems = localStorage.getItem(STORAGE_KEY_USER_MEMBERSHIPS);
    if (legacyMem && !existingUserMems) {
      let parsedMem = null;
      try { parsedMem = JSON.parse(legacyMem); } catch { }
      if (parsedMem) {
        localStorage.setItem(STORAGE_KEY_USER_MEMBERSHIPS, JSON.stringify({
          'demo@gymverse.com': parsedMem,
        }));
      }
      localStorage.removeItem(LEGACY_STORAGE_KEY_MEMBERSHIP);
    }

    const legacyBk = localStorage.getItem(LEGACY_STORAGE_KEY_BOOKINGS);
    const existingUserBks = localStorage.getItem(STORAGE_KEY_USER_BOOKINGS);
    if (legacyBk && !existingUserBks) {
      let parsedBk = null;
      try { parsedBk = JSON.parse(legacyBk); } catch { }
      if (parsedBk && Array.isArray(parsedBk)) {
        localStorage.setItem(STORAGE_KEY_USER_BOOKINGS, JSON.stringify({
          'demo@gymverse.com': parsedBk,
        }));
      }
      localStorage.removeItem(LEGACY_STORAGE_KEY_BOOKINGS);
    }
  } catch { }
}
runLegacyMigration();

export function getStoredUserMemberships(): Record<string, any> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_USER_MEMBERSHIPS);
    if (raw) return JSON.parse(raw);
  } catch { }
  return {};
}

export function saveStoredUserMemberships(map: Record<string, any>) {
  try {
    localStorage.setItem(STORAGE_KEY_USER_MEMBERSHIPS, JSON.stringify(map));
  } catch { }
}

export function getStoredMembership(email?: string): any {
  const targetEmail = (email || getActiveUserEmail()).trim().toLowerCase();
  const allMems = getStoredUserMemberships();
  if (allMems[targetEmail] !== undefined) {
    return allMems[targetEmail];
  }

  // Only demo@gymverse.com starts with default active 12-month PREMIUM membership
  if (targetEmail === 'demo@gymverse.com') {
    const defaultDemo = {
      id: 1,
      tier: 'PREMIUM',
      status: 'ACTIVE',
      durationMonths: 12,
      startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
      endDate: new Date(Date.now() + 335 * 24 * 60 * 60 * 1000).toISOString(),
      monthlyFee: 2999,
      outstandingDues: 0,
      payment: {
        transactionId: 'TXN-MEM-8821-DEMO',
        amount: 28790,
        discount: 0,
        finalAmount: 28790,
        method: 'UPI',
        status: 'PAID',
        createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
      },
    };
    allMems['demo@gymverse.com'] = defaultDemo;
    saveStoredUserMemberships(allMems);
    return defaultDemo;
  }

  // New or other accounts start with NO membership
  return null;
}

export function saveStoredMembership(mem: any, email?: string) {
  const targetEmail = (email || getActiveUserEmail()).trim().toLowerCase();
  const allMems = getStoredUserMemberships();
  allMems[targetEmail] = mem;
  saveStoredUserMemberships(allMems);
}

export function getStoredUserBookings(): Record<string, any[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_USER_BOOKINGS);
    if (raw) return JSON.parse(raw);
  } catch { }
  return {};
}

export function saveStoredUserBookings(map: Record<string, any[]>) {
  try {
    localStorage.setItem(STORAGE_KEY_USER_BOOKINGS, JSON.stringify(map));
  } catch { }
}

export function getStoredBookings(email?: string): any[] {
  const targetEmail = (email || getActiveUserEmail()).trim().toLowerCase();
  const allBks = getStoredUserBookings();
  if (allBks[targetEmail]) {
    return allBks[targetEmail];
  }

  // Seed demo bookings only for demo@gymverse.com
  if (targetEmail === 'demo@gymverse.com') {
    const demoInitial = [
      {
        id: 1019,
        status: 'CONFIRMED',
        bookedAt: new Date().toISOString(),
        qrToken: 'GYMVERSE-BK-101-DEMO',
        payment: {
          transactionId: 'TXN-BK-9142-DEMO',
          amount: 399,
          discount: 40,
          couponCode: 'FIT10',
          finalAmount: 359,
          method: 'CARD',
          status: 'PAID',
          createdAt: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
        },
        slot: {
          date: new Date().toISOString(),
          startTime: '07:00',
          endTime: '08:00',
          section: { name: 'Cardio Zone', type: 'CARDIO', color: '#F0323C' },
          trainer: { name: 'Arjun Sharma' },
        },
      },
      {
        id: 1018,
        status: 'COMPLETED',
        bookedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
        slot: {
          date: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
          startTime: '18:00',
          endTime: '19:00',
          section: { name: 'Weight Training', type: 'WEIGHTS', color: '#3b82f6' },
          trainer: { name: 'Arjun Sharma' },
        },
      },
    ];
    allBks['demo@gymverse.com'] = demoInitial;
    saveStoredUserBookings(allBks);
    return demoInitial;
  }

  // Other accounts start with zero bookings
  return [];
}

export function saveStoredBookings(bookings: any[], email?: string) {
  const targetEmail = (email || getActiveUserEmail()).trim().toLowerCase();
  const allBks = getStoredUserBookings();
  allBks[targetEmail] = bookings;
  saveStoredUserBookings(allBks);
}

export function getStoredRegisteredUsers(): any[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_REGISTERED_USERS);
    if (raw) return JSON.parse(raw);
  } catch { }
  return [];
}

export function saveStoredRegisteredUser(user: any) {
  const users = getStoredRegisteredUsers();
  const existingIdx = users.findIndex((u) => u.email.toLowerCase() === user.email.toLowerCase());
  if (existingIdx >= 0) {
    users[existingIdx] = { ...users[existingIdx], ...user };
  } else {
    users.push(user);
  }
  try {
    localStorage.setItem(STORAGE_KEY_REGISTERED_USERS, JSON.stringify(users));
  } catch { }
}

export function getStoredPayments(): any[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_PAYMENTS);
    if (saved) return JSON.parse(saved);
  } catch { }

  const initial = [
    {
      id: 501,
      transactionId: 'TXN-MEM-8821-DEMO',
      type: 'Membership Plan',
      member: { firstName: 'Demo', lastName: 'Member', user: { email: 'demo@gymverse.com' } },
      membership: { tier: 'PREMIUM' },
      amount: 2999,
      membershipDiscount: 0,
      membershipTier: 'PREMIUM',
      discount: 0,
      couponCode: null,
      finalAmount: 2999,
      method: 'UPI',
      status: 'PAID',
      createdAt: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
    },
    {
      id: 502,
      transactionId: 'TXN-BK-9142-DEMO',
      type: 'Slot Booking',
      member: { firstName: 'Demo', lastName: 'Member', user: { email: 'demo@gymverse.com' } },
      booking: { slot: { section: { name: 'Cardio Zone' } } },
      amount: 399,
      membershipDiscount: 0,
      membershipTier: 'PREMIUM',
      discount: 40,
      couponCode: 'FIT10',
      finalAmount: 359,
      method: 'CARD',
      status: 'PAID',
      createdAt: new Date(Date.now() - 4 * 3600 * 1000).toISOString(),
    },
    {
      id: 503,
      transactionId: 'TXN-MEM-7411-DEMO',
      type: 'Membership Plan',
      member: { firstName: 'Rahul', lastName: 'Verma', user: { email: 'rahul@example.com' } },
      membership: { tier: 'VIP' },
      amount: 4999,
      membershipDiscount: 0,
      membershipTier: 'VIP',
      discount: 100,
      couponCode: 'WELCOME100',
      finalAmount: 4899,
      method: 'NET_BANKING',
      status: 'PAID',
      createdAt: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString(),
    },
    {
      id: 504,
      transactionId: 'TXN-BK-6320-REF',
      type: 'Slot Booking',
      member: { firstName: 'Pooja', lastName: 'Patel', user: { email: 'pooja@example.com' } },
      booking: { slot: { section: { name: 'Weight Training' } } },
      amount: 200,
      membershipDiscount: 0,
      membershipTier: null,
      discount: 0,
      couponCode: null,
      finalAmount: 200,
      method: 'UPI',
      status: 'REFUNDED',
      createdAt: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString(),
    },
  ];

  try { localStorage.setItem(STORAGE_KEY_PAYMENTS, JSON.stringify(initial)); } catch { }
  return initial;
}

export function saveStoredPayments(payments: any[]) {
  try { localStorage.setItem(STORAGE_KEY_PAYMENTS, JSON.stringify(payments)); } catch { }
}

export function getStoredCoupons(): any[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_COUPONS);
    if (saved) return JSON.parse(saved);
  } catch { }

  const initial = [
    { id: 1, code: 'FIT10', discountType: 'PERCENT', value: 10, description: '10% OFF on slot booking', usageLimit: 500, usedCount: 12, active: true },
    { id: 2, code: 'WELCOME100', discountType: 'FLAT', value: 100, description: 'Flat Rs.100 OFF', usageLimit: 200, usedCount: 8, active: true },
    { id: 3, code: 'GYM20', discountType: 'PERCENT', value: 20, description: '20% Mega Fitness Discount', usageLimit: 300, usedCount: 15, active: true },
  ];

  try { localStorage.setItem(STORAGE_KEY_COUPONS, JSON.stringify(initial)); } catch { }
  return initial;
}

export function saveStoredCoupons(coupons: any[]) {
  try { localStorage.setItem(STORAGE_KEY_COUPONS, JSON.stringify(coupons)); } catch { }
}

export function getStoredTrainers(): any[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_TRAINERS);
    if (saved) return JSON.parse(saved);
  } catch { }

  const initial = [
    { id: 1, name: 'Arjun Sharma', specialty: 'Strength & Conditioning', rating: 4.9, experience: 8, pricePerSlot: 299, bio: 'Powerlifting & functional fitness expert.', isActive: true },
    { id: 2, name: 'Priya Nair', specialty: 'Yoga & Mindfulness', rating: 4.8, experience: 6, pricePerSlot: 249, bio: 'Certified Hatha & Vinyasa yoga instructor.', isActive: true },
    { id: 3, name: 'Ravi Kumar', specialty: 'Cardio & HIIT', rating: 4.7, experience: 5, pricePerSlot: 199, bio: 'Marathon runner & high-intensity interval specialist.', isActive: true },
    { id: 4, name: 'Meera Pillai', specialty: 'Personal Training & Nutrition', rating: 4.9, experience: 7, pricePerSlot: 349, bio: 'Certified personal trainer and nutritionist.', isActive: true },
  ];

  try { localStorage.setItem(STORAGE_KEY_TRAINERS, JSON.stringify(initial)); } catch { }
  return initial;
}

export function saveStoredTrainers(trainers: any[]) {
  try { localStorage.setItem(STORAGE_KEY_TRAINERS, JSON.stringify(trainers)); } catch { }
}



export const MOCK_TRAINERS = [
  { id: 1, name: 'Arjun Sharma', specialty: 'Strength & Conditioning', rating: 4.9, experience: 8, pricePerSlot: 299, bio: 'Powerlifting & functional fitness expert.' },
  { id: 2, name: 'Priya Nair', specialty: 'Yoga & Mindfulness', rating: 4.8, experience: 6, pricePerSlot: 249, bio: 'Certified Hatha & Vinyasa yoga instructor.' },
  { id: 3, name: 'Ravi Kumar', specialty: 'Cardio & HIIT', rating: 4.7, experience: 5, pricePerSlot: 199, bio: 'Marathon runner & high-intensity interval specialist.' },
  { id: 4, name: 'Meera Pillai', specialty: 'Personal Training & Nutrition', rating: 4.9, experience: 7, pricePerSlot: 349, bio: 'Certified personal trainer and nutritionist.' },
];

export const MOCK_COUPONS = [
  { id: 1, code: 'FIT10', discountType: 'PERCENT', value: 10, description: '10% OFF on slot booking', usageLimit: 500, active: true },
  { id: 2, code: 'WELCOME100', discountType: 'FLAT', value: 100, description: 'Flat Rs.100 OFF', usageLimit: 200, active: true },
  { id: 3, code: 'GYM20', discountType: 'PERCENT', value: 20, description: '20% Mega Fitness Discount', usageLimit: 300, active: true },
];

const DEFAULT_SECTIONS = [
  { id: 1, name: 'Cardio Zone', type: 'CARDIO', capacity: 30, color: '#F0323C', description: 'Treadmills, ellipticals, bikes.' },
  { id: 2, name: 'Weight Training', type: 'WEIGHTS', capacity: 25, color: '#F0323C', description: 'Free weights, power racks, cable machines.' },
  { id: 3, name: 'Yoga Studio', type: 'YOGA', capacity: 20, color: '#F0323C', description: 'Mindfulness, Hatha and Vinyasa yoga.' },
  { id: 4, name: 'Personal Training', type: 'PERSONAL_TRAINING', capacity: 10, color: '#F0323C', description: 'One-on-one sessions with trainers.' },
];

const SECTION_TRAINER_MAP: Record<number, { name: string }> = {
  1: { name: 'Ravi Kumar' },
  2: { name: 'Arjun Sharma' },
  3: { name: 'Priya Nair' },
  4: { name: 'Meera Pillai' },
};

export function getStoredRules(): any[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_RULES);
    if (saved) return JSON.parse(saved);
  } catch { }
  const initial = [
    { id: 1, ruleKey: 'MAX_BOOKINGS_PER_DAY', ruleValue: '3', description: 'Maximum slots per day', isActive: true },
    { id: 2, ruleKey: 'MAX_BOOKINGS_PER_WEEK', ruleValue: '10', description: 'Weekly limit for members', isActive: true },
    { id: 3, ruleKey: 'BOOKING_ADVANCE_DAYS', ruleValue: '7', description: 'Days in advance booking allowed', isActive: true },
    { id: 4, ruleKey: 'MAX_OUTSTANDING_DUES', ruleValue: '0', description: 'Max allowed dues to book', isActive: true },
  ];
  try { localStorage.setItem(STORAGE_KEY_RULES, JSON.stringify(initial)); } catch { }
  return initial;
}

export function saveStoredRules(rules: any[]) {
  try { localStorage.setItem(STORAGE_KEY_RULES, JSON.stringify(rules)); } catch { }
}

function getRulesMap(): Record<string, string> {
  const rules = getStoredRules();
  const map: Record<string, string> = {};
  for (const r of rules) {
    if (r.isActive !== false) {
      map[r.ruleKey] = String(r.ruleValue);
    }
  }
  return map;
}

function parseYmdLocal(dateStr?: string): Date {
  if (!dateStr) return startOfDay(new Date());
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr).trim());
  if (m) {
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0);
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? startOfDay(new Date()) : startOfDay(parsed);
}

function hashString(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function getDeterministicBaseBookedCount(
  dateYmd: string,
  tpl: { templateId: number; sectionId: number; startTime: string; capacity: number }
): number {
  const h = hashString(`${dateYmd}:${tpl.sectionId}:${tpl.startTime}`);
  if (tpl.templateId === 105) {
    const min = Math.floor(tpl.capacity * 0.55);
    return min + (h % (tpl.capacity - min + 1));
  }
  const min = Math.max(1, Math.floor(tpl.capacity * 0.15));
  const max = Math.max(min, tpl.capacity - 3);
  return min + (h % (max - min + 1));
}

function countActiveBookingsForSlot(slotId: number, targetDateYmd: string, baseStartTime: string, sectionId: number): number {
  const all = getStoredUserBookings();
  let count = 0;
  for (const list of Object.values(all)) {
    if (!Array.isArray(list)) continue;
    for (const b of list) {
      if (b?.status !== 'CONFIRMED' && b?.status !== 'PENDING') continue;
      if (b?.slot?.id === slotId) {
        count += 1;
        continue;
      }
      if (b?.slot?.date) {
        const bYmd = format(startOfDay(new Date(b.slot.date)), 'yyyy-MM-dd');
        const bSectionId = b.slot.section?.id ?? b.slot.sectionId;
        if (bYmd === targetDateYmd && b.slot.startTime === baseStartTime && bSectionId === sectionId) {
          count += 1;
        }
      }
    }
  }
  return count;
}

export function getMockSlotsForDate(dateStr?: string, sectionId?: number) {
  const today = startOfDay(new Date());
  const targetDate = parseYmdLocal(dateStr);
  const dayOffset = differenceInCalendarDays(targetDate, today);
  if (dayOffset < 0 || dayOffset >= BOOKING_WINDOW_DAYS) return [];

  const targetYmd = format(targetDate, 'yyyy-MM-dd');
  const targetSections = sectionId
    ? DEFAULT_SECTIONS.filter((s) => s.id === Number(sectionId))
    : DEFAULT_SECTIONS;

  const result: any[] = [];
  for (const section of targetSections) {
    const scheduled = getScheduledSlotsForDate(targetYmd, {
      sectionId: section.id,
      sectionType: section.type,
    });
    const trainer = SECTION_TRAINER_MAP[section.id] || { name: 'Coach' };

    for (const tpl of scheduled) {
      const id = dayOffset === 0 ? tpl.templateId : dayOffset * 1000 + tpl.templateId;
      const baseBooked = getDeterministicBaseBookedCount(targetYmd, {
        templateId: tpl.templateId,
        sectionId: section.id,
        startTime: tpl.startTime,
        capacity: section.capacity,
      });
      const extraBooked = countActiveBookingsForSlot(id, targetYmd, tpl.startTime, section.id);
      const bookedCount = Math.min(section.capacity, baseBooked + extraBooked);

      result.push({
        id,
        sectionId: section.id,
        startTime: tpl.startTime,
        endTime: tpl.endTime,
        capacity: section.capacity,
        bookedCount,
        status: bookedCount >= section.capacity ? 'FULL' : 'AVAILABLE',
        date: targetDate.toISOString(),
        section: {
          id: section.id,
          name: section.name,
          type: section.type,
          color: section.color,
        },
        trainer,
      });
    }
  }

  result.sort((a, b) => a.startTime.localeCompare(b.startTime) || a.sectionId - b.sectionId);
  return result;
}

function resolveMockSlotById(slotId: number) {
  const idNum = Number(slotId);
  if (!Number.isFinite(idNum) || idNum <= 0) return null;
  const dayOffset = idNum >= 1000 ? Math.floor(idNum / 1000) : 0;
  const baseId = idNum >= 1000 ? idNum % 1000 : idNum;
  const tpl = resolveScheduledSlotTemplate(baseId);
  if (!tpl) return null;

  const section = DEFAULT_SECTIONS.find((s) => s.id === tpl.sectionId);
  if (!section) return null;
  const trainer = SECTION_TRAINER_MAP[section.id] || { name: 'Coach' };

  const targetDate = addDays(startOfDay(new Date()), dayOffset);
  const targetYmd = format(targetDate, 'yyyy-MM-dd');
  const baseBooked = getDeterministicBaseBookedCount(targetYmd, {
    templateId: tpl.templateId,
    sectionId: section.id,
    startTime: tpl.startTime,
    capacity: section.capacity,
  });
  const extraBooked = countActiveBookingsForSlot(idNum, targetYmd, tpl.startTime, section.id);
  const bookedCount = Math.min(section.capacity, baseBooked + extraBooked);

  return {
    id: idNum,
    sectionId: section.id,
    startTime: tpl.startTime,
    endTime: tpl.endTime,
    capacity: section.capacity,
    bookedCount,
    status: bookedCount >= section.capacity ? 'FULL' : 'AVAILABLE',
    date: targetDate.toISOString(),
    section: {
      id: section.id,
      name: section.name,
      type: section.type,
      color: section.color,
    },
    trainer,
  };
}

function getMockActiveMembershipState(email: string) {
  const mem = getStoredMembership(email);
  if (!mem || mem.status !== 'ACTIVE') {
    return { membership: null, isExpired: false, hasActiveMembership: false };
  }
  const isExpired = mem.endDate ? new Date(mem.endDate) < startOfDay(new Date()) : false;
  return {
    membership: mem,
    isExpired,
    hasActiveMembership: !isExpired,
  };
}

function isCountedBookingStatus(status?: string): boolean {
  return status === 'CONFIRMED' || status === 'PENDING' || status === 'COMPLETED';
}

function getMockWeeklyBookingCount(email: string, referenceDate = new Date()): number {
  const weekStart = startOfWeek(referenceDate, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(referenceDate, { weekStartsOn: 1 });
  const bookings = getStoredBookings(email);

  return bookings.filter((b) => {
    if (!isCountedBookingStatus(b?.status)) return false;
    const d = b?.slot?.date ? new Date(b.slot.date) : new Date(b.bookedAt || Date.now());
    return d >= weekStart && d <= weekEnd;
  }).length;
}

function getMockMonthlyFreeTrainerUsed(email: string, referenceDate = new Date()): number {
  const monthStart = startOfMonth(referenceDate);
  const monthEnd = endOfMonth(referenceDate);
  const bookings = getStoredBookings(email);

  return bookings.filter((b) => {
    if (!isCountedBookingStatus(b?.status)) return false;
    if (!b?.freeTrainerSessionUsed) return false;
    const d = b?.bookedAt ? new Date(b.bookedAt) : new Date();
    return d >= monthStart && d <= monthEnd;
  }).length;
}

export function getMockBenefitsSummary(email: string) {
  const now = new Date();
  const { membership, isExpired, hasActiveMembership } = getMockActiveMembershipState(email);
  const benefits = hasActiveMembership && membership ? getMembershipBenefits(membership.tier) : null;

  const rulesMap = getRulesMap();
  const parsedAdv = parseInt(rulesMap['BOOKING_ADVANCE_DAYS'] ?? String(BOOKING_WINDOW_DAYS), 10);
  const globalAdvanceDays = Math.min(
    BOOKING_WINDOW_DAYS,
    Number.isFinite(parsedAdv) && parsedAdv > 0 ? parsedAdv : BOOKING_WINDOW_DAYS
  );
  const effectiveAdvanceDays = Math.min(
    BOOKING_WINDOW_DAYS,
    benefits ? Math.max(globalAdvanceDays, benefits.advanceBookingDays) : globalAdvanceDays
  );

  const weeklyBookingsUsed = getMockWeeklyBookingCount(email, now);
  const freeTrainerUsedThisMonth = getMockMonthlyFreeTrainerUsed(email, now);
  const guestPassesUsedThisMonth = 0;

  const weeklyLimit = benefits ? benefits.includedBookingsPerWeek : 0;
  const trainerLimit = benefits ? benefits.freeTrainerSessionsPerMonth : 0;
  const guestLimit = benefits ? (benefits.tier === 'VIP' ? 'unlimited' : benefits.tier === 'PREMIUM' ? 2 : 0) : 0;

  return {
    tier: benefits?.tier ?? null,
    hasActiveMembership,
    isExpired,
    benefits,
    effectiveAdvanceDays,
    weeklyBookingsUsed,
    weeklyBookingsLimit: weeklyLimit,
    weeklyBookingsRemaining: benefits ? getRemainingBenefit(weeklyLimit, weeklyBookingsUsed) : 0,
    freeTrainerUsedThisMonth,
    freeTrainerLimitPerMonth: trainerLimit,
    freeTrainerRemainingThisMonth: benefits ? getRemainingBenefit(trainerLimit, freeTrainerUsedThisMonth) : 0,
    guestPassesUsedThisMonth,
    guestPassesLimitPerMonth: guestLimit,
    guestPassesRemainingThisMonth: benefits ? getRemainingBenefit(guestLimit, guestPassesUsedThisMonth) : 0,
  };
}

export function validateMockBooking(
  email: string,
  slotId: number,
  slotDateOverride?: string
): { eligible: boolean; failedRule?: string; reason?: string } {
  const rulesMap = getRulesMap();
  const { membership, isExpired } = getMockActiveMembershipState(email);
  const hasActivePlan = Boolean(membership && !isExpired);
  const benefits = hasActivePlan && membership ? getMembershipBenefits(membership.tier) : null;

  // 1 & 2. Non-members and expired members are treated as pay-as-you-go (ActiveMembership & Expiry rules pass).

  // 3. Outstanding dues
  const maxDues = parseFloat(rulesMap['MAX_OUTSTANDING_DUES'] ?? '0');
  const dues = Number(membership?.outstandingDues ?? 0);
  if (membership && dues > maxDues) {
    return {
      eligible: false,
      failedRule: 'OutstandingDuesRule',
      reason: `You have outstanding dues of ₹${dues.toFixed(2)}. Please clear all dues before booking a slot.`,
    };
  }

  // 4. Slot capacity
  const resolvedSlot = resolveMockSlotById(slotId);
  const slot = resolvedSlot && slotDateOverride
    ? { ...resolvedSlot, date: parseYmdLocal(slotDateOverride).toISOString() }
    : resolvedSlot;
  if (!slot) {
    return { eligible: false, failedRule: 'SlotCapacityRule', reason: 'The selected slot does not exist.' };
  }
  if (slot.status === 'CANCELLED') {
    return { eligible: false, failedRule: 'SlotCapacityRule', reason: 'This slot has been cancelled.' };
  }
  if (slot.bookedCount >= slot.capacity) {
    return {
      eligible: false,
      failedRule: 'SlotCapacityRule',
      reason: `This slot is fully booked (${slot.bookedCount}/${slot.capacity} spots taken). Please choose another slot.`,
    };
  }

  // 5. Conflicting booking
  const bookings = getStoredBookings(email);
  const slotDate = new Date(slot.date);
  const duplicate = bookings.find(
    (b) => b?.slot?.id === slot.id && (b.status === 'CONFIRMED' || b.status === 'PENDING')
  );
  if (duplicate) {
    return { eligible: false, failedRule: 'ConflictingBookingRule', reason: 'You have already booked this slot.' };
  }

  const conflict = bookings.find((b) => {
    if (b.status !== 'CONFIRMED' && b.status !== 'PENDING') return false;
    const bDate = b?.slot?.date ? new Date(b.slot.date) : null;
    return bDate && isSameDay(bDate, slotDate) && b?.slot?.startTime === slot.startTime;
  });
  if (conflict) {
    return {
      eligible: false,
      failedRule: 'ConflictingBookingRule',
      reason: `You already have a booking at ${slot.startTime} on ${slotDate.toLocaleDateString('en-IN')}. Cancel it first to book this slot.`,
    };
  }

  // 6. Zone access (only restricted for active plan tiers; pay-as-you-go allows all zones)
  if (hasActivePlan && membership && !isZoneAllowedForTier(membership.tier, slot.section)) {
    const tier = normalizeTier(membership.tier) || String(membership.tier).toUpperCase();
    return {
      eligible: false,
      failedRule: 'ZoneAccessRule',
      reason:
        tier === 'BASIC'
          ? 'Your BASIC plan includes Cardio Zone only. Upgrade to book this zone.'
          : `Your ${tier} plan does not include ${slot.section.name}. Upgrade to book this zone.`,
    };
  }

  // 7. Advance booking window (applies to everyone, capped at 7 days: today + 6)
  const parsedGlobalAdv = parseInt(rulesMap['BOOKING_ADVANCE_DAYS'] ?? String(BOOKING_WINDOW_DAYS), 10);
  const globalAdvanceDays = Math.min(
    BOOKING_WINDOW_DAYS,
    Number.isFinite(parsedGlobalAdv) && parsedGlobalAdv > 0 ? parsedGlobalAdv : BOOKING_WINDOW_DAYS
  );
  const allowedAdvanceDays = Math.min(
    BOOKING_WINDOW_DAYS,
    benefits ? Math.max(globalAdvanceDays, benefits.advanceBookingDays) : globalAdvanceDays
  );
  const diffDays = differenceInCalendarDays(startOfDay(slotDate), startOfDay(new Date()));

  if (diffDays < 0) {
    return { eligible: false, failedRule: 'AdvanceBookingWindowRule', reason: 'Cannot book a slot in the past.' };
  }
  if (diffDays >= allowedAdvanceDays) {
    if (benefits) {
      return {
        eligible: false,
        failedRule: 'AdvanceBookingWindowRule',
        reason: `Your ${benefits.tier} plan allows booking up to ${allowedAdvanceDays} days in advance.`,
      };
    }
    return {
      eligible: false,
      failedRule: 'AdvanceBookingWindowRule',
      reason: `Slots can only be booked up to ${allowedAdvanceDays} days in advance.`,
    };
  }

  // 8. Global daily limit
  const parsedMaxDay = parseInt(rulesMap['MAX_BOOKINGS_PER_DAY'] ?? '3', 10);
  if (Number.isFinite(parsedMaxDay) && parsedMaxDay > 0) {
    const dailyCount = bookings.filter((b) => {
      if (!isCountedBookingStatus(b?.status)) return false;
      const bDate = b?.slot?.date ? new Date(b.slot.date) : null;
      return bDate && isSameDay(bDate, slotDate);
    }).length;
    if (dailyCount >= parsedMaxDay) {
      return {
        eligible: false,
        failedRule: 'DailyBookingLimitRule',
        reason: `Daily booking limit reached (${parsedMaxDay} bookings per day).`,
      };
    }
  }

  // 9. Plan or global weekly limit (Monday to Sunday)
  const weeklyCount = getMockWeeklyBookingCount(email, slotDate);
  if (benefits) {
    if (benefits.includedBookingsPerWeek !== 'unlimited' && weeklyCount >= benefits.includedBookingsPerWeek) {
      return {
        eligible: false,
        failedRule: 'WeeklyBookingLimitRule',
        reason: `You have used all ${benefits.includedBookingsPerWeek} bookings included in your ${benefits.tier} plan this week. Your allowance resets on Monday, or upgrade your plan.`,
      };
    }
  } else {
    const parsedMaxWeek = parseInt(rulesMap['MAX_BOOKINGS_PER_WEEK'] ?? '10', 10);
    if (Number.isFinite(parsedMaxWeek) && parsedMaxWeek > 0 && weeklyCount >= parsedMaxWeek) {
      return {
        eligible: false,
        failedRule: 'WeeklyBookingLimitRule',
        reason: `Weekly booking limit reached (${parsedMaxWeek} bookings per week).`,
      };
    }
  }

  return { eligible: true };
}



function getMockPaymentSummary() {
  const payments = getStoredPayments();
  const isPaidRevenueRow = (p: any) =>
    p.status === 'PAID' &&
    !(p.method === 'MEMBERSHIP' && Number(p.finalAmount ?? 0) <= 0) &&
    Number(p.finalAmount ?? 0) > 0;
  const isRefundRow = (p: any) =>
    p.status === 'REFUNDED' &&
    !(p.method === 'MEMBERSHIP' && Number(p.finalAmount ?? 0) <= 0) &&
    Number(p.finalAmount ?? 0) > 0;

  const paidList = payments.filter(isPaidRevenueRow);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const totalRevenue = paidList.reduce((acc, p) => acc + (Number(p.finalAmount) || 0), 0);
  const todayRevenue = paidList
    .filter((p) => new Date(p.createdAt) >= today)
    .reduce((acc, p) => acc + (Number(p.finalAmount) || 0), 0);
  const refunds = payments
    .filter(isRefundRow)
    .reduce((acc, p) => acc + (Number(p.finalAmount) || 0), 0);
  const paidMemberships = payments.filter(
    (p) => p.status === 'PAID' && (p.type === 'Membership Plan' || p.membership)
  ).length;

  return {
    totalRevenue,
    todayRevenue,
    refunds,
    paidMemberships,
  };
}

function getMockLiveOccupancy(now: Date = new Date()) {
  if (getActiveUserEmail() === 'demo@gymverse.com') {
    getStoredBookings('demo@gymverse.com');
  }
  const allUserBookings = getStoredUserBookings();
  const allBookings = Object.values(allUserBookings).flatMap((list) =>
    Array.isArray(list) ? list : []
  );

  return computeOccupancySnapshot({
    sections: DEFAULT_SECTIONS,
    bookings: allBookings,
    now,
  });
}

export function getMockResponse(method: string, url: string, data?: any): any {
  // Strip '/api' prefix and query params
  const cleanUrl = url.replace(/^\/api/, '').split('?')[0];

  // Auth: Register (always creates a MEMBER account; ignores any client-supplied role)
  if (cleanUrl === '/auth/register') {
    const regEmail = String(data?.email || '').trim().toLowerCase();
    if (!regEmail || !data?.password) {
      return {
        status: 400,
        data: { success: false, error: 'Email and password are required' },
      };
    }

    const registeredUsers = getStoredRegisteredUsers();
    const isExisting =
      regEmail === 'demo@gymverse.com' ||
      (import.meta.env.DEV && regEmail === 'admin@gymverse.com') ||
      TEAM_ADMINS.some((a) => a.email === regEmail) ||
      registeredUsers.some((u) => u.email.toLowerCase() === regEmail);

    if (isExisting) {
      return {
        status: 409,
        data: { success: false, error: 'Email already registered' },
      };
    }

    const newUser = {
      id: Math.floor(Math.random() * 9000) + 1000,
      email: regEmail,
      role: 'MEMBER',
      firstName: data?.firstName || 'New',
      lastName: data?.lastName || 'Member',
      phone: data?.phone || '+91-9876543210',
      password: String(data.password),
    };
    saveStoredRegisteredUser(newUser);

    // Initialize with completely clean state (no membership, no bookings)
    saveStoredMembership(null, regEmail);
    saveStoredBookings([], regEmail);

    return {
      status: 201,
      data: {
        success: true,
        message: 'Registration successful! (Demo Mode)',
        data: {
          token: `jwt-token-${regEmail}-${Date.now()}`,
          user: { id: newUser.id, email: newUser.email, role: 'MEMBER' },
          member: {
            id: newUser.id,
            firstName: newUser.firstName,
            lastName: newUser.lastName,
            phone: newUser.phone,
          },
        },
      },
    };
  }

  // Auth: Login (role-aware portals)
  if (cleanUrl === '/auth/login' || cleanUrl === '/auth/admin/login') {
    const portal = cleanUrl === '/auth/admin/login' ? 'ADMIN' : 'MEMBER';
    const loginEmail = String(data?.email || '').trim().toLowerCase();
    const password = String(data?.password || '');

    if (!loginEmail || !password) {
      return {
        status: 400,
        data: { success: false, error: 'Email and password are required' },
      };
    }

    let matchedAccount: {
      id: number;
      email: string;
      role: 'MEMBER' | 'ADMIN';
      member?: { id: number; firstName: string; lastName: string; phone: string };
    } | null = null;

    const teamAdmin = TEAM_ADMINS.find((a) => a.email === loginEmail);

    if (loginEmail === 'demo@gymverse.com') {
      if (password === 'member123') {
        matchedAccount = {
          id: 2,
          email: loginEmail,
          role: 'MEMBER',
          member: { id: 2, firstName: 'Demo', lastName: 'Member', phone: '+91-9876543210' },
        };
      }
    } else if (import.meta.env.DEV && loginEmail === 'admin@gymverse.com') {
      if (password === 'admin123') {
        matchedAccount = {
          id: 1,
          email: loginEmail,
          role: 'ADMIN',
        };
      }
    } else if (teamAdmin) {
      if (password === teamAdmin.password) {
        matchedAccount = {
          id: teamAdmin.id,
          email: teamAdmin.email,
          role: 'ADMIN',
        };
      }
    } else {
      const registeredUsers = getStoredRegisteredUsers();
      const foundUser = registeredUsers.find((u) => u.email.toLowerCase() === loginEmail);
      if (foundUser && (foundUser.password === undefined || foundUser.password === password)) {
        const isAdmin = foundUser.role === 'ADMIN';
        matchedAccount = {
          id: foundUser.id,
          email: loginEmail,
          role: isAdmin ? 'ADMIN' : 'MEMBER',
          member: isAdmin
            ? undefined
            : {
                id: foundUser.id,
                firstName: foundUser.firstName || 'Member',
                lastName: foundUser.lastName || '',
                phone: foundUser.phone || '+91-9876543210',
              },
        };
      }
    }

    if (!matchedAccount) {
      return {
        status: 401,
        data: { success: false, error: 'Invalid email or password' },
      };
    }

    if (portal === 'MEMBER' && matchedAccount.role !== 'MEMBER') {
      return {
        status: 403,
        data: { success: false, error: 'Please use the Admin button to sign in.' },
      };
    }

    if (portal === 'ADMIN' && matchedAccount.role !== 'ADMIN') {
      return {
        status: 403,
        data: { success: false, error: 'Access denied. This page is for authorized staff only.' },
      };
    }

    return {
      status: 200,
      data: {
        success: true,
        data: {
          token: `jwt-token-${loginEmail}-${Date.now()}`,
          user: {
            id: matchedAccount.id,
            email: matchedAccount.email,
            role: matchedAccount.role,
          },
          member: matchedAccount.member,
        },
      },
    };
  }

  // Member stats
  if (cleanUrl.includes('/stats')) {
    const activeEmail = getActiveUserEmail();
    const bookings = getStoredBookings(activeEmail);
    const confirmed = bookings.filter((b) => b.status === 'CONFIRMED');
    const completed = bookings.filter((b) => b.status === 'COMPLETED');
    const cancelled = bookings.filter((b) => b.status === 'CANCELLED');
    const userMem = getStoredMembership(activeEmail);
    const benefitsSummary = getMockBenefitsSummary(activeEmail);

    return {
      status: 200,
      data: {
        success: true,
        data: {
          totalBookings: confirmed.length + completed.length,
          upcomingBookings: confirmed.length,
          cancelledBookings: cancelled.length,
          completedWorkouts: completed.length + (activeEmail === 'demo@gymverse.com' ? 5 : 0),
          achievements: activeEmail === 'demo@gymverse.com' ? 3 : 0,
          workoutStreak: activeEmail === 'demo@gymverse.com' ? 4 : 0,
          totalXp: (confirmed.length + completed.length) * 50 + (activeEmail === 'demo@gymverse.com' ? 750 : 0),
          activeMembership: userMem && userMem.status === 'ACTIVE' ? userMem : null,
          benefitsSummary,
        },
      },
    };
  }

  // Memberships
  if (cleanUrl === '/memberships') {
    const activeEmail = getActiveUserEmail();
    if (method.toUpperCase() === 'POST') {
      const tier = data?.tier || 'PREMIUM';
      const durationMonths = Number(data?.durationMonths) || 1;
      const current = getStoredMembership(activeEmail);

      // Prevent paying twice ONLY for the same active plan (same tier AND same duration)
      const currentDuration = current?.durationMonths || (current?.startDate && current?.endDate ? Math.round((new Date(current.endDate).getTime() - new Date(current.startDate).getTime()) / (30 * 24 * 3600 * 1000)) : 12);
      if (current && current.tier === tier && current.status === 'ACTIVE' && currentDuration === durationMonths) {
        return {
          status: 400,
          data: {
            success: false,
            error: `You already have an active ${tier} (${durationMonths} month${durationMonths > 1 ? 's' : ''}) membership!`,
          },
        };
      }

      const tierPrices: Record<string, number> = { BASIC: 999, STANDARD: 1999, PREMIUM: 2999, VIP: 4999 };
      const monthlyFee = tierPrices[tier] || 2999;
      const durationDiscountFactor = durationMonths >= 12 ? 0.8 : durationMonths >= 6 ? 0.85 : durationMonths >= 3 ? 0.9 : 1;
      const subtotal = Math.round(monthlyFee * durationMonths * durationDiscountFactor);

      let discount = 0;
      let couponCode = null;
      if (data?.couponCode) {
        const codeClean = String(data.couponCode).trim().toUpperCase();
        const coupon = MOCK_COUPONS.find((c) => c.code === codeClean);
        if (coupon) {
          couponCode = coupon.code;
          if (coupon.discountType === 'PERCENT') {
            discount = Math.round((subtotal * coupon.value) / 100);
          } else {
            discount = Math.min(subtotal, coupon.value);
          }
        }
      }

      const finalAmount = Math.max(0, subtotal - discount);
      const txId = `TXN-MEM-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
      const qrToken = `GYMVERSE-MEM-${tier}-${txId}`;

      const newMembership = {
        id: Math.floor(Math.random() * 9000) + 1000,
        tier,
        status: 'ACTIVE',
        durationMonths,
        startDate: new Date().toISOString(),
        endDate: new Date(Date.now() + durationMonths * 30 * 24 * 60 * 60 * 1000).toISOString(),
        monthlyFee,
        outstandingDues: 0,
        payment: {
          transactionId: txId,
          amount: subtotal,
          discount,
          couponCode,
          finalAmount,
          method: data?.paymentMethod || 'UPI',
          status: 'PAID',
          createdAt: new Date().toISOString(),
        },
        qrToken,
      };

      saveStoredMembership(newMembership, activeEmail);

      // Save into payments list with user's email
      const registeredUsers = getStoredRegisteredUsers();
      const matchedUser = registeredUsers.find((u) => u.email.toLowerCase() === activeEmail);
      const newPayment = {
        id: Math.floor(Math.random() * 90000) + 10000,
        transactionId: txId,
        type: 'Membership Plan',
        member: {
          firstName: matchedUser?.firstName || (activeEmail === 'demo@gymverse.com' ? 'Demo' : 'Member'),
          lastName: matchedUser?.lastName || (activeEmail === 'demo@gymverse.com' ? 'Member' : ''),
          user: { email: activeEmail },
        },
        membership: { tier },
        amount: subtotal,
        discount,
        couponCode,
        finalAmount,
        method: data?.paymentMethod || 'UPI',
        status: 'PAID',
        createdAt: new Date().toISOString(),
      };
      const paymentList = getStoredPayments();
      paymentList.unshift(newPayment);
      saveStoredPayments(paymentList);

      return {
        status: 201,
        data: {
          success: true,
          message: `${tier} membership activated!`,
          data: {
            membership: newMembership,
            payment: newMembership.payment,
            qrToken,
          },
        },
      };
    }

    const userMem = getStoredMembership(activeEmail);
    return {
      status: 200,
      data: {
        success: true,
        data: userMem && userMem.status === 'ACTIVE' ? [userMem] : [],
      },
    };
  }

  // Gym sections
  if (cleanUrl === '/gym/sections') {
    const occupancy = getMockLiveOccupancy();
    const byId = new Map(occupancy.sections.map((s) => [s.id, s]));
    return {
      status: 200,
      data: {
        success: true,
        data: DEFAULT_SECTIONS.map((s) => {
          const live = byId.get(s.id);
          return {
            ...s,
            currentOccupancy: live?.currentOccupancy ?? 0,
            upcomingBooked: live?.upcomingBooked ?? 0,
          };
        }),
      },
    };
  }

  // Gym occupancy
  if (cleanUrl === '/gym/occupancy') {
    return {
      status: 200,
      data: {
        success: true,
        data: getMockLiveOccupancy(),
      },
    };
  }

  // Slots by date
  if (cleanUrl.includes('/slots')) {
    return {
      status: 200,
      data: {
        success: true,
        data: getMockSlotsForDate(data?.date, data?.sectionId),
      },
    };
  }

  // Benefits status (GET /bookings/benefits-status)
  if (cleanUrl === '/bookings/benefits-status' && method.toUpperCase() === 'GET') {
    const activeEmail = getActiveUserEmail();
    return {
      status: 200,
      data: {
        success: true,
        data: getMockBenefitsSummary(activeEmail),
      },
    };
  }

  // Booking eligibility check
  if (cleanUrl.includes('/check-eligibility')) {
    const activeEmail = getActiveUserEmail();
    const slotId = Number(data?.slotId);
    const validation = validateMockBooking(activeEmail, slotId, data?.slotDate);
    return {
      status: 200,
      data: {
        success: true,
        data: validation,
      },
    };
  }

  // GET COUPONS (GET /bookings/coupons)
  if (cleanUrl === '/bookings/coupons' && method.toUpperCase() === 'GET') {
    return {
      status: 200,
      data: {
        success: true,
        data: MOCK_COUPONS,
      },
    };
  }

  // GET TRAINERS (GET /bookings/trainers)
  if (cleanUrl === '/bookings/trainers' && method.toUpperCase() === 'GET') {
    return {
      status: 200,
      data: {
        success: true,
        data: MOCK_TRAINERS,
      },
    };
  }

  // VALIDATE COUPON (POST /bookings/validate-coupon)
  if (cleanUrl === '/bookings/validate-coupon' && method.toUpperCase() === 'POST') {
    const codeClean = String(data?.code || '').trim().toUpperCase();
    const couponsList = getStoredCoupons();
    const coupon = couponsList.find((c) => c.code === codeClean && c.active !== false);
    if (!coupon) {
      return {
        status: 400,
        data: { success: false, error: 'Invalid coupon code. Try FIT10, WELCOME100, or GYM20.' },
      };
    }

    const activeEmail = getActiveUserEmail();
    const memState = getMockActiveMembershipState(activeEmail);
    const slotPrice = 200;
    let trainerFee = 0;
    let hasTrainer = false;
    if (data?.trainerId) {
      const tr = getStoredTrainers().find((t) => t.id === Number(data.trainerId));
      if (tr) {
        trainerFee = Number(tr.pricePerSlot);
        hasTrainer = true;
      }
    }

    const usedFreeTrainerSessionsThisMonth =
      memState.hasActiveMembership && hasTrainer ? getMockMonthlyFreeTrainerUsed(activeEmail) : 0;

    const pricing = calculateSlotPricing({
      baseSlotPrice: slotPrice,
      trainerFee,
      hasActiveMembership: memState.hasActiveMembership,
      isExpired: memState.isExpired,
      tier: memState.membership?.tier ?? null,
      usedFreeTrainerSessionsThisMonth,
      hasTrainerSelected: hasTrainer,
      coupon: { discountType: coupon.discountType, value: Number(coupon.value) },
    });

    return {
      status: 200,
      data: {
        success: true,
        data: {
          code: coupon.code,
          discountType: coupon.discountType,
          value: coupon.value,
          subtotal: pricing.amountBeforeCoupon,
          discount: pricing.couponDiscount,
          slotIncludedInMembership: pricing.slotIncludedInMembership,
          slotPricePayable: pricing.slotPricePayable,
          membershipTier: pricing.membershipTier,
          freeTrainerSessionUsed: pricing.freeTrainerSessionUsed,
          finalAmount: pricing.finalAmount,
        },
      },
    };
  }

  // CHECKOUT (POST /bookings/checkout)
  if (cleanUrl === '/bookings/checkout' && method.toUpperCase() === 'POST') {
    const activeEmail = getActiveUserEmail();
    const registeredUsers = getStoredRegisteredUsers();
    const matchedUser = registeredUsers.find((u) => u.email.toLowerCase() === activeEmail);
    const slotId = Number(data?.slotId) || 101;

    const validation = validateMockBooking(activeEmail, slotId, data?.slotDate);
    if (!validation.eligible) {
      return {
        status: 422,
        data: {
          success: false,
          error: validation.reason || 'Booking not allowed',
          failedRule: validation.failedRule,
          reason: validation.reason,
        },
      };
    }

    const baseResolvedSlot = resolveMockSlotById(slotId) || resolveMockSlotById(101)!;
    const matchedSlot = data?.slotDate
      ? { ...baseResolvedSlot, date: parseYmdLocal(data.slotDate).toISOString() }
      : baseResolvedSlot;
    const memState = getMockActiveMembershipState(activeEmail);

    const slotPrice = 200;
    let trainerFee = 0;
    let selectedTrainer: any = matchedSlot.trainer;
    let hasTrainerSelected = false;

    if (data?.trainerId) {
      const tr = getStoredTrainers().find((t) => t.id === Number(data.trainerId));
      if (tr) {
        trainerFee = Number(tr.pricePerSlot);
        selectedTrainer = { id: tr.id, name: tr.name, specialty: tr.specialty };
        hasTrainerSelected = true;
      }
    }

    let couponObj: any = null;
    if (data?.couponCode) {
      const codeClean = String(data.couponCode).trim().toUpperCase();
      const foundCoupon = getStoredCoupons().find((c) => c.code === codeClean && c.active !== false);
      if (!foundCoupon) {
        return {
          status: 400,
          data: { success: false, error: 'Invalid, expired, or exhausted coupon code' },
        };
      }
      couponObj = foundCoupon;
    }

    const usedFreeTrainerSessionsThisMonth =
      memState.hasActiveMembership && hasTrainerSelected ? getMockMonthlyFreeTrainerUsed(activeEmail) : 0;

    const pricing = calculateSlotPricing({
      baseSlotPrice: slotPrice,
      trainerFee,
      hasActiveMembership: memState.hasActiveMembership,
      isExpired: memState.isExpired,
      tier: memState.membership?.tier ?? null,
      usedFreeTrainerSessionsThisMonth,
      hasTrainerSelected,
      coupon: couponObj ? { discountType: couponObj.discountType, value: Number(couponObj.value) } : null,
    });

    const finalAmount = pricing.finalAmount;
    const isFreeMembershipBooking =
      pricing.slotIncludedInMembership && pricing.effectiveTrainerFee === 0 && finalAmount === 0;
    const methodUsed = isFreeMembershipBooking ? 'MEMBERSHIP' : data?.paymentMethod || 'UPI';

    const noteParts: string[] = [];
    if (pricing.slotIncludedInMembership && pricing.membershipTier) {
      noteParts.push(`Included in ${pricing.membershipTier} membership`);
    } else {
      noteParts.push('Pay-as-you-go (No membership)');
    }
    noteParts.push(`Section: ${matchedSlot.section.name}`);
    if (pricing.freeTrainerSessionUsed) {
      noteParts.push('Free trainer session used');
    } else if (pricing.effectiveTrainerFee > 0 && selectedTrainer) {
      noteParts.push(`Trainer fee: ${selectedTrainer.name}`);
    }
    const paymentNotes = noteParts.join(' | ');

    const txId = `TXN-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const qrToken = `GYMVERSE-BK-${slotId}-${txId}`;
    const bookingId = Math.floor(Math.random() * 90000) + 10000;

    const newBooking = {
      id: bookingId,
      memberId: matchedUser?.id || (activeEmail === 'demo@gymverse.com' ? 1 : 99),
      userEmail: activeEmail,
      trainerId: hasTrainerSelected ? Number(data.trainerId) : null,
      freeTrainerSessionUsed: pricing.freeTrainerSessionUsed,
      bookingType: pricing.slotIncludedInMembership ? 'MEMBERSHIP' : 'PAY_AS_YOU_GO',
      notes: pricing.slotIncludedInMembership ? undefined : 'Pay-as-you-go (No membership)',
      status: 'CONFIRMED',
      bookedAt: new Date().toISOString(),
      qrToken,
      payment: {
        transactionId: txId,
        bookingId,
        amount: pricing.grossAmount,
        membershipDiscount: 0,
        membershipTier: pricing.membershipTier,
        freeTrainerSessionUsed: pricing.freeTrainerSessionUsed,
        discount: pricing.couponDiscount,
        couponCode: couponObj ? couponObj.code : null,
        finalAmount,
        method: methodUsed,
        status: 'PAID',
        notes: paymentNotes,
        createdAt: new Date().toISOString(),
      },
      slot: {
        id: matchedSlot.id,
        date: matchedSlot.date,
        startTime: matchedSlot.startTime,
        endTime: matchedSlot.endTime,
        section: matchedSlot.section,
        trainer: selectedTrainer,
      },
    };

    // Save into per-user localStorage
    const currentList = getStoredBookings(activeEmail);
    currentList.unshift(newBooking);
    saveStoredBookings(currentList, activeEmail);

    // Save into payments list
    const newPayment = {
      id: Math.floor(Math.random() * 90000) + 10000,
      bookingId,
      transactionId: txId,
      type: 'Slot Booking',
      member: {
        firstName: matchedUser?.firstName || (activeEmail === 'demo@gymverse.com' ? 'Demo' : 'Member'),
        lastName: matchedUser?.lastName || (activeEmail === 'demo@gymverse.com' ? 'Member' : ''),
        user: { email: activeEmail },
      },
      booking: { slot: { section: matchedSlot.section } },
      amount: pricing.grossAmount,
      membershipDiscount: 0,
      membershipTier: pricing.membershipTier,
      freeTrainerSessionUsed: pricing.freeTrainerSessionUsed,
      discount: pricing.couponDiscount,
      couponCode: couponObj ? couponObj.code : null,
      finalAmount,
      method: methodUsed,
      status: 'PAID',
      notes: paymentNotes,
      createdAt: new Date().toISOString(),
    };
    const paymentList = getStoredPayments();
    paymentList.unshift(newPayment);
    saveStoredPayments(paymentList);

    return {
      status: 201,
      data: {
        success: true,
        message: finalAmount === 0 ? 'Booking confirmed!' : 'Payment successful and slot booked!',
        data: {
          booking: newBooking,
          payment: newBooking.payment,
          pricing,
          qrToken,
        },
      },
    };
  }

  // CREATE BOOKING (POST /bookings)
  if (cleanUrl === '/bookings' && method.toUpperCase() === 'POST') {
    const activeEmail = getActiveUserEmail();
    const registeredUsers = getStoredRegisteredUsers();
    const matchedUser = registeredUsers.find((u) => u.email.toLowerCase() === activeEmail);
    const slotId = Number(data?.slotId) || 101;

    const validation = validateMockBooking(activeEmail, slotId, data?.slotDate);
    if (!validation.eligible) {
      return {
        status: 422,
        data: {
          success: false,
          error: validation.reason || 'Booking not allowed',
          failedRule: validation.failedRule,
          reason: validation.reason,
        },
      };
    }

    const baseResolvedSlot = resolveMockSlotById(slotId) || resolveMockSlotById(101)!;
    const matchedSlot = data?.slotDate
      ? { ...baseResolvedSlot, date: parseYmdLocal(data.slotDate).toISOString() }
      : baseResolvedSlot;
    const memState = getMockActiveMembershipState(activeEmail);
    const pricing = calculateSlotPricing({
      baseSlotPrice: 200,
      trainerFee: 0,
      hasActiveMembership: memState.hasActiveMembership,
      isExpired: memState.isExpired,
      tier: memState.membership?.tier ?? null,
      hasTrainerSelected: false,
    });

    const txId = 'TXN-SLOT-' + Math.random().toString(36).substring(2, 9).toUpperCase();
    const bookingId = Math.floor(Math.random() * 90000) + 10000;

    const methodUsed = pricing.slotIncludedInMembership && pricing.finalAmount === 0
      ? 'MEMBERSHIP'
      : data?.paymentMethod || 'UPI';
    const paymentNotes = pricing.membershipTier
      ? `Included in ${pricing.membershipTier} membership | Section: ${matchedSlot.section.name}`
      : `Pay-as-you-go (No membership) | Section: ${matchedSlot.section.name}`;

    const newBooking = {
      id: bookingId,
      memberId: matchedUser?.id || (activeEmail === 'demo@gymverse.com' ? 1 : 99),
      userEmail: activeEmail,
      freeTrainerSessionUsed: false,
      status: 'CONFIRMED',
      bookedAt: new Date().toISOString(),
      qrToken: 'GYMVERSE-' + Math.random().toString(36).substring(2, 10).toUpperCase(),
      payment: {
        transactionId: txId,
        bookingId,
        amount: pricing.grossAmount,
        membershipDiscount: 0,
        membershipTier: pricing.membershipTier,
        discount: 0,
        couponCode: null,
        finalAmount: pricing.finalAmount,
        method: methodUsed,
        status: 'PAID',
        notes: paymentNotes,
        createdAt: new Date().toISOString(),
      },
      slot: {
        id: matchedSlot.id,
        date: matchedSlot.date,
        startTime: matchedSlot.startTime,
        endTime: matchedSlot.endTime,
        section: matchedSlot.section,
        trainer: matchedSlot.trainer,
      },
    };

    // Save into per-user localStorage
    const currentList = getStoredBookings(activeEmail);
    currentList.unshift(newBooking);
    saveStoredBookings(currentList, activeEmail);

    // Save into payments list
    const newPayment = {
      id: Math.floor(Math.random() * 90000) + 10000,
      bookingId,
      transactionId: txId,
      type: 'Slot Booking',
      member: {
        firstName: matchedUser?.firstName || (activeEmail === 'demo@gymverse.com' ? 'Demo' : 'Member'),
        lastName: matchedUser?.lastName || (activeEmail === 'demo@gymverse.com' ? 'Member' : ''),
        user: { email: activeEmail },
      },
      booking: { slot: { section: matchedSlot.section } },
      amount: pricing.grossAmount,
      membershipDiscount: 0,
      membershipTier: pricing.membershipTier,
      freeTrainerSessionUsed: false,
      discount: 0,
      couponCode: null,
      finalAmount: pricing.finalAmount,
      method: methodUsed,
      status: 'PAID',
      notes: paymentNotes,
      createdAt: new Date().toISOString(),
    };
    const paymentList = getStoredPayments();
    paymentList.unshift(newPayment);
    saveStoredPayments(paymentList);

    return {
      status: 201,
      data: {
        success: true,
        message: 'Slot booked successfully! Check your QR code in Booking History.',
        data: newBooking,
      },
    };
  }

  // CANCEL BOOKING (PUT /bookings/:id/cancel)
  if (cleanUrl.includes('/cancel') && method.toUpperCase() === 'PUT') {
    const activeEmail = getActiveUserEmail();
    const registeredUsers = getStoredRegisteredUsers();
    const matchedUser = registeredUsers.find((u) => u.email.toLowerCase() === activeEmail);
    const parts = cleanUrl.split('/');
    const cancelId = parseInt(parts[2] || '0');
    const currentList = getStoredBookings(activeEmail);
    const targetBooking = currentList.find((b) => b.id === cancelId);

    if (!targetBooking) {
      return { status: 404, data: { success: false, error: 'Booking not found' } };
    }
    if (targetBooking.status === 'CANCELLED') {
      return { status: 400, data: { success: false, error: 'Booking already cancelled' } };
    }

    // Only allow cancelling future bookings
    if (targetBooking.slot?.date) {
      const slotDate = new Date(targetBooking.slot.date);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (slotDate < today) {
        return {
          status: 400,
          data: { success: false, error: 'Cannot cancel past bookings. Only future bookings can be cancelled.' },
        };
      }
    }

    const cancelReason = data?.reason || 'Change of plans';
    const cancelNotes = data?.notes ? `${cancelReason} - ${data.notes}` : cancelReason;
    const refundedAmount = Number(targetBooking.payment?.finalAmount ?? 0);

    const updated = currentList.map((b) =>
      b.id === cancelId
        ? {
          ...b,
          status: 'CANCELLED',
          cancelReason,
          notes: cancelNotes,
          payment: b.payment
            ? {
              ...b.payment,
              status: refundedAmount > 0 ? 'REFUNDED' : b.payment.status,
            }
            : undefined,
        }
        : b
    );
    saveStoredBookings(updated, activeEmail);

    // Update or insert refund in payments ONLY if money was actually paid (no refund for free membership bookings)
    if (refundedAmount > 0) {
      const payments = getStoredPayments();
      let matched = false;
      const targetTxnId = targetBooking.payment?.transactionId;
      const updatedPayments = payments.map((p) => {
        const isTarget =
          p.bookingId === cancelId ||
          (targetTxnId && p.transactionId === targetTxnId);
        if (isTarget && !matched) {
          matched = true;
          return {
            ...p,
            status: 'REFUNDED',
            notes: `${p.notes || ''} [REFUNDED: ${cancelReason}]`,
          };
        }
        return p;
      });

      if (!matched) {
        updatedPayments.unshift({
          id: Math.floor(Math.random() * 90000) + 10000,
          transactionId: `TXN-REF-${cancelId}`,
          type: 'Slot Booking',
          member: {
            firstName: matchedUser?.firstName || (activeEmail === 'demo@gymverse.com' ? 'Demo' : 'Member'),
            lastName: matchedUser?.lastName || (activeEmail === 'demo@gymverse.com' ? 'Member' : ''),
            user: { email: activeEmail },
          },
          amount: refundedAmount,
          discount: 0,
          couponCode: null,
          finalAmount: refundedAmount,
          method: targetBooking.payment?.method || 'UPI',
          status: 'REFUNDED',
          createdAt: new Date().toISOString(),
          notes: `Refunded: ${cancelReason}`,
        });
      }
      saveStoredPayments(updatedPayments);
    }

    return {
      status: 200,
      data: {
        success: true,
        message: 'Booking cancelled successfully',
        refundedAmount,
        cancelReason,
      },
    };
  }

  // GET ALL BOOKINGS (GET /bookings)
  if (cleanUrl === '/bookings' && method.toUpperCase() === 'GET') {
    const activeEmail = getActiveUserEmail();
    const matchedRegUser = getStoredRegisteredUsers().find((u) => u.email.toLowerCase() === activeEmail);
    const isAdmin =
      TEAM_ADMINS.some((a) => a.email === activeEmail) ||
      (matchedRegUser ? matchedRegUser.role === 'ADMIN' : activeEmail.includes('admin'));
    if (isAdmin) {
      // Admin sees bookings across all users
      const allUserBookings = getStoredUserBookings();
      const combined: any[] = [];
      Object.values(allUserBookings).forEach((list) => {
        if (Array.isArray(list)) combined.push(...list);
      });
      return {
        status: 200,
        data: {
          success: true,
          data: combined,
        },
      };
    }

    return {
      status: 200,
      data: {
        success: true,
        data: getStoredBookings(activeEmail),
      },
    };
  }

  // Admin Payments Summary
  if (cleanUrl === '/admin/payments/summary' && method.toUpperCase() === 'GET') {
    return {
      status: 200,
      data: {
        success: true,
        data: getMockPaymentSummary(),
      },
    };
  }

  // Admin Payments List
  if (cleanUrl === '/admin/payments' && method.toUpperCase() === 'GET') {
    return {
      status: 200,
      data: {
        success: true,
        data: getStoredPayments(),
      },
    };
  }

  // Admin Coupons
  if (cleanUrl === '/admin/coupons') {
    if (method.toUpperCase() === 'POST') {
      const current = getStoredCoupons();
      const newCoupon = {
        id: Math.floor(Math.random() * 9000) + 1000,
        code: String(data?.code || '').trim().toUpperCase(),
        discountType: data?.discountType || 'PERCENT',
        value: Number(data?.value) || 10,
        usageLimit: Number(data?.usageLimit) || 100,
        usedCount: 0,
        description: data?.description || `${data?.value || 10}${data?.discountType === 'FLAT' ? ' Rs' : '%'} OFF`,
        active: data?.active !== undefined ? Boolean(data.active) : true,
      };
      current.unshift(newCoupon);
      saveStoredCoupons(current);
      return { status: 201, data: { success: true, data: newCoupon, message: 'Coupon created successfully' } };
    }
    return {
      status: 200,
      data: {
        success: true,
        data: getStoredCoupons(),
      },
    };
  }

  if (cleanUrl.startsWith('/admin/coupons/') && method.toUpperCase() === 'PUT') {
    const id = parseInt(cleanUrl.split('/')[3] || '0');
    const current = getStoredCoupons();
    const updated = current.map((c) =>
      c.id === id
        ? {
          ...c,
          ...(data?.value !== undefined ? { value: Number(data.value) } : {}),
          ...(data?.usageLimit !== undefined ? { usageLimit: Number(data.usageLimit) } : {}),
          ...(data?.active !== undefined ? { active: Boolean(data.active) } : {}),
        }
        : c
    );
    saveStoredCoupons(updated);
    return { status: 200, data: { success: true, message: 'Coupon updated' } };
  }

  // Admin Trainers
  if (cleanUrl === '/admin/trainers') {
    if (method.toUpperCase() === 'POST') {
      const current = getStoredTrainers();
      const newTrainer = {
        id: Math.floor(Math.random() * 9000) + 1000,
        name: data?.name || 'New Coach',
        specialty: data?.specialty || 'General Fitness',
        pricePerSlot: Number(data?.pricePerSlot) || 299,
        rating: Number(data?.rating) || 5.0,
        experience: Number(data?.experience) || 2,
        bio: data?.bio || 'Certified fitness coach.',
        isActive: true,
      };
      current.unshift(newTrainer);
      saveStoredTrainers(current);
      return { status: 201, data: { success: true, data: newTrainer, message: 'Trainer added successfully' } };
    }
    return {
      status: 200,
      data: {
        success: true,
        data: getStoredTrainers(),
      },
    };
  }

  if (cleanUrl.startsWith('/admin/trainers/') && method.toUpperCase() === 'PUT') {
    const id = parseInt(cleanUrl.split('/')[3] || '0');
    const current = getStoredTrainers();
    const updated = current.map((t) =>
      t.id === id
        ? {
          ...t,
          ...(data?.name !== undefined ? { name: data.name } : {}),
          ...(data?.specialty !== undefined ? { specialty: data.specialty } : {}),
          ...(data?.pricePerSlot !== undefined ? { pricePerSlot: Number(data.pricePerSlot) } : {}),
          ...(data?.isActive !== undefined ? { isActive: Boolean(data.isActive) } : {}),
        }
        : t
    );
    saveStoredTrainers(updated);
    return { status: 200, data: { success: true, message: 'Trainer updated' } };
  }

  // Admin Dashboard
  if (cleanUrl === '/admin/dashboard') {
    const bookings = getStoredBookings();
    const confirmedCount = bookings.filter((b) => b.status === 'CONFIRMED').length;
    const cancelledCount = bookings.filter((b) => b.status === 'CANCELLED').length;
    const paymentSummary = getMockPaymentSummary();
    const occupancy = getMockLiveOccupancy();

    return {
      status: 200,
      data: {
        success: true,
        data: {
          totalMembers: 42,
          activeMembers: 38,
          todayBookings: confirmedCount + 5,
          totalBookings: 240 + bookings.length,
          cancelledBookings: cancelledCount,
          totalRevenue: paymentSummary.totalRevenue,
          todayRevenue: paymentSummary.todayRevenue,
          refunds: paymentSummary.refunds,
          sections: occupancy.sections,
        },
      },
    };
  }

  if (cleanUrl.startsWith('/admin/rules/') && method.toUpperCase() === 'PUT') {
    const id = parseInt(cleanUrl.split('/')[3] || '0');
    const current = getStoredRules();
    const updated = current.map((r) =>
      r.id === id
        ? {
          ...r,
          ...(data?.ruleValue !== undefined ? { ruleValue: String(data.ruleValue) } : {}),
          ...(data?.isActive !== undefined ? { isActive: Boolean(data.isActive) } : {}),
        }
        : r
    );
    saveStoredRules(updated);
    return { status: 200, data: { success: true, message: 'Rule updated successfully' } };
  }

  if (cleanUrl.includes('/admin/rules')) {
    return {
      status: 200,
      data: {
        success: true,
        data: getStoredRules(),
      },
    };
  }

  if (cleanUrl.includes('/members')) {
    const demoMem = getStoredMembership('demo@gymverse.com');
    const userMembershipsMap = getStoredUserMemberships();
    const registeredUsers = getStoredRegisteredUsers();

    const membersList: any[] = [
      {
        id: 1,
        firstName: 'Demo',
        lastName: 'Member',
        user: { email: 'demo@gymverse.com' },
        memberships: demoMem ? [demoMem] : [],
        lastPayment: demoMem?.payment
          ? {
            amount: demoMem.payment.finalAmount,
            method: demoMem.payment.method,
            status: demoMem.payment.status,
            date: demoMem.payment.createdAt,
            transactionId: demoMem.payment.transactionId,
          }
          : {
            amount: 2999,
            method: 'UPI',
            status: 'PAID',
            date: demoMem?.startDate || new Date().toISOString(),
            transactionId: 'TXN-MEM-INIT-101',
          },
      },
      {
        id: 2,
        firstName: 'Pooja',
        lastName: 'Patel',
        user: { email: 'pooja@example.com' },
        memberships: [{ tier: 'STANDARD', endDate: new Date(Date.now() + 45 * 86400000).toISOString(), payment: { status: 'PAID', finalAmount: 1999, method: 'UPI' } }],
        lastPayment: {
          amount: 1999,
          method: 'UPI',
          status: 'PAID',
          date: new Date(Date.now() - 15 * 86400000).toISOString(),
          transactionId: 'TXN-MEM-4091',
        },
      },
      {
        id: 3,
        firstName: 'Rahul',
        lastName: 'Verma',
        user: { email: 'rahul@example.com' },
        memberships: [{ tier: 'VIP', endDate: new Date(Date.now() + 180 * 86400000).toISOString(), payment: { status: 'PAID', finalAmount: 4999, method: 'CARD' } }],
        lastPayment: {
          amount: 4999,
          method: 'CARD',
          status: 'PAID',
          date: new Date(Date.now() - 30 * 86400000).toISOString(),
          transactionId: 'TXN-MEM-7411-DEMO',
        },
      },
    ];

    // Append any newly registered users with their actual per-user membership
    registeredUsers.forEach((ru) => {
      if (ru.email.toLowerCase() !== 'demo@gymverse.com') {
        const uMem = userMembershipsMap[ru.email.toLowerCase()] || null;
        membersList.push({
          id: ru.id,
          firstName: ru.firstName,
          lastName: ru.lastName,
          user: { email: ru.email },
          memberships: uMem && uMem.status === 'ACTIVE' ? [uMem] : [],
          lastPayment: uMem?.payment
            ? {
              amount: uMem.payment.finalAmount,
              method: uMem.payment.method,
              status: uMem.payment.status,
              date: uMem.payment.createdAt,
              transactionId: uMem.payment.transactionId,
            }
            : null,
        });
      }
    });

    return {
      status: 200,
      data: {
        success: true,
        data: membersList,
      },
    };
  }

  // Achievements
  if (cleanUrl.includes('/achievements')) {
    return {
      status: 200,
      data: {
        success: true,
        data: [
          { id: 1, achievement: { name: 'First Step', icon: '🥾', description: 'Complete your first gym booking', xpReward: 50 } },
          { id: 2, achievement: { name: 'Iron Will', icon: '🏋️', description: 'Complete 10 strength sessions', xpReward: 200 } },
          { id: 3, achievement: { name: 'Week Warrior', icon: '⚔️', description: 'Book slots 7 consecutive days', xpReward: 500 } },
        ],
      },
    };
  }

  // Default fallback
  return {
    status: 200,
    data: { success: true, message: 'OK (Demo Mode)' },
  };
}
