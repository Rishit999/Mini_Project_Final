import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';

vi.mock('../../config/database', () => ({
  default: {
    user: { findUnique: vi.fn(), create: vi.fn() },
    member: { create: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock('bcryptjs', () => ({
  default: {
    hash: vi.fn().mockResolvedValue('hashed-pw'),
    compare: vi.fn(),
  },
}));

import prisma from '../../config/database';
import bcrypt from 'bcryptjs';
import { register, login, adminLogin } from './auth.controller';
import authRoutes from './auth.routes';
import { resetRateLimits } from '../../middleware/rateLimit.middleware';

function makeRes() {
  const res: any = {
    statusCode: 200,
    body: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('auth.controller — member-only registration & portal-separated login', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimits();
    (bcrypt.compare as any).mockResolvedValue(true);
  });

  it('registers a MEMBER and ignores any client-supplied role (even ADMIN)', async () => {
    (prisma.user.findUnique as any).mockResolvedValue(null);
    const txUserCreate = vi.fn().mockResolvedValue({ id: 10, email: 'mem@test.com', role: 'MEMBER' });
    const txMemberCreate = vi
      .fn()
      .mockResolvedValue({ id: 20, firstName: 'John', lastName: 'Doe', phone: '9999999999' });

    (prisma.$transaction as any).mockImplementation(async (cb: any) =>
      cb({
        user: { create: txUserCreate },
        member: { create: txMemberCreate },
      })
    );

    const req: any = {
      body: {
        role: 'ADMIN',
        email: 'Mem@Test.com',
        password: 'password123',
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
    expect(txUserCreate).toHaveBeenCalledWith({
      data: { email: 'mem@test.com', passwordHash: 'hashed-pw', role: 'MEMBER' },
    });
    expect(res.body.data.user.role).toBe('MEMBER');
    expect(res.body.data.user.email).toBe('mem@test.com');
    expect(res.body.data.member.id).toBe(20);
  });

  it('rejects duplicate email with 409', async () => {
    (prisma.user.findUnique as any).mockResolvedValue({ id: 1, email: 'mem@test.com' });

    const req: any = {
      body: {
        email: 'mem@test.com',
        password: 'password123',
        firstName: 'John',
        lastName: 'Doe',
        phone: '9999999999',
        dateOfBirth: '1998-01-01',
        gender: 'MALE',
      },
    };
    const res = makeRes();

    await register(req, res);

    expect(res.statusCode).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toBe('Email already registered');
  });

  it('member login accepts MEMBER and rejects ADMIN with redirect message', async () => {
    (prisma.user.findUnique as any).mockResolvedValueOnce({
      id: 2,
      email: 'demo@gymverse.com',
      passwordHash: 'hashed-pw',
      role: 'MEMBER',
      isActive: true,
      member: { id: 2, firstName: 'Demo', lastName: 'Member' },
    });

    const memberRes = makeRes();
    await login({ body: { email: 'demo@gymverse.com', password: 'member123' } } as any, memberRes);
    expect(memberRes.statusCode).toBe(200);
    expect(memberRes.body.data.user.role).toBe('MEMBER');

    (prisma.user.findUnique as any).mockResolvedValueOnce({
      id: 1,
      email: 'admin@gymverse.com',
      passwordHash: 'hashed-pw',
      role: 'ADMIN',
      isActive: true,
      member: null,
    });

    const adminOnMemberRes = makeRes();
    await login({ body: { email: 'admin@gymverse.com', password: 'admin123' } } as any, adminOnMemberRes);
    expect(adminOnMemberRes.statusCode).toBe(403);
    expect(adminOnMemberRes.body.error).toBe('Please use the admin sign-in page.');
  });

  it('admin login accepts ADMIN and rejects MEMBER with staff-only message', async () => {
    (prisma.user.findUnique as any).mockResolvedValueOnce({
      id: 1,
      email: 'admin@gymverse.com',
      passwordHash: 'hashed-pw',
      role: 'ADMIN',
      isActive: true,
      member: null,
    });

    const adminRes = makeRes();
    await adminLogin({ body: { email: 'admin@gymverse.com', password: 'admin123' } } as any, adminRes);
    expect(adminRes.statusCode).toBe(200);
    expect(adminRes.body.data.user.role).toBe('ADMIN');

    (prisma.user.findUnique as any).mockResolvedValueOnce({
      id: 2,
      email: 'demo@gymverse.com',
      passwordHash: 'hashed-pw',
      role: 'MEMBER',
      isActive: true,
      member: { id: 2 },
    });

    const memberOnAdminRes = makeRes();
    await adminLogin({ body: { email: 'demo@gymverse.com', password: 'member123' } } as any, memberOnAdminRes);
    expect(memberOnAdminRes.statusCode).toBe(403);
    expect(memberOnAdminRes.body.error).toBe('Access denied. This page is for authorized staff only.');
  });

  it('returns the same generic error for wrong password regardless of account role', async () => {
    (bcrypt.compare as any).mockResolvedValue(false);
    (prisma.user.findUnique as any).mockResolvedValue({
      id: 1,
      email: 'admin@gymverse.com',
      passwordHash: 'hashed-pw',
      role: 'ADMIN',
      isActive: true,
    });

    const resOnMember = makeRes();
    await login({ body: { email: 'admin@gymverse.com', password: 'wrong' } } as any, resOnMember);
    expect(resOnMember.statusCode).toBe(401);
    expect(resOnMember.body.error).toBe('Invalid email or password');

    const resOnAdmin = makeRes();
    await adminLogin({ body: { email: 'admin@gymverse.com', password: 'wrong' } } as any, resOnAdmin);
    expect(resOnAdmin.statusCode).toBe(401);
    expect(resOnAdmin.body.error).toBe('Invalid email or password');
  });
});

describe('auth.routes — rate limiting', () => {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);

  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimits();
  });

  it('rate-limits /api/auth/admin/login after 5 failed attempts per IP and email', async () => {
    (prisma.user.findUnique as any).mockResolvedValue({
      id: 1,
      email: 'admin@gymverse.com',
      passwordHash: 'hashed-pw',
      role: 'ADMIN',
      isActive: true,
    });
    (bcrypt.compare as any).mockResolvedValue(false);

    for (let i = 0; i < 5; i++) {
      const res = await request(app)
        .post('/api/auth/admin/login')
        .send({ email: 'admin@gymverse.com', password: 'wrong' });
      expect(res.status).toBe(401);
    }

    const blocked = await request(app)
      .post('/api/auth/admin/login')
      .send({ email: 'admin@gymverse.com', password: 'wrong' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toMatch(/too many failed admin sign-in attempts/i);
  });

  it('rate-limits /api/auth/login after 5 failed attempts per IP and email', async () => {
    (prisma.user.findUnique as any).mockResolvedValue(null);

    for (let i = 0; i < 5; i++) {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nobody@gymverse.com', password: 'wrong' });
      expect(res.status).toBe(401);
    }

    const blocked = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@gymverse.com', password: 'wrong' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toMatch(/too many failed login attempts/i);
  });
});
