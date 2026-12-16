import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';

vi.mock('../../config/database', () => ({
  default: {
    user: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    userSession: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    passwordResetToken: { findUnique: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
    member: { create: vi.fn() },
    $transaction: vi.fn(),
  },
  ensureSqliteConfigured: vi.fn(),
}));

import prisma from '../../config/database';
import bcrypt from 'bcryptjs';
import { hashPassword, verifyPassword } from '../../utils/passwordHash';
import { register, login } from './auth.controller';
import { csrfProtection } from '../../middleware/auth.middleware';
import authRoutes from './auth.routes';
import { resetRateLimits } from '../../middleware/rateLimit.middleware';

function makeRes() {
  const cookies: Record<string, { val: string; opts: any }> = {};
  const res: any = {
    statusCode: 200,
    body: null,
    cookies,
    cleared: [] as string[],
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      return this;
    },
    cookie(name: string, val: string, opts: any) {
      cookies[name] = { val, opts };
      return this;
    },
    clearCookie(name: string) {
      this.cleared.push(name);
      return this;
    },
  };
  return res;
}

describe('auth.controller & security primitives — unified login, scrypt, sessions, CSRF', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimits();
    (prisma.userSession.create as any).mockResolvedValue({ id: 'sess-1' });
  });

  it('passwordHash verifies legacy bcrypt AND handles 100-char UTF-8 passphrases without 72-byte truncation', async () => {
    const legacyHash = await bcrypt.hash('OldPass123!', 8);
    expect(await verifyPassword('OldPass123!', legacyHash)).toBe(true);
    expect(await verifyPassword('WrongPass123!', legacyHash)).toBe(false);

    const longPass1 = `${'A'.repeat(75)}GymVersePassphrase99!_Alpha🔥`;
    const longPass2 = `${'A'.repeat(75)}GymVersePassphrase99!_Omega🔥`;
    const stored = await hashPassword(longPass1);
    expect(stored.startsWith('scrypt$')).toBe(true);
    expect(await verifyPassword(longPass1, stored)).toBe(true);
    expect(await verifyPassword(longPass2, stored)).toBe(false);
  });

  it('registers a MEMBER and ignores client-supplied role/adminGranted', async () => {
    (prisma.user.findUnique as any).mockResolvedValue(null);
    const txUserCreate = vi.fn().mockResolvedValue({
      id: 10,
      email: 'mem@test.com',
      role: 'MEMBER',
      adminGranted: false,
      adminRevoked: false,
    });
    const txMemberCreate = vi.fn().mockResolvedValue({
      id: 20,
      firstName: 'John',
      lastName: 'Doe',
      phone: '9999999999',
    });

    (prisma.$transaction as any).mockImplementation(async (cb: any) =>
      cb({
        user: { create: txUserCreate },
        member: { create: txMemberCreate },
      })
    );

    const req: any = {
      headers: {},
      body: {
        role: 'ADMIN',
        adminGranted: true,
        email: 'Mem@Test.com',
        password: 'StrongPass123!',
        firstName: 'John',
        lastName: 'Doe',
        phone: '9999999999',
        dateOfBirth: '1998-01-01',
        gender: 'MALE',
      },
    };
    const res = makeRes();

    await register(req, res);

    expect(res.statusCode).toBe(201);
    expect(res.body.success).toBe(true);
    expect(txUserCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'mem@test.com',
          role: 'MEMBER',
          adminGranted: false,
          adminRevoked: false,
        }),
      })
    );
    expect(res.body.data.user.role).toBe('MEMBER');
    expect(res.body.data.user.canAccessAdmin).toBe(false);
    expect(res.body.data.token).toBeUndefined();
    expect(res.cookies.gymverse_sid?.opts.httpOnly).toBe(true);
  });

  it('rejects weak registration password and duplicate email cleanly', async () => {
    const weakRes = makeRes();
    await register(
      {
        headers: {},
        body: {
          email: 'weak@test.com',
          password: 'short',
          firstName: 'A',
          lastName: 'B',
          phone: '9999999999',
          dateOfBirth: '1998-01-01',
          gender: 'MALE',
        },
      } as any,
      weakRes
    );
    expect(weakRes.statusCode).toBe(400);

    (prisma.user.findUnique as any).mockResolvedValue({ id: 1, email: 'mem@test.com' });
    const dupRes = makeRes();
    await register(
      {
        headers: {},
        body: {
          email: 'mem@test.com',
          password: 'StrongPass123!',
          firstName: 'A',
          lastName: 'B',
          phone: '9999999999',
          dateOfBirth: '1998-01-01',
          gender: 'MALE',
        },
      } as any,
      dupRes
    );
    expect(dupRes.statusCode).toBe(409);
  });

  it('unified login supports MEMBER, TRAINER, and approved ADMIN via same endpoint with rememberMe cookie behavior', async () => {
    const hash = await hashPassword('PassWord123!');

    (prisma.user.findUnique as any).mockResolvedValueOnce({
      id: 2,
      email: 'member@test.com',
      passwordHash: hash,
      role: 'MEMBER',
      isActive: true,
      adminGranted: false,
      adminRevoked: false,
      member: { id: 2, firstName: 'Jane' },
      trainer: null,
    });
    const memRes = makeRes();
    await login({ headers: {}, body: { email: 'member@test.com', password: 'PassWord123!', rememberMe: false } } as any, memRes);
    expect(memRes.statusCode).toBe(200);
    expect(memRes.body.data.user.canAccessAdmin).toBe(false);
    // Remember Me off -> session cookie (no maxAge)
    expect(memRes.cookies.gymverse_sid.opts.maxAge).toBeUndefined();

    (prisma.user.findUnique as any).mockResolvedValueOnce({
      id: 3,
      email: 'coach@test.com',
      passwordHash: hash,
      role: 'TRAINER',
      isActive: true,
      adminGranted: true,
      adminRevoked: false,
      member: null,
      trainer: { id: 7, name: 'Coach K' },
    });
    const approvedTrainerRes = makeRes();
    await login({ headers: {}, body: { email: 'coach@test.com', password: 'PassWord123!', rememberMe: true } } as any, approvedTrainerRes);
    expect(approvedTrainerRes.statusCode).toBe(200);
    expect(approvedTrainerRes.body.data.user.canAccessAdmin).toBe(true);
    expect(approvedTrainerRes.body.data.trainer.id).toBe(7);
    expect(approvedTrainerRes.cookies.gymverse_sid.opts.maxAge).toBeGreaterThan(0);

    // Revoked legacy ADMIN retains role ADMIN but loses canAccessAdmin immediately
    (prisma.user.findUnique as any).mockResolvedValueOnce({
      id: 1,
      email: 'legacy@test.com',
      passwordHash: hash,
      role: 'ADMIN',
      isActive: true,
      adminGranted: false,
      adminRevoked: true,
      member: null,
      trainer: null,
    });
    const revokedAdminRes = makeRes();
    await login({ headers: {}, body: { email: 'legacy@test.com', password: 'PassWord123!' } } as any, revokedAdminRes);
    expect(revokedAdminRes.statusCode).toBe(200);
    expect(revokedAdminRes.body.data.user.canAccessAdmin).toBe(false);
  });

  it('csrfProtection blocks mutating cookie requests from untrusted Origin', () => {
    const req: any = {
      method: 'POST',
      headers: {
        cookie: 'gymverse_sid=abc; gymverse_csrf=xyz',
        origin: 'https://evil-attacker.example',
      },
    };
    const res = makeRes();
    const next = vi.fn();
    csrfProtection(req, res, next);
    expect(res.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('rate-limits /api/auth/login after 5 failed attempts per IP and email', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/auth', authRoutes);

    const hash = await hashPassword('CorrectPass123!');
    (prisma.user.findUnique as any).mockResolvedValue({
      id: 1,
      email: 'rate@test.com',
      passwordHash: hash,
      role: 'MEMBER',
      isActive: true,
      member: { id: 1 },
    });

    for (let i = 0; i < 5; i++) {
      const r = await request(app)
        .post('/api/auth/login')
        .send({ email: 'rate@test.com', password: 'WrongPassword1!' });
      expect(r.status).toBe(401);
    }

    const blocked = await request(app)
      .post('/api/auth/login')
      .send({ email: 'rate@test.com', password: 'CorrectPass123!' });
    expect(blocked.status).toBe(429);
  });
});
