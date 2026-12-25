import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { addUtcDaysFromYmd, getLocalCalendarYmd, getUtcCalendarYmd, parseToUtcMidnight } from '../src/utils/slotDate';
import { DEFAULT_SLOT_HORIZON_DAYS } from '../src/utils/slotGenerator.service';
import { getScheduledSlotsForDate } from '../../shared/dist/slotSchedule';
import { getSeedAdminAccounts, loadAdminAccountsFromDotenv } from '../src/utils/adminAccounts';

loadAdminAccountsFromDotenv();

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding GYMVERSE 3D database...');

  // ── Gym Rules ──────────────────────────────────────────────
  console.log('📋 Seeding gym rules...');
  const rules = [
    { ruleKey: 'MAX_BOOKINGS_PER_DAY', ruleValue: '3', description: 'Maximum number of slots a member can book per day' },
    { ruleKey: 'MAX_BOOKINGS_PER_WEEK', ruleValue: '10', description: 'Maximum number of slots a member can book per week' },
    { ruleKey: 'BOOKING_ADVANCE_DAYS', ruleValue: '7', description: 'How many days in advance a member can book a slot' },
    { ruleKey: 'CANCELLATION_WINDOW_HOURS', ruleValue: '2', description: 'Minimum hours before slot start to allow cancellation' },
    { ruleKey: 'BASIC_MAX_BOOKINGS_PER_WEEK', ruleValue: '5', description: 'Weekly booking limit for BASIC tier members' },
    { ruleKey: 'STANDARD_MAX_BOOKINGS_PER_WEEK', ruleValue: '10', description: 'Weekly booking limit for STANDARD tier members' },
    { ruleKey: 'PREMIUM_MAX_BOOKINGS_PER_WEEK', ruleValue: '20', description: 'Weekly booking limit for PREMIUM tier members' },
    { ruleKey: 'VIP_MAX_BOOKINGS_PER_WEEK', ruleValue: '999', description: 'Weekly booking limit for VIP tier members (unlimited)' },
    { ruleKey: 'GYM_OPEN_TIME', ruleValue: '05:00', description: 'Gym opening time (24h format)' },
    { ruleKey: 'GYM_CLOSE_TIME', ruleValue: '23:00', description: 'Gym closing time (24h format)' },
    { ruleKey: 'MAX_OUTSTANDING_DUES', ruleValue: '0', description: 'Maximum outstanding dues allowed to make a booking (0 = no dues allowed)' },
  ];
  for (const rule of rules) {
    await prisma.gymRule.upsert({
      where: { ruleKey: rule.ruleKey },
      update: rule.ruleKey === 'BOOKING_ADVANCE_DAYS' ? { ruleValue: rule.ruleValue } : {},
      create: rule,
    });
  }

  // ── Admin Users ────────────────────────────────────────────
  console.log('👤 Seeding admin user(s)...');
  const seedAdmins = getSeedAdminAccounts();
  for (const admin of seedAdmins) {
    const adminHash = await bcrypt.hash(admin.password, 12);
    await prisma.user.upsert({
      where: { email: admin.email },
      update: { passwordHash: adminHash, role: 'ADMIN', isActive: true },
      create: { email: admin.email, passwordHash: adminHash, role: 'ADMIN', isActive: true },
    });
    console.log(`  ↳ Seeded admin account: ${admin.email}`);
  }

  // ── Trainer Users ──────────────────────────────────────────
  console.log('🏋️ Seeding trainers...');
  const trainerHash = await bcrypt.hash('trainer123', 10);
  const trainerData = [
    { email: 'arjun@gymverse.com', name: 'Arjun Sharma', specialty: 'Strength & Conditioning', bio: '8 years of experience in powerlifting and functional fitness.', rating: 4.9, experience: 8, pricePerSlot: 299.00 },
    { email: 'priya@gymverse.com', name: 'Priya Nair', specialty: 'Yoga & Mindfulness', bio: 'Certified yoga instructor with expertise in Hatha and Vinyasa.', rating: 4.8, experience: 6, pricePerSlot: 249.00 },
    { email: 'ravi@gymverse.com', name: 'Ravi Kumar', specialty: 'Cardio & HIIT', bio: 'Marathon runner and HIIT specialist. Former national-level athlete.', rating: 4.7, experience: 5, pricePerSlot: 199.00 },
    { email: 'meera@gymverse.com', name: 'Meera Pillai', specialty: 'Personal Training & Nutrition', bio: 'Certified personal trainer and nutritionist.', rating: 4.9, experience: 7, pricePerSlot: 349.00 },
  ];

  const trainers = [];
  for (const t of trainerData) {
    const user = await prisma.user.upsert({
      where: { email: t.email }, update: {},
      create: { email: t.email, passwordHash: trainerHash, role: 'TRAINER' },
    });
    const trainer = await prisma.trainer.upsert({
      where: { userId: user.id }, update: { pricePerSlot: t.pricePerSlot },
      create: { userId: user.id, name: t.name, specialty: t.specialty, bio: t.bio, rating: t.rating, experience: t.experience, pricePerSlot: t.pricePerSlot },
    });
    trainers.push(trainer);
  }

  // ── Coupons ────────────────────────────────────────────────
  console.log('🎟️ Seeding coupons...');
  const validTo = new Date();
  validTo.setFullYear(validTo.getFullYear() + 1);

  const couponData = [
    { code: 'FIT10', discountType: 'PERCENT' as const, value: 10, validTo, active: true, usageLimit: 500 },
    { code: 'WELCOME100', discountType: 'FLAT' as const, value: 100, validTo, active: true, usageLimit: 200 },
    { code: 'GYM20', discountType: 'PERCENT' as const, value: 20, validTo, active: true, usageLimit: 300 },
  ];

  for (const c of couponData) {
    await prisma.coupon.upsert({
      where: { code: c.code },
      update: { value: c.value, discountType: c.discountType, active: c.active, usageLimit: c.usageLimit },
      create: c,
    });
  }

  // ── Gym Sections ───────────────────────────────────────────
  console.log('🏢 Seeding gym sections...');
  const sectionsData = [
    { name: 'Cardio Zone', type: 'CARDIO' as const, description: 'High-energy cardio area with treadmills, ellipticals, bikes and rowing machines. Perfect for endurance training.', capacity: 30, color: '#00ff88', positionX: -4, positionY: 0, positionZ: -4 },
    { name: 'Weight Training', type: 'WEIGHTS' as const, description: 'Full free-weight section with barbells, dumbbells, power racks and cable machines for strength training.', capacity: 25, color: '#3b82f6', positionX: 4, positionY: 0, positionZ: -4 },
    { name: 'Yoga Studio', type: 'YOGA' as const, description: 'Serene yoga and mindfulness studio. Classes for all levels from beginner to advanced.', capacity: 20, color: '#a855f7', positionX: -4, positionY: 0, positionZ: 4 },
    { name: 'Personal Training', type: 'PERSONAL_TRAINING' as const, description: 'Private training area with dedicated trainers. One-on-one sessions for personalised fitness goals.', capacity: 10, color: '#f59e0b', positionX: 4, positionY: 0, positionZ: 4 },
  ];

  const sections = [];
  for (const s of sectionsData) {
    const existing = await prisma.gymSection.findFirst({ where: { name: s.name } });
    if (!existing) {
      const sec = await prisma.gymSection.create({ data: s });
      sections.push(sec);
    } else {
      sections.push(existing);
    }
  }

  // ── Gym Equipment ──────────────────────────────────────────
  console.log('🔧 Seeding gym equipment...');
  const equipmentData = [
    { sectionId: sections[0].id, name: 'Treadmill', brand: 'Technogym', quantity: 10 },
    { sectionId: sections[0].id, name: 'Elliptical Trainer', brand: 'Life Fitness', quantity: 6 },
    { sectionId: sections[0].id, name: 'Stationary Bike', brand: 'Schwinn', quantity: 8 },
    { sectionId: sections[0].id, name: 'Rowing Machine', brand: 'Concept2', quantity: 4 },
    { sectionId: sections[1].id, name: 'Olympic Barbell Set', brand: 'Rogue', quantity: 5 },
    { sectionId: sections[1].id, name: 'Dumbbell Rack (5–50kg)', brand: 'Hammer Strength', quantity: 2 },
    { sectionId: sections[1].id, name: 'Power Rack', brand: 'Rogue', quantity: 4 },
    { sectionId: sections[1].id, name: 'Cable Machine', brand: 'Life Fitness', quantity: 3 },
    { sectionId: sections[2].id, name: 'Yoga Mat', brand: 'Manduka', quantity: 25 },
    { sectionId: sections[2].id, name: 'Yoga Block Set', brand: 'Manduka', quantity: 25 },
    { sectionId: sections[3].id, name: 'Adjustable Bench', brand: 'Precor', quantity: 4 },
    { sectionId: sections[3].id, name: 'TRX Suspension System', brand: 'TRX', quantity: 4 },
  ];
  for (const eq of equipmentData) {
    const exists = await prisma.gymEquipment.findFirst({ where: { name: eq.name, sectionId: eq.sectionId } });
    if (!exists) await prisma.gymEquipment.create({ data: eq });
  }

  // ── Achievements ───────────────────────────────────────────
  console.log('🏆 Seeding achievements...');
  const achievementsData = [
    { name: 'First Step', description: 'Complete your first gym booking', icon: '🥾', category: 'BOOKING' as const, xpReward: 50, condition: 'total_bookings >= 1' },
    { name: 'Week Warrior', description: 'Book slots for 7 consecutive days', icon: '⚔️', category: 'ATTENDANCE' as const, xpReward: 200, condition: 'streak_days >= 7' },
    { name: 'Iron Will', description: 'Complete 50 workout sessions', icon: '🏋️', category: 'WORKOUT' as const, xpReward: 500, condition: 'total_workouts >= 50' },
    { name: 'Century Club', description: 'Complete 100 workout sessions', icon: '💯', category: 'MILESTONE' as const, xpReward: 1000, condition: 'total_workouts >= 100' },
    { name: 'Early Bird', description: 'Book 10 slots before 7 AM', icon: '🌅', category: 'SPECIAL' as const, xpReward: 150, condition: 'early_bookings >= 10' },
    { name: 'Cardio King', description: 'Complete 20 cardio sessions', icon: '❤️', category: 'WORKOUT' as const, xpReward: 250, condition: 'cardio_sessions >= 20' },
    { name: 'Zen Master', description: 'Complete 15 yoga sessions', icon: '🧘', category: 'WORKOUT' as const, xpReward: 200, condition: 'yoga_sessions >= 15' },
    { name: 'Streak Legend', description: 'Maintain a 30-day workout streak', icon: '🔥', category: 'ATTENDANCE' as const, xpReward: 1500, condition: 'streak_days >= 30' },
  ];
  for (const ach of achievementsData) {
    const exists = await prisma.achievement.findFirst({ where: { name: ach.name } });
    if (!exists) await prisma.achievement.create({ data: ach });
  }

  // ── Demo Member ────────────────────────────────────────────
  console.log('👥 Seeding demo member...');
  const memberHash = await bcrypt.hash('member123', 10);
  const demoUser = await prisma.user.upsert({
    where: { email: 'demo@gymverse.com' }, update: {},
    create: { email: 'demo@gymverse.com', passwordHash: memberHash, role: 'MEMBER' },
  });
  const demoMember = await prisma.member.upsert({
    where: { userId: demoUser.id }, update: {},
    create: {
      userId: demoUser.id, firstName: 'Demo', lastName: 'Member',
      phone: '+91-9876543210', dateOfBirth: new Date('1998-05-15'), gender: 'MALE',
    },
  });
  // Active membership for demo member
  const existing = await prisma.membership.findFirst({ where: { memberId: demoMember.id, status: 'ACTIVE' } });
  if (!existing) {
    await prisma.membership.create({
      data: {
        memberId: demoMember.id, tier: 'PREMIUM', status: 'ACTIVE',
        startDate: new Date(), endDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
        monthlyFee: 2999, outstandingDues: 0, autoRenew: true,
      },
    });
  }

  // ── Generate Slots for next 31 days (supports VIP 30-day advance window) ──
  console.log('📅 Seeding gym slots...');
  const trainerMap = [trainers[2], trainers[0], trainers[1], trainers[3]];

  const todayYmd = getLocalCalendarYmd();
  const todayUtc = parseToUtcMidnight(todayYmd);

  // One-time safe cleanup: delete only future unbooked off-schedule slots
  const unbookedFutureSlots = await prisma.gymSlot.findMany({
    where: {
      date: { gte: todayUtc },
      bookedCount: 0,
      bookings: { none: {} },
    },
    select: { id: true, sectionId: true, date: true, startTime: true },
  });
  const sectionTypeById = new Map(sections.map((s) => [s.id, s.type]));
  const offScheduleIds = unbookedFutureSlots
    .filter((slot) => {
      const sType = sectionTypeById.get(slot.sectionId);
      if (!sType) return false;
      const expected = getScheduledSlotsForDate(getUtcCalendarYmd(slot.date), {
        sectionId: slot.sectionId,
        sectionType: sType,
      });
      return !expected.some((e) => e.startTime === slot.startTime);
    })
    .map((slot) => slot.id);

  if (offScheduleIds.length > 0) {
    await prisma.gymSlot.deleteMany({
      where: {
        id: { in: offScheduleIds },
        bookedCount: 0,
        bookings: { none: {} },
      },
    });
  }

  const slotsToCreate: Array<{
    sectionId: number;
    trainerId: number;
    date: Date;
    startTime: string;
    endTime: string;
    capacity: number;
    bookedCount: number;
  }> = [];

  for (let d = 0; d < DEFAULT_SLOT_HORIZON_DAYS; d++) {
    const slotDate = addUtcDaysFromYmd(todayYmd, d);
    const slotYmd = getUtcCalendarYmd(slotDate);

    for (let si = 0; si < sections.length; si++) {
      const scheduled = getScheduledSlotsForDate(slotYmd, {
        sectionId: sections[si].id,
        sectionType: sections[si].type,
      });
      for (const ts of scheduled) {
        slotsToCreate.push({
          sectionId: sections[si].id,
          trainerId: trainerMap[si].id,
          date: slotDate,
          startTime: ts.startTime,
          endTime: ts.endTime,
          capacity: sections[si].capacity,
          bookedCount: 0,
        });
      }
    }
  }

  await prisma.gymSlot.createMany({
    data: slotsToCreate,
    skipDuplicates: true,
  });

  console.log('\n✅ Seeding complete!');
  console.log('─────────────────────────────────────────');
  console.log('  Demo Member  → demo@gymverse.com / member123');
  console.log(`  Admin(s)     → ${seedAdmins.map((a) => a.email).join(', ')}`);
  console.log('  Trainer      → arjun@gymverse.com / trainer123');
  console.log('─────────────────────────────────────────\n');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
