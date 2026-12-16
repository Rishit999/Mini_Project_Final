"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.seedDatabase = seedDatabase;
const node_crypto_1 = __importDefault(require("node:crypto"));
const client_1 = require("@prisma/client");
const passwordHash_1 = require("../src/utils/passwordHash");
const slotGenerator_service_1 = require("../src/utils/slotGenerator.service");
const prisma = new client_1.PrismaClient();
async function generateUnusableCatalogSecret() {
    return (0, passwordHash_1.hashPassword)(`catalog-${node_crypto_1.default.randomBytes(32).toString('hex')}`);
}
async function seedDatabase() {
    console.log('🌱 Seeding GYMVERSE 3D SQLite database (idempotent)...');
    // ── Gym Rules (insert missing only; preserve admin edits) ──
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
        await prisma.gymRule.upsert({ where: { ruleKey: rule.ruleKey }, update: {}, create: rule });
    }
    // Note (Section 3): Never seed default admin credentials or auto-promote any user.
    // Register an account normally via /auth and authorize via `pnpm admin:grant --user-id <ID>`.
    // ── Trainer Catalog (random unguessable password hashes; never modifies existing users/grants) ──
    const trainerData = [
        { email: 'arjun@gymverse.local', name: 'Arjun Sharma', specialty: 'Strength & Conditioning', bio: '8 years of experience in powerlifting and functional fitness.', rating: 4.9, experience: 8, pricePerSlot: 299.0 },
        { email: 'priya@gymverse.local', name: 'Priya Nair', specialty: 'Yoga & Mindfulness', bio: 'Certified yoga instructor with expertise in Hatha and Vinyasa.', rating: 4.8, experience: 6, pricePerSlot: 249.0 },
        { email: 'ravi@gymverse.local', name: 'Ravi Kumar', specialty: 'Cardio & HIIT', bio: 'Marathon runner and HIIT specialist. Former national-level athlete.', rating: 4.7, experience: 5, pricePerSlot: 199.0 },
        { email: 'meera@gymverse.local', name: 'Meera Pillai', specialty: 'Personal Training & Nutrition', bio: 'Certified personal trainer and nutritionist.', rating: 4.9, experience: 7, pricePerSlot: 349.0 },
    ];
    for (const t of trainerData) {
        let user = await prisma.user.findUnique({ where: { email: t.email } });
        if (!user) {
            user = await prisma.user.create({
                data: {
                    email: t.email,
                    passwordHash: await generateUnusableCatalogSecret(),
                    role: 'TRAINER',
                    adminGranted: false,
                    adminRevoked: false,
                },
            });
        }
        const existingTrainer = await prisma.trainer.findUnique({ where: { userId: user.id } });
        if (!existingTrainer) {
            await prisma.trainer.create({
                data: {
                    userId: user.id,
                    name: t.name,
                    specialty: t.specialty,
                    bio: t.bio,
                    rating: t.rating,
                    experience: t.experience,
                    pricePerSlot: t.pricePerSlot,
                },
            });
        }
    }
    // ── Coupons (insert missing only) ──────────────────────────
    const validTo = new Date();
    validTo.setFullYear(validTo.getFullYear() + 1);
    const couponData = [
        { code: 'FIT10', discountType: 'PERCENT', value: 10, validTo, active: true, usageLimit: 500 },
        { code: 'WELCOME100', discountType: 'FLAT', value: 100, validTo, active: true, usageLimit: 200 },
        { code: 'GYM20', discountType: 'PERCENT', value: 20, validTo, active: true, usageLimit: 300 },
    ];
    for (const c of couponData) {
        const exists = await prisma.coupon.findUnique({ where: { code: c.code } });
        if (!exists) {
            await prisma.coupon.create({ data: c });
        }
    }
    // ── Gym Sections ───────────────────────────────────────────
    const sectionsData = [
        { name: 'Cardio Zone', type: 'CARDIO', description: 'High-energy cardio area with treadmills, ellipticals, bikes and rowing machines. Perfect for endurance training.', capacity: 30, color: '#00ff88', positionX: -4, positionY: 0, positionZ: -4 },
        { name: 'Weight Training', type: 'WEIGHTS', description: 'Full free-weight section with barbells, dumbbells, power racks and cable machines for strength training.', capacity: 25, color: '#3b82f6', positionX: 4, positionY: 0, positionZ: -4 },
        { name: 'Yoga Studio', type: 'YOGA', description: 'Serene yoga and mindfulness studio. Classes for all levels from beginner to advanced.', capacity: 20, color: '#a855f7', positionX: -4, positionY: 0, positionZ: 4 },
        { name: 'Personal Training', type: 'PERSONAL_TRAINING', description: 'Private training area with dedicated trainers. One-on-one sessions for personalised fitness goals.', capacity: 10, color: '#f59e0b', positionX: 4, positionY: 0, positionZ: 4 },
    ];
    const sections = [];
    for (const s of sectionsData) {
        const existing = await prisma.gymSection.findFirst({ where: { name: s.name } });
        if (!existing) {
            sections.push(await prisma.gymSection.create({ data: s }));
        }
        else {
            sections.push(existing);
        }
    }
    // ── Gym Equipment ──────────────────────────────────────────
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
        if (!exists)
            await prisma.gymEquipment.create({ data: eq });
    }
    // ── Achievements ───────────────────────────────────────────
    const achievementsData = [
        { name: 'First Step', description: 'Complete your first gym booking', icon: '🥾', category: 'BOOKING', xpReward: 50, condition: 'total_bookings >= 1' },
        { name: 'Week Warrior', description: 'Book slots for 7 consecutive days', icon: '⚔️', category: 'ATTENDANCE', xpReward: 200, condition: 'streak_days >= 7' },
        { name: 'Iron Will', description: 'Complete 50 workout sessions', icon: '🏋️', category: 'WORKOUT', xpReward: 500, condition: 'total_workouts >= 50' },
        { name: 'Century Club', description: 'Complete 100 workout sessions', icon: '💯', category: 'MILESTONE', xpReward: 1000, condition: 'total_workouts >= 100' },
        { name: 'Early Bird', description: 'Book 10 slots before 7 AM', icon: '🌅', category: 'SPECIAL', xpReward: 150, condition: 'early_bookings >= 10' },
        { name: 'Cardio King', description: 'Complete 20 cardio sessions', icon: '❤️', category: 'WORKOUT', xpReward: 250, condition: 'cardio_sessions >= 20' },
        { name: 'Zen Master', description: 'Complete 15 yoga sessions', icon: '🧘', category: 'WORKOUT', xpReward: 200, condition: 'yoga_sessions >= 15' },
        { name: 'Streak Legend', description: 'Maintain a 30-day workout streak', icon: '🔥', category: 'ATTENDANCE', xpReward: 1500, condition: 'streak_days >= 30' },
    ];
    for (const ach of achievementsData) {
        const exists = await prisma.achievement.findFirst({ where: { name: ach.name } });
        if (!exists)
            await prisma.achievement.create({ data: ach });
    }
    // ── Rolling Gym Slots ──────────────────────────────────────
    const createdSlots = await (0, slotGenerator_service_1.ensureRollingSlots)(slotGenerator_service_1.DEFAULT_ROLLING_WINDOW_DAYS);
    console.log(`✅ Seed complete (created ${createdSlots} missing rolling slots).`);
}
if (require.main === module) {
    seedDatabase()
        .catch((e) => {
        console.error(e);
        process.exit(1);
    })
        .finally(async () => {
        await prisma.$disconnect();
    });
}
//# sourceMappingURL=seed.js.map