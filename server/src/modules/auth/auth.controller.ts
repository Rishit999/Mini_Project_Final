import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../../config/database';
import { signToken } from '../../utils/jwt';
import { AuthRequest } from '../../middleware/auth.middleware';

function isDatabaseUnavailableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; name?: string; message?: string };
  const msg = String(e.message || '');
  return (
    e.code === 'P1001' ||
    e.name === 'PrismaClientInitializationError' ||
    msg.includes("Can't reach database server")
  );
}

export async function login(req: Request, res: Response) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      res.status(400).json({ success: false, error: 'Email and password are required' });
      return;
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email: cleanEmail },
      include: { member: true },
    });

    if (!user || !await bcrypt.compare(password, user.passwordHash)) {
      res.status(401).json({ success: false, error: 'Invalid email or password' });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({ success: false, error: 'Account is suspended. Contact admin.' });
      return;
    }

    const token = signToken({ userId: user.id, role: user.role, memberId: user.member?.id });

    res.json({
      success: true,
      data: {
        token,
        user: { id: user.id, email: user.email, role: user.role },
        member: user.member,
      },
    });
  } catch (err) {
    console.error('[Auth/login]', err);
    if (isDatabaseUnavailableError(err)) {
      res.status(503).json({ success: false, error: 'Database unavailable', code: 'DB_UNAVAILABLE' });
      return;
    }
    res.status(500).json({ success: false, error: 'Login failed' });
  }
}

export async function register(req: Request, res: Response) {
  try {
    const requestedRole = String(req.body.role || 'MEMBER').trim().toUpperCase();
    if (requestedRole !== 'MEMBER' && requestedRole !== 'ADMIN') {
      res.status(400).json({ success: false, error: 'Invalid role selected' });
      return;
    }

    if (requestedRole === 'ADMIN') {
      const { name, email, password } = req.body;
      if (!name || !email || !password) {
        res.status(400).json({ success: false, error: 'Name, email, and password are required' });
        return;
      }

      const cleanEmail = String(email).trim().toLowerCase();
      const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
      if (existing) {
        res.status(409).json({ success: false, error: 'Email already registered' });
        return;
      }

      const passwordHash = await bcrypt.hash(password, 12);
      const user = await prisma.user.create({
        data: { email: cleanEmail, passwordHash, role: 'ADMIN' },
      });

      const token = signToken({ userId: user.id, role: 'ADMIN' });

      res.status(201).json({
        success: true,
        message: 'Admin account created successfully!',
        data: {
          token,
          user: { id: user.id, email: user.email, role: user.role, name: String(name).trim() },
        },
      });
      return;
    }

    const { email, password, firstName, lastName, phone, dateOfBirth, gender } = req.body;

    if (!email || !password || !firstName || !lastName || !phone || !dateOfBirth || !gender) {
      res.status(400).json({ success: false, error: 'All fields are required' });
      return;
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) {
      res.status(409).json({ success: false, error: 'Email already registered' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email: cleanEmail, passwordHash, role: 'MEMBER' },
      });
      const member = await tx.member.create({
        data: { userId: user.id, firstName, lastName, phone, dateOfBirth: new Date(dateOfBirth), gender },
      });
      return { user, member };
    });

    const token = signToken({ userId: result.user.id, role: 'MEMBER', memberId: result.member.id });

    res.status(201).json({
      success: true,
      message: 'Registration successful! Welcome to GYMVERSE.',
      data: {
        token,
        user: { id: result.user.id, email: result.user.email, role: result.user.role },
        member: result.member,
      },
    });
  } catch (err) {
    console.error('[Auth/register]', err);
    if (isDatabaseUnavailableError(err)) {
      res.status(503).json({ success: false, error: 'Database unavailable', code: 'DB_UNAVAILABLE' });
      return;
    }
    res.status(500).json({ success: false, error: 'Registration failed' });
  }
}

export async function getMe(req: AuthRequest, res: Response) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      include: {
        member: {
          include: {
            memberships: { where: { status: 'ACTIVE' }, take: 1, orderBy: { endDate: 'desc' } },
            memberAchievements: { include: { achievement: true }, orderBy: { earnedAt: 'desc' }, take: 5 },
          },
        },
      },
    });

    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    res.json({ success: true, data: { id: user.id, email: user.email, role: user.role, member: user.member } });
  } catch (err) {
    console.error('[Auth/me]', err);
    res.status(500).json({ success: false, error: 'Failed to fetch user' });
  }
}
