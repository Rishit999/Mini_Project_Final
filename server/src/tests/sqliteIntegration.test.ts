/**
 * Real SQLite Integration, Concurrency, Ticket Dates, Unified Admin & Password Recovery Suite
 * Covers: R01-R04, T02, T03, T10-T14, T17, T21, T22, Section 1-5 SQLite / Cookie / Mailpit-Memory checks.
 * Uses a disposable SQLite file per run so the real gymverse.db is never touched.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { resetRateLimits } from '../middleware/rateLimit.middleware';
import {
  clearCapturedTestEmails,
  getCapturedTestEmails,
  setTestMailTransportOverride,
} from '../config/mail';
import { hashPassword } from '../utils/passwordHash';
import type { ParsedArgs } from '../scripts/adminAccess';

const tempDbPath = path.join(
  os.tmpdir(),
  `gymverse_sqlite_test_${process.pid}_${Date.now()}.db`
);
const tempDbUrl = `file:${tempDbPath.replace(/\\/g, '/')}`;

describe('SQLite Integration, Concurrency, Unified Admin & Recovery Suite', () => {
  let app: any;
  let prisma: PrismaClient;
  let verifierPrisma: PrismaClient;
  let parseAdminCliArgsFn: (argv: string[]) => any;
  let runAdminAccessCommandFn: (parsed: any, client?: PrismaClient) => Promise<any>;

  async function resetFixture() {
    clearCapturedTestEmails();
    setTestMailTransportOverride(null);
    process.env.MAIL_MODE = 'memory';

    const tables = [
      'admin_audit_logs',
      'password_reset_tokens',
      'user_sessions',
      'idempotency_records',
      'payments',
      'slot_bookings',
      'gym_slots',
      'member_achievements',
      'achievements',
      'workout_history',
      'memberships',
      'trainers',
      'gym_equipment',
      'gym_sections',
      'coupons',
      'members',
      'users',
      'gym_rules',
    ];
    await prisma.$executeRawUnsafe('PRAGMA foreign_keys = OFF;');
    for (const t of tables) {
      await prisma.$executeRawUnsafe(`DELETE FROM "${t}";`);
    }
    await prisma.$executeRawUnsafe('DELETE FROM sqlite_sequence;').catch(() => {});
    await prisma.$executeRawUnsafe('PRAGMA foreign_keys = ON;');

    await prisma.gymRule.createMany({
      data: [
        { ruleKey: 'MAX_BOOKINGS_PER_DAY', ruleValue: '3', description: 'Daily limit' },
        { ruleKey: 'MAX_BOOKINGS_PER_WEEK', ruleValue: '10', description: 'Weekly limit' },
        { ruleKey: 'BOOKING_ADVANCE_DAYS', ruleValue: '7', description: 'Advance days' },
        { ruleKey: 'CANCELLATION_WINDOW_HOURS', ruleValue: '2', description: 'Cancel cutoff' },
        { ruleKey: 'BASIC_MAX_BOOKINGS_PER_WEEK', ruleValue: '5', description: 'Basic weekly' },
        { ruleKey: 'STANDARD_MAX_BOOKINGS_PER_WEEK', ruleValue: '10', description: 'Standard weekly' },
        { ruleKey: 'PREMIUM_MAX_BOOKINGS_PER_WEEK', ruleValue: '20', description: 'Premium weekly' },
        { ruleKey: 'VIP_MAX_BOOKINGS_PER_WEEK', ruleValue: '999', description: 'VIP weekly' },
        { ruleKey: 'GYM_OPEN_TIME', ruleValue: '05:00', description: 'Open' },
        { ruleKey: 'GYM_CLOSE_TIME', ruleValue: '23:00', description: 'Close' },
        { ruleKey: 'MAX_OUTSTANDING_DUES', ruleValue: '0', description: 'Dues' },
      ],
    });
  }

  async function createAdminSession(email = 'admin@test.local', password = 'AdminPass123!') {
    const hash = await hashPassword(password);
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: hash,
        role: 'ADMIN',
        isActive: true,
        adminGranted: true,
        adminRevoked: false,
      },
    });
    const agent = request.agent(app);
    const loginRes = await agent.post('/api/auth/login').send({ email, password });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.canAccessAdmin).toBe(true);
    return { agent, userId: user.id, email };
  }

  async function registerMember(idx: number, password = 'StrongUser123!') {
    const email = `member${idx}@test.local`;
    const agent = request.agent(app);
    const res = await agent
      .post('/api/auth/register')
      .set('x-forwarded-for', `10.20.${Math.floor(idx / 250)}.${(idx % 250) + 1}`)
      .send({
        email,
        password,
        firstName: `M${idx}`,
        lastName: 'Tester',
        phone: `+91-90000${String(idx).padStart(5, '0')}`,
        dateOfBirth: '1998-05-15',
        gender: 'MALE',
      });
    expect(res.status).toBe(201);
    return {
      agent,
      memberId: res.body.data.member.id as number,
      userId: res.body.data.user.id as number,
      email,
    };
  }

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = tempDbUrl;
    process.env.PAYMENT_MODE = 'sandbox';
    process.env.MAIL_MODE = 'memory';
    process.env.CLIENT_URL = 'http://localhost:5173';

    const serverDir = path.resolve(__dirname, '../..');
    execSync('pnpm exec prisma migrate deploy', {
      cwd: serverDir,
      env: { ...process.env, DATABASE_URL: tempDbUrl },
      stdio: 'pipe',
    });

    const dbMod = await import('../config/database');
    dbMod.resetSqliteConfiguredFlag();
    prisma = dbMod.default;
    await dbMod.ensureSqliteConfigured(prisma);

    const adminCliMod = await import('../scripts/adminAccess');
    parseAdminCliArgsFn = adminCliMod.parseAdminCliArgs;
    runAdminAccessCommandFn = adminCliMod.runAdminAccessCommand;

    const mod = await import('../index');
    app = mod.default;

    verifierPrisma = new PrismaClient({ datasources: { db: { url: tempDbUrl } } });
    await verifierPrisma.$connect();
  }, 60000);

  afterAll(async () => {
    setTestMailTransportOverride(null);
    await verifierPrisma?.$disconnect();
    await prisma?.$disconnect();
    for (const suffix of ['', '-wal', '-shm', '-journal']) {
      try {
        if (fs.existsSync(`${tempDbPath}${suffix}`)) {
          fs.unlinkSync(`${tempDbPath}${suffix}`);
        }
      } catch {}
    }
  });

  beforeEach(async () => {
    resetRateLimits();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-13T15:00:00+05:30'));
    await resetFixture();
  });

  afterEach(() => {
    setTestMailTransportOverride(null);
    vi.useRealTimers();
  });

  it('T02: ensureRollingSlots(30) creates 1,488 unique rows on SQLite and 0 on second run', async () => {
    await prisma.gymSection.createMany({
      data: [
        { name: 'Cardio Zone', type: 'CARDIO', description: 'Cardio', capacity: 30, color: '#0f8' },
        { name: 'Weight Training', type: 'WEIGHTS', description: 'Weights', capacity: 25, color: '#38f' },
        { name: 'Yoga Studio', type: 'YOGA', description: 'Yoga', capacity: 20, color: '#a5f' },
        { name: 'Personal Training', type: 'PERSONAL_TRAINING', description: 'PT', capacity: 10, color: '#fa0' },
      ],
    });
    const { ensureRollingSlots } = await import('../utils/slotGenerator.service');
    const first = await ensureRollingSlots(30);
    expect(first).toBe(1488);
    const second = await ensureRollingSlots(30);
    expect(second).toBe(0);
    expect(await verifierPrisma.gymSlot.count()).toBe(1488);
  });

  it('T03 & Section 3: Unified login, member isolation, admin CLI grant/revoke on open session & suspension', async () => {
    const admin = await createAdminSession();
    const m1 = await registerMember(1);
    const m2 = await registerMember(2);

    const sec = await prisma.gymSection.create({
      data: { name: 'Cardio Zone', type: 'CARDIO', description: 'Cardio', capacity: 10, color: '#0f8' },
    });
    const slot = await prisma.gymSlot.create({
      data: { sectionId: sec.id, date: new Date('2026-12-13T00:00:00.000Z'), startTime: '18:00', endTime: '19:00', capacity: 10 },
    });

    await m1.agent.post('/api/bookings/checkout').send({ slotId: slot.id, paymentMethod: 'UPI' }).expect(201);

    const m2List = await m2.agent.get('/api/bookings').expect(200);
    expect(m2List.body.data).toHaveLength(0);

    // Ordinary member blocked from /api/admin -> 403
    await m1.agent.get('/api/admin/dashboard').expect(403);

    // Grant admin access to m2 via operator CLI -> takes effect immediately on existing cookie session
    const grantRes = await runAdminAccessCommandFn(parseAdminCliArgsFn(['grant', '--user-id', String(m2.userId)]), prisma);
    expect(grantRes.canAccessAdmin).toBe(true);

    const m2Me = await m2.agent.get('/api/auth/me').expect(200);
    expect(m2Me.body.data.canAccessAdmin).toBe(true);
    await m2.agent.get('/api/admin/dashboard').expect(200);

    // Revoke admin access from m2 -> immediately denied 403 while m2 still keeps ordinary member access!
    const revokeRes = await runAdminAccessCommandFn(parseAdminCliArgsFn(['revoke', '--user-id', String(m2.userId)]), prisma);
    expect(revokeRes.canAccessAdmin).toBe(false);
    await m2.agent.get('/api/admin/dashboard').expect(403);
    await m2.agent.get('/api/bookings').expect(200);

    // Last-admin guard protects the remaining active admin
    await expect(
      runAdminAccessCommandFn(parseAdminCliArgsFn(['revoke', '--user-id', String(admin.userId)]), prisma)
    ).rejects.toThrow(/last remaining active administrator/i);

    // Suspending m1 revokes session & blocks access
    await admin.agent.put(`/api/admin/members/${m1.memberId}/status`).send({ isActive: false }).expect(200);
    const suspendedRes = await m1.agent.get('/api/bookings');
    expect([401, 403]).toContain(suspendedRes.status);
  });

  it('R01 & T10 (20 rounds on SQLite): 29/30 seeded, 20 concurrent requests -> exact 1 confirmation per round, bookedCount === 30', async () => {
    const sec = await prisma.gymSection.create({
      data: { name: 'Cardio Zone', type: 'CARDIO', description: 'Cardio', capacity: 30, color: '#0f8' },
    });
    const racerMembers = await Promise.all(
      Array.from({ length: 20 }, (_, i) => registerMember(100 + i))
    );

    for (let round = 0; round < 20; round++) {
      const hour = `${String(8 + Math.floor(round / 2)).padStart(2, '0')}:${round % 2 === 0 ? '00' : '30'}`;
      const slotDate = new Date(Date.UTC(2026, 11, 14 + Math.floor(round / 10)));
      const slot = await prisma.gymSlot.create({
        data: { sectionId: sec.id, date: slotDate, startTime: hour, endTime: '23:59', capacity: 30, bookedCount: 29 },
      });

      const responses = await Promise.all(
        racerMembers.map((m) =>
          m.agent.post('/api/bookings/checkout').send({ slotId: slot.id, paymentMethod: 'UPI' })
        )
      );

      const created = responses.filter((r) => r.status === 201);
      const serverErrors = responses.filter((r) => r.status >= 500);
      expect(serverErrors).toHaveLength(0);
      expect(created).toHaveLength(1);

      const verifiedSlot = await verifierPrisma.gymSlot.findUnique({ where: { id: slot.id } });
      expect(verifiedSlot?.bookedCount).toBe(30);
      expect(verifiedSlot?.status).toBe('FULL');
      expect(await verifierPrisma.slotBooking.count({ where: { slotId: slot.id, status: 'CONFIRMED' } })).toBe(1);
    }
  }, 45000);

  it('T11: Idempotency replay, concurrent overlapping slots & concurrent weekly quota race on SQLite', async () => {
    const sec1 = await prisma.gymSection.create({ data: { name: 'Cardio', type: 'CARDIO', description: 'C', capacity: 10, color: '#f00' } });
    const sec2 = await prisma.gymSection.create({ data: { name: 'Weights', type: 'WEIGHTS', description: 'W', capacity: 10, color: '#00f' } });
    const slotA = await prisma.gymSlot.create({
      data: { sectionId: sec1.id, date: new Date('2026-12-13T00:00:00.000Z'), startTime: '18:00', endTime: '19:00', capacity: 10 },
    });
    const slotOverlap = await prisma.gymSlot.create({
      data: { sectionId: sec2.id, date: new Date('2026-12-13T00:00:00.000Z'), startTime: '18:30', endTime: '19:30', capacity: 10 },
    });

    const m1 = await registerMember(51);
    const idempKey = 'retry-key-sqlite-1';
    const [r1, r2] = await Promise.all([
      m1.agent.post('/api/bookings/checkout').set('Idempotency-Key', idempKey).send({ slotId: slotA.id, paymentMethod: 'UPI' }),
      m1.agent.post('/api/bookings/checkout').set('Idempotency-Key', idempKey).send({ slotId: slotA.id, paymentMethod: 'UPI' }),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([201, 201]);
    expect(r1.body.data.booking.id).toBe(r2.body.data.booking.id);
    expect((await verifierPrisma.gymSlot.findUnique({ where: { id: slotA.id } }))?.bookedCount).toBe(1);

    const m2 = await registerMember(52);
    const [ov1, ov2] = await Promise.all([
      m2.agent.post('/api/bookings/checkout').send({ slotId: slotA.id, paymentMethod: 'UPI' }),
      m2.agent.post('/api/bookings/checkout').send({ slotId: slotOverlap.id, paymentMethod: 'UPI' }),
    ]);
    expect([ov1.status, ov2.status].filter((s) => s === 201)).toHaveLength(1);
    expect(await verifierPrisma.slotBooking.count({ where: { memberId: m2.memberId, status: 'CONFIRMED' } })).toBe(1);
  });

  it('R04 & T12: Concurrent last coupon, last PREMIUM trainer credit & trainer conflict on SQLite', async () => {
    const m1 = await registerMember(201);
    const m2 = await registerMember(202);
    const sec = await prisma.gymSection.create({
      data: { name: 'Cardio Zone', type: 'CARDIO', description: 'C', capacity: 10, color: '#f00' },
    });
    const slot1 = await prisma.gymSlot.create({
      data: { sectionId: sec.id, date: new Date('2026-12-13T00:00:00.000Z'), startTime: '18:00', endTime: '19:00', capacity: 10 },
    });
    const slot2 = await prisma.gymSlot.create({
      data: { sectionId: sec.id, date: new Date('2026-12-13T00:00:00.000Z'), startTime: '19:00', endTime: '20:00', capacity: 10 },
    });

    await prisma.coupon.create({
      data: {
        code: 'LASTONE',
        discountType: 'FLAT',
        value: 50,
        validFrom: new Date('2026-12-01T00:00:00.000Z'),
        validTo: new Date('2027-12-31T00:00:00.000Z'),
        active: true,
        usageLimit: 1,
        usedCount: 0,
      },
    });

    const [c1, c2] = await Promise.all([
      m1.agent.post('/api/bookings/checkout').send({ slotId: slot1.id, couponCode: 'LASTONE', paymentMethod: 'UPI' }),
      m2.agent.post('/api/bookings/checkout').send({ slotId: slot2.id, couponCode: 'LASTONE', paymentMethod: 'UPI' }),
    ]);
    expect([c1.status, c2.status].filter((s) => s === 201)).toHaveLength(1);
    expect((await verifierPrisma.coupon.findUnique({ where: { code: 'LASTONE' } }))?.usedCount).toBe(1);

    // Race final PREMIUM free trainer credit & check trainer conflict
    const m3 = await registerMember(203);
    await prisma.membership.create({
      data: {
        memberId: m3.memberId,
        tier: 'PREMIUM',
        status: 'ACTIVE',
        durationMonths: 1,
        startDate: new Date('2026-12-01T00:00:00.000Z'),
        endDate: new Date('2026-12-31T00:00:00.000Z'),
        monthlyFee: 2999,
      },
    });
    const tUser1 = await prisma.user.create({ data: { email: 't1@test.local', passwordHash: 'x', role: 'TRAINER' } });
    const tUser2 = await prisma.user.create({ data: { email: 't2@test.local', passwordHash: 'x', role: 'TRAINER' } });
    const trainer1 = await prisma.trainer.create({ data: { userId: tUser1.id, name: 'Coach 1', specialty: 'Cardio', pricePerSlot: 299 } });
    const trainer2 = await prisma.trainer.create({ data: { userId: tUser2.id, name: 'Coach 2', specialty: 'Cardio', pricePerSlot: 299 } });

    const slot3 = await prisma.gymSlot.create({
      data: { sectionId: sec.id, date: new Date('2026-12-14T00:00:00.000Z'), startTime: '18:00', endTime: '19:00', capacity: 10 },
    });
    await m3.agent.post('/api/bookings/checkout').send({ slotId: slot3.id, trainerId: trainer1.id, paymentMethod: 'MEMBERSHIP' }).expect(201);

    const [tr1, tr2] = await Promise.all([
      m3.agent.post('/api/bookings/checkout').send({ slotId: slot1.id, trainerId: trainer1.id, paymentMethod: 'MEMBERSHIP' }),
      m3.agent.post('/api/bookings/checkout').send({ slotId: slot2.id, trainerId: trainer2.id, paymentMethod: 'MEMBERSHIP' }),
    ]);
    expect([tr1.status, tr2.status].sort()).toEqual([201, 409]);
    expect(await verifierPrisma.slotBooking.count({ where: { memberId: m3.memberId, freeTrainerSessionUsed: true } })).toBe(2);

    const conflict = await m1.agent.post('/api/bookings/checkout').send({ slotId: slot3.id, trainerId: trainer1.id, paymentMethod: 'UPI' });
    expect(conflict.status).toBe(409);
  });

  it('R02, T13, T14, C07 & Section 1 dates: Concurrent cancel, single refund, CANCELLED slot preservation, and rebook', async () => {
    const m1 = await registerMember(301);
    const sec = await prisma.gymSection.create({
      data: { name: 'Cardio', type: 'CARDIO', description: 'C', capacity: 5, color: '#0f0' },
    });
    const slot = await prisma.gymSlot.create({
      data: { sectionId: sec.id, date: new Date('2026-12-13T00:00:00.000Z'), startTime: '20:00', endTime: '21:00', capacity: 5 },
    });
    const bookRes = await m1.agent.post('/api/bookings/checkout').send({ slotId: slot.id, paymentMethod: 'UPI' }).expect(201);
    const bookingId = bookRes.body.data.booking.id;

    // Verify API returns explicit bookedAt, slot.date, and omits checkedInAt before admission
    const histRes = await m1.agent.get('/api/bookings').expect(200);
    expect(histRes.body.data[0].bookedAt).toBeTruthy();
    expect(histRes.body.data[0].checkedInAt).toBeNull();
    expect(histRes.body.data[0].slot.date).toBeTruthy();

    await prisma.gymSlot.update({ where: { id: slot.id }, data: { status: 'CANCELLED' } });

    const [can1, can2] = await Promise.all([
      m1.agent.put(`/api/bookings/${bookingId}/cancel`).send({ reason: 'Test' }),
      m1.agent.put(`/api/bookings/${bookingId}/cancel`).send({ reason: 'Test' }),
    ]);
    expect([can1.status, can2.status].sort()).toEqual([200, 400]);

    const slotAfterCancel = await verifierPrisma.gymSlot.findUnique({ where: { id: slot.id } });
    expect(slotAfterCancel?.bookedCount).toBe(0);
    expect(slotAfterCancel?.status).toBe('CANCELLED');
    expect(await verifierPrisma.payment.count({ where: { bookingId, status: 'REFUNDED' } })).toBe(1);

    // Rebooking same slot when reopened succeeds without unique collision (D9)
    await prisma.gymSlot.update({ where: { id: slot.id }, data: { status: 'AVAILABLE' } });
    await m1.agent.post('/api/bookings/checkout').send({ slotId: slot.id, paymentMethod: 'UPI' }).expect(201);
    expect(await verifierPrisma.slotBooking.count({ where: { memberId: m1.memberId, slotId: slot.id } })).toBe(2);
  });

  it('R03, T17 & T22: Concurrent QR check-ins add occupancy once, exit returns count, achievements earned once', async () => {
    const admin = await createAdminSession();
    const m1 = await registerMember(401);
    const sec = await prisma.gymSection.create({
      data: { name: 'Cardio', type: 'CARDIO', description: 'C', capacity: 10, currentOccupancy: 3, color: '#0f0' },
    });
    await prisma.achievement.create({
      data: { name: 'First Step', description: 'First visit', icon: '🥾', category: 'BOOKING', xpReward: 50, condition: 'total_bookings >= 1' },
    });
    const slot = await prisma.gymSlot.create({
      data: { sectionId: sec.id, date: new Date('2026-12-13T00:00:00.000Z'), startTime: '15:10', endTime: '16:10', capacity: 10 },
    });

    const booked = await m1.agent.post('/api/bookings/checkout').send({ slotId: slot.id, paymentMethod: 'UPI' }).expect(201);
    const qrPayload = JSON.stringify(booked.body.data.entryPassPayload);

    const [q1, q2] = await Promise.all([
      admin.agent.post('/api/bookings/checkin').send({ qrToken: qrPayload }),
      admin.agent.post('/api/bookings/checkin').send({ qrToken: qrPayload }),
    ]);
    expect([q1.status, q2.status].sort()).toEqual([200, 404]);

    expect((await verifierPrisma.gymSection.findUnique({ where: { id: sec.id } }))?.currentOccupancy).toBe(4);
    expect(await verifierPrisma.memberAchievement.count({ where: { memberId: m1.memberId } })).toBe(1);
    expect((await verifierPrisma.member.findUnique({ where: { id: m1.memberId } }))?.totalXp).toBe(75);

    await admin.agent.post(`/api/bookings/${booked.body.data.booking.id}/checkout-visit`).send({}).expect(200);
    expect((await verifierPrisma.gymSection.findUnique({ where: { id: sec.id } }))?.currentOccupancy).toBe(3);
  });

  it('T21: Admin reports reconcile Rs 299 net collected and Rs 200 refunds cleanly', async () => {
    const admin = await createAdminSession();
    const m1 = await registerMember(501);
    const sec = await prisma.gymSection.create({
      data: { name: 'Cardio', type: 'CARDIO', description: 'C', capacity: 10, color: '#0f0' },
    });
    const slot1 = await prisma.gymSlot.create({
      data: { sectionId: sec.id, date: new Date('2026-12-13T00:00:00.000Z'), startTime: '18:00', endTime: '19:00', capacity: 10 },
    });
    const slot2 = await prisma.gymSlot.create({
      data: { sectionId: sec.id, date: new Date('2026-12-13T00:00:00.000Z'), startTime: '20:00', endTime: '21:00', capacity: 10 },
    });
    const tUser = await prisma.user.create({ data: { email: 'coach@test.local', passwordHash: 'x', role: 'TRAINER' } });
    const trainer = await prisma.trainer.create({ data: { userId: tUser.id, name: 'Coach', specialty: 'C', pricePerSlot: 99 } });

    const b1 = await m1.agent.post('/api/bookings/checkout').send({ slotId: slot1.id, paymentMethod: 'UPI' }).expect(201);
    await m1.agent.put(`/api/bookings/${b1.body.data.booking.id}/cancel`).send({ reason: 'Refund test' }).expect(200);
    await m1.agent.post('/api/bookings/checkout').send({ slotId: slot2.id, trainerId: trainer.id, paymentMethod: 'CARD' }).expect(201);

    const dash = await admin.agent.get('/api/admin/dashboard').expect(200);
    expect(dash.body.data.totalRevenue).toBe(299);
    expect(dash.body.data.refunds).toBe(200);
  });

  it('Section 4 & 5 End-to-End: Recovery, atomic single-use reset, mail failure rollback, change password & two-device session control', async () => {
    const m1 = await registerMember(601, 'InitialPass99!');
    const m2 = await registerMember(602, 'OtherPass99!');

    // Two distinct devices signed in for m1
    const deviceA = m1.agent;
    const deviceB = request.agent(app);
    const loginB = await deviceB.post('/api/auth/login').send({ email: m1.email, password: 'InitialPass99!', rememberMe: true });
    expect(loginB.status).toBe(200);
    expect(String(loginB.headers['set-cookie'])).toMatch(/Max-Age=/i);

    // Ordinary logout on deviceA ends only deviceA; deviceB stays signed in
    await deviceA.post('/api/auth/logout').expect(200);
    await deviceA.get('/api/auth/me').expect(401);
    await deviceB.get('/api/auth/me').expect(200);

    // Simulate mail delivery failure -> generic 200 response, undelivered token invalidated, password unchanged
    setTestMailTransportOverride(() => {
      throw new Error('Simulated SMTP outage');
    });
    const failForgot = await request(app).post('/api/auth/forgot-password').send({ email: m1.email });
    expect(failForgot.status).toBe(200);
    expect(await prisma.passwordResetToken.count({ where: { userId: m1.userId, invalidatedAt: null } })).toBe(0);

    // Restore memory mail & request reset for m1 + unknown address (same response, only m1 receives mail)
    setTestMailTransportOverride(null);
    await request(app).post('/api/auth/forgot-password').send({ email: 'nobody@test.local' }).expect(200);
    expect(getCapturedTestEmails()).toHaveLength(0);

    await request(app).post('/api/auth/forgot-password').send({ email: m1.email }).expect(200);
    const mails = getCapturedTestEmails();
    expect(mails).toHaveLength(1);
    expect(mails[0].to).toBe(m1.email);
    expect(mails[0].subject).toBe('Reset your GymVerse password');
    const urlMatch = /token=([a-f0-9]+)/.exec(mails[0].text);
    expect(urlMatch).toBeTruthy();
    const resetToken = urlMatch![1];

    // GET validate does NOT consume token
    const val1 = await request(app).get(`/api/auth/reset-password/validate?token=${resetToken}`).expect(200);
    expect(val1.body.valid).toBe(true);
    const val2 = await request(app).get(`/api/auth/reset-password/validate?token=${resetToken}`).expect(200);
    expect(val2.body.valid).toBe(true);

    // Concurrent double submission on /reset-password -> only 1 succeeds
    const [resA, resB] = await Promise.all([
      request(app).post('/api/auth/reset-password').send({ token: resetToken, newPassword: 'ResetStrong111!', confirmPassword: 'ResetStrong111!' }),
      request(app).post('/api/auth/reset-password').send({ token: resetToken, newPassword: 'ResetStrong222!', confirmPassword: 'ResetStrong222!' }),
    ]);
    expect([resA.status, resB.status].sort()).toEqual([200, 400]);
    const winningPassword = resA.status === 200 ? 'ResetStrong111!' : 'ResetStrong222!';
    const losingPassword = resA.status === 200 ? 'ResetStrong222!' : 'ResetStrong111!';

    // Old deviceB session revoked immediately; m2 session unaffected
    await deviceB.get('/api/auth/me').expect(401);
    await m2.agent.get('/api/auth/me').expect(200);

    // Old password & losing reset password fail; winning password signs in cleanly
    await request(app).post('/api/auth/login').send({ email: m1.email, password: 'InitialPass99!' }).expect(401);
    await request(app).post('/api/auth/login').send({ email: m1.email, password: losingPassword }).expect(401);
    const nextAgent = request.agent(app);
    await nextAgent.post('/api/auth/login').send({ email: m1.email, password: winningPassword }).expect(200);

    // Expired reset token check (15-min TTL)
    await request(app).post('/api/auth/forgot-password').send({ email: m1.email }).expect(200);
    const latestMail = getCapturedTestEmails().at(-1)!;
    const latestToken = /token=([a-f0-9]+)/.exec(latestMail.text)![1];
    vi.advanceTimersByTime(16 * 60_000);
    await request(app)
      .post('/api/auth/reset-password')
      .send({ token: latestToken, newPassword: 'ExpiredTest999!', confirmPassword: 'ExpiredTest999!' })
      .expect(400);

    // Change password rejects wrong current & reuse, then revokes all sessions on success
    await nextAgent
      .post('/api/auth/change-password')
      .send({ currentPassword: 'Wrong', newPassword: 'ChangedStrong222!', confirmPassword: 'ChangedStrong222!' })
      .expect(400);
    await nextAgent
      .post('/api/auth/change-password')
      .send({ currentPassword: winningPassword, newPassword: winningPassword, confirmPassword: winningPassword })
      .expect(400);
    await nextAgent
      .post('/api/auth/change-password')
      .send({ currentPassword: winningPassword, newPassword: 'ChangedStrong222!', confirmPassword: 'ChangedStrong222!' })
      .expect(200);
    await nextAgent.get('/api/auth/me').expect(401);
    await m2.agent.get('/api/auth/me').expect(200);
  });
});
