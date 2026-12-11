import { describe, it, expect, vi, beforeEach } from 'vitest';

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
    compare: vi.fn().mockResolvedValue(true),
  },
}));

import prisma from '../../config/database';
import { register, login } from './auth.controller';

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

describe('auth.controller — role-based registration & login', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('registers a MEMBER and returns MEMBER role + member profile', async () => {
    (prisma.user.findUnique as any).mockResolvedValue(null);
    (prisma.$transaction as any).mockImplementation(async (cb: any) =>
      cb({
        user: { create: vi.fn().mockResolvedValue({ id: 10, email: 'mem@test.com', role: 'MEMBER' }) },
        member: { create: vi.fn().mockResolvedValue({ id: 20, firstName: 'John', lastName: 'Doe', phone: '9999999999' }) },
      })
    );

    const req: any = {
      body: {
        role: 'MEMBER',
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
    expect(res.body.data.user.role).toBe('MEMBER');
    expect(res.body.data.user.email).toBe('mem@test.com');
    expect(res.body.data.member.id).toBe(20);
  });

  it('creates ADMIN account with no access code required', async () => {
    (prisma.user.findUnique as any).mockResolvedValue(null);
    (prisma.user.create as any).mockResolvedValue({
      id: 11,
      email: 'alice@gymverse.com',
      role: 'ADMIN',
    });

    const req: any = {
      body: {
        role: 'ADMIN',
        name: 'Alice Admin',
        email: 'Alice@Gymverse.com',
        password: 'password123',
      },
    };
    const res = makeRes();

    await register(req, res);

    expect(res.statusCode).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.role).toBe('ADMIN');
    expect(res.body.data.user.email).toBe('alice@gymverse.com');
    expect(res.body.data.token).toBeTruthy();
  });

  it('rejects duplicate email with 409', async () => {
    (prisma.user.findUnique as any).mockResolvedValue({ id: 1, email: 'alice@gymverse.com' });

    const req: any = {
      body: {
        role: 'ADMIN',
        name: 'Alice Admin',
        email: 'alice@gymverse.com',
        password: 'password123',
      },
    };
    const res = makeRes();

    await register(req, res);

    expect(res.statusCode).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toBe('Email already registered');
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('logs in admin@gymverse.com with ADMIN role', async () => {
    (prisma.user.findUnique as any).mockResolvedValue({
      id: 1,
      email: 'admin@gymverse.com',
      passwordHash: 'hashed-pw',
      role: 'ADMIN',
      isActive: true,
      member: null,
    });

    const req: any = { body: { email: 'admin@gymverse.com', password: 'admin123' } };
    const res = makeRes();

    await login(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.user.role).toBe('ADMIN');
  });
});
