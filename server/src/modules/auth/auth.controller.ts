import crypto from 'node:crypto';
import { Request, Response } from 'express';
import prisma from '../../config/database';
import { AuthRequest, hasAdminPermission } from '../../middleware/auth.middleware';
import { getLocalCalendarYmd, isValidYmd, parseToUtcMidnight } from '../../utils/slotDate';
import { hashPassword, verifyPassword } from '../../utils/passwordHash';
import {
  clearSessionCookies,
  createUserSession,
  isEffectiveAdmin,
  parseCookies,
  revokeAllUserSessions,
  revokeSessionById,
  SESSION_COOKIE_NAME,
  sha256Hex,
} from '../../utils/session.service';
import {
  getPasswordResetTtlMinutes,
  getValidatedClientUrl,
  sendPasswordChangedNotification,
  sendPasswordResetEmail,
} from '../../config/mail';
import { validateNewPassword } from '../../../../shared/dist/passwordPolicy';
import { runWriteTransaction } from '../../utils/sqliteTransaction';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_GENDERS = new Set(['MALE', 'FEMALE', 'OTHER']);
const GENERIC_FORGOT_MESSAGE =
  "If this address is eligible, we'll send a reset link. Check your inbox and spam folder.";

function isDatabaseUnavailableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; name?: string; message?: string };
  const msg = String(e.message || '');
  return (
    e.code === 'P1001' ||
    e.name === 'PrismaClientInitializationError' ||
    msg.includes("Can't reach database server") ||
    msg.includes('Unable to open the database file')
  );
}

/** Unified sign-in for Member, Trainer, and authorized Admin accounts (Section 3 & 4). */
export async function login(req: Request, res: Response) {
  try {
    const { email, password, rememberMe } = req.body || {};
    if (!email || !password) {
      res.status(400).json({ success: false, error: 'Email and password are required' });
      return;
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email: cleanEmail },
      include: {
        member: true,
        trainer: true,
      },
    });

    const passwordValid = user ? await verifyPassword(String(password), user.passwordHash) : false;
    if (!user || !passwordValid) {
      res.status(401).json({ success: false, error: 'Invalid email or password' });
      return;
    }

    if (!user.isActive) {
      clearSessionCookies(res);
      res.status(403).json({ success: false, error: 'Account is suspended or disabled. Contact admin.' });
      return;
    }

    const canAccessAdmin = isEffectiveAdmin(user);
    await createUserSession(req, res, {
      userId: user.id,
      canAccessAdmin,
      rememberMe: Boolean(rememberMe),
    });

    res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          canAccessAdmin,
        },
        member: user.member || undefined,
        trainer: user.trainer || undefined,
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
    // Public registration always creates an ordinary MEMBER account; ignore any client-supplied role/grant.
    const { email, password, firstName, lastName, phone, dateOfBirth, gender } = req.body || {};

    if (!email || !password || !firstName || !lastName || !phone || !dateOfBirth || !gender) {
      res.status(400).json({ success: false, error: 'All fields are required' });
      return;
    }

    const cleanEmail = String(email).trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      res.status(400).json({ success: false, error: 'Invalid email address' });
      return;
    }

    const rawPassword = String(password);
    const pwCheck = validateNewPassword(rawPassword);
    if (!pwCheck.valid) {
      res.status(400).json({ success: false, error: pwCheck.errors[0] });
      return;
    }

    const cleanFirst = String(firstName).trim();
    const cleanLast = String(lastName).trim();
    const cleanPhone = String(phone).trim();
    if (!cleanFirst || !cleanLast || !cleanPhone) {
      res.status(400).json({ success: false, error: 'Name and phone are required' });
      return;
    }

    const cleanGender = String(gender).trim().toUpperCase();
    if (!VALID_GENDERS.has(cleanGender)) {
      res.status(400).json({ success: false, error: 'Invalid gender value' });
      return;
    }

    const dobStr = String(dateOfBirth).trim();
    if (!isValidYmd(dobStr)) {
      res.status(400).json({ success: false, error: 'Invalid dateOfBirth. Expected YYYY-MM-DD.' });
      return;
    }
    if (dobStr > getLocalCalendarYmd()) {
      res.status(400).json({ success: false, error: 'dateOfBirth cannot be in the future' });
      return;
    }
    const dobUtc = parseToUtcMidnight(dobStr);

    const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) {
      res.status(409).json({ success: false, error: 'Email already registered' });
      return;
    }

    const passwordHash = await hashPassword(rawPassword);

    const result = await runWriteTransaction(prisma, async (tx) => {
      const user = await tx.user.create({
        data: {
          email: cleanEmail,
          passwordHash,
          role: 'MEMBER',
          adminGranted: false,
          adminRevoked: false,
        },
      });
      const member = await tx.member.create({
        data: {
          userId: user.id,
          firstName: cleanFirst,
          lastName: cleanLast,
          phone: cleanPhone,
          dateOfBirth: dobUtc,
          gender: cleanGender as 'MALE' | 'FEMALE' | 'OTHER',
        },
      });
      return { user, member };
    });

    await createUserSession(req, res, {
      userId: result.user.id,
      canAccessAdmin: false,
      rememberMe: false,
    });

    res.status(201).json({
      success: true,
      message: 'Registration successful! Welcome to GYMVERSE.',
      data: {
        user: {
          id: result.user.id,
          email: result.user.email,
          role: result.user.role,
          canAccessAdmin: false,
        },
        member: result.member,
      },
    });
  } catch (err: any) {
    console.error('[Auth/register]', err);
    if (err?.code === 'P2002') {
      res.status(409).json({ success: false, error: 'Email already registered' });
      return;
    }
    if (isDatabaseUnavailableError(err)) {
      res.status(503).json({ success: false, error: 'Database unavailable', code: 'DB_UNAVAILABLE' });
      return;
    }
    res.status(500).json({ success: false, error: 'Registration failed' });
  }
}

export async function logout(req: AuthRequest, res: Response) {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const raw = cookies[SESSION_COOKIE_NAME];
    if (raw) {
      await prisma.userSession
        .updateMany({
          where: { tokenDigest: sha256Hex(raw), revokedAt: null },
          data: { revokedAt: new Date() },
        })
        .catch(() => {});
    } else if (req.sessionId) {
      await revokeSessionById(req.sessionId);
    }
    clearSessionCookies(res);
    res.json({ success: true, message: 'Signed out' });
  } catch (err) {
    clearSessionCookies(res);
    console.error('[Auth/logout]', err);
    res.status(500).json({ success: false, error: 'Failed to sign out' });
  }
}

export async function logoutAll(req: AuthRequest, res: Response) {
  try {
    if (!req.userId) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }
    await revokeAllUserSessions(req.userId);
    clearSessionCookies(res);
    res.json({ success: true, message: 'Signed out from all devices' });
  } catch (err) {
    console.error('[Auth/logoutAll]', err);
    res.status(500).json({ success: false, error: 'Failed to sign out all devices' });
  }
}

export async function getMe(req: AuthRequest, res: Response) {
  try {
    const todayUtc = parseToUtcMidnight(getLocalCalendarYmd());
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      include: {
        member: {
          include: {
            memberships: {
              where: { status: 'ACTIVE', endDate: { gte: todayUtc } },
              take: 1,
              orderBy: { endDate: 'desc' },
            },
            memberAchievements: { include: { achievement: true }, orderBy: { earnedAt: 'desc' }, take: 5 },
          },
        },
        trainer: true,
      },
    });

    if (!user) {
      clearSessionCookies(res);
      res.status(401).json({ success: false, error: 'User not found' });
      return;
    }

    if (!user.isActive) {
      clearSessionCookies(res);
      res.status(403).json({ success: false, error: 'Account is suspended. Contact admin.' });
      return;
    }

    const canAccessAdmin = isEffectiveAdmin(user);
    res.json({
      success: true,
      data: {
        id: user.id,
        email: user.email,
        role: user.role,
        canAccessAdmin,
        member: user.member,
        trainer: user.trainer,
      },
    });
  } catch (err) {
    console.error('[Auth/me]', err);
    res.status(500).json({ success: false, error: 'Failed to fetch user' });
  }
}

/**
 * Forgot password (Sections 4 & 5):
 * - Uniform response & minimum consistent floor duration to prevent user enumeration.
 * - Never reveals account identity, status, or raw reset URL in response.
 * - Leaves current password & sessions untouched until valid submission on /reset-password.
 */
export async function forgotPassword(req: Request, res: Response) {
  const startedAt = Date.now();
  const minFloorMs = process.env.NODE_ENV === 'test' ? 10 : 180;

  try {
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { email: cleanEmail },
      select: { id: true, email: true, isActive: true },
    });

    if (user && user.isActive) {
      const ttlMinutes = getPasswordResetTtlMinutes();
      const now = new Date();
      const expiresAt = new Date(now.getTime() + ttlMinutes * 60_000);
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenDigest = sha256Hex(rawToken);

      const createdToken = await runWriteTransaction(prisma, async (tx) => {
        await tx.passwordResetToken.updateMany({
          where: { userId: user.id, usedAt: null, invalidatedAt: null },
          data: { invalidatedAt: now },
        });
        return tx.passwordResetToken.create({
          data: {
            userId: user.id,
            email: user.email,
            tokenDigest,
            expiresAt,
          },
        });
      });

      try {
        const clientUrl = getValidatedClientUrl();
        const resetUrl = `${clientUrl}/reset-password?token=${rawToken}`;
        await sendPasswordResetEmail({
          to: user.email,
          resetUrl,
          ttlMinutes,
        });
      } catch (mailErr: any) {
        // Invalidate only this undelivered token; never leave an unusable dangling token
        await prisma.passwordResetToken
          .updateMany({
            where: { id: createdToken.id, usedAt: null, invalidatedAt: null },
            data: { invalidatedAt: new Date() },
          })
          .catch(() => {});
        console.warn('[Mail/ResetDeliveryFailed]', mailErr?.message || 'Mail transport unavailable');
      }
    }

    const elapsed = Date.now() - startedAt;
    if (elapsed < minFloorMs) {
      await new Promise((r) => setTimeout(r, minFloorMs - elapsed));
    }

    res.json({
      success: true,
      message: GENERIC_FORGOT_MESSAGE,
    });
  } catch (err) {
    console.error('[Auth/forgotPassword]', err);
    res.json({
      success: true,
      message: GENERIC_FORGOT_MESSAGE,
    });
  }
}

/** Validate a reset token for page load without consuming it (GET). */
export async function validateResetToken(req: Request, res: Response) {
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  try {
    const rawToken = String(req.query?.token || '').trim();
    if (!rawToken || rawToken.length < 16) {
      res.json({ success: true, valid: false });
      return;
    }

    const tokenDigest = sha256Hex(rawToken);
    const now = new Date();
    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenDigest },
      include: {
        user: { select: { id: true, email: true, isActive: true } },
      },
    });

    const isValid = Boolean(
      record &&
        !record.usedAt &&
        !record.invalidatedAt &&
        record.expiresAt.getTime() > now.getTime() &&
        record.user?.isActive &&
        record.email.toLowerCase() === record.user.email.toLowerCase()
    );

    res.json({
      success: true,
      valid: isValid,
      expiresInMinutes: isValid ? Math.max(1, Math.ceil((record!.expiresAt.getTime() - now.getTime()) / 60_000)) : 0,
    });
  } catch (err) {
    console.error('[Auth/validateResetToken]', err);
    res.json({ success: true, valid: false });
  }
}

/** Atomically consume single-use reset token, update password hash, and revoke all sessions. */
export async function resetPassword(req: Request, res: Response) {
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  try {
    const { token, newPassword, confirmPassword } = req.body || {};
    const rawToken = String(token || '').trim();
    if (!rawToken) {
      res.status(400).json({ success: false, error: 'Reset link is invalid or expired.' });
      return;
    }

    const pwRaw = String(newPassword || '');
    if (confirmPassword !== undefined && pwRaw !== String(confirmPassword)) {
      res.status(400).json({ success: false, error: 'Passwords do not match.' });
      return;
    }

    const pwCheck = validateNewPassword(pwRaw);
    if (!pwCheck.valid) {
      res.status(400).json({ success: false, error: pwCheck.errors[0] });
      return;
    }

    const tokenDigest = sha256Hex(rawToken);
    const newHash = await hashPassword(pwRaw);

    const outcome = await runWriteTransaction(prisma, async (tx) => {
      const now = new Date();
      const record = await tx.passwordResetToken.findUnique({
        where: { tokenDigest },
        include: { user: { select: { id: true, email: true, isActive: true, passwordHash: true } } },
      });

      if (
        !record ||
        record.usedAt ||
        record.invalidatedAt ||
        record.expiresAt.getTime() <= now.getTime() ||
        !record.user?.isActive ||
        record.email.toLowerCase() !== record.user.email.toLowerCase()
      ) {
        return { ok: false as const, status: 400, error: 'Reset link is invalid or expired.' };
      }

      if (await verifyPassword(pwRaw, record.user.passwordHash)) {
        return {
          ok: false as const,
          status: 400,
          error: 'New password cannot match your current password.',
        };
      }

      // Atomic single-use claim guarded on usedAt IS NULL & invalidatedAt IS NULL
      const claimed = await tx.passwordResetToken.updateMany({
        where: {
          id: record.id,
          usedAt: null,
          invalidatedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });

      if (claimed.count !== 1) {
        return { ok: false as const, status: 400, error: 'Reset link has already been used or expired.' };
      }

      await tx.user.update({
        where: { id: record.user.id },
        data: {
          passwordHash: newHash,
          passwordChangedAt: now,
        },
      });

      // Invalidate any other unused reset tokens for this user
      await tx.passwordResetToken.updateMany({
        where: {
          userId: record.user.id,
          id: { not: record.id },
          usedAt: null,
          invalidatedAt: null,
        },
        data: { invalidatedAt: now },
      });

      // Revoke every session for this account across all devices
      await tx.userSession.updateMany({
        where: { userId: record.user.id, revokedAt: null },
        data: { revokedAt: now },
      });

      return { ok: true as const, userEmail: record.user.email };
    });

    if (!outcome.ok) {
      res.status(outcome.status).json({ success: false, error: outcome.error });
      return;
    }

    clearSessionCookies(res);

    // Best-effort confirmation email (must never undo completed reset)
    sendPasswordChangedNotification({ to: outcome.userEmail, action: 'reset' }).catch((e) => {
      console.warn('[Mail/ResetConfirmFailed]', e?.message || 'Confirmation mail skipped');
    });

    res.json({
      success: true,
      message: 'Password updated. Sign in with your new password.',
    });
  } catch (err) {
    console.error('[Auth/resetPassword]', err);
    res.status(500).json({ success: false, error: 'Password reset failed.' });
  }
}

/** Authenticated Change Password (Section 4 #5): revokes all sessions & requires fresh login. */
export async function changePassword(req: AuthRequest, res: Response) {
  try {
    if (!req.userId) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }

    const { currentPassword, newPassword, confirmPassword } = req.body || {};
    if (!currentPassword || !newPassword || !confirmPassword) {
      res.status(400).json({ success: false, error: 'Current password, new password, and confirmation are required.' });
      return;
    }

    const rawNew = String(newPassword);
    if (rawNew !== String(confirmPassword)) {
      res.status(400).json({ success: false, error: 'New passwords do not match.' });
      return;
    }

    const pwCheck = validateNewPassword(rawNew);
    if (!pwCheck.valid) {
      res.status(400).json({ success: false, error: pwCheck.errors[0] });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: { id: true, email: true, isActive: true, passwordHash: true },
    });
    if (!user || !user.isActive) {
      clearSessionCookies(res);
      res.status(401).json({ success: false, error: 'Account unavailable' });
      return;
    }

    const currentValid = await verifyPassword(String(currentPassword), user.passwordHash);
    if (!currentValid) {
      res.status(400).json({ success: false, error: 'Current password is incorrect.' });
      return;
    }

    const reused = await verifyPassword(rawNew, user.passwordHash);
    if (reused) {
      res.status(400).json({ success: false, error: 'New password cannot reuse your current password.' });
      return;
    }

    const newHash = await hashPassword(rawNew);

    await runWriteTransaction(prisma, async (tx) => {
      const now = new Date();
      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash: newHash,
          passwordChangedAt: now,
        },
      });

      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null, invalidatedAt: null },
        data: { invalidatedAt: now },
      });

      await tx.userSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: now },
      });
    });

    clearSessionCookies(res);

    sendPasswordChangedNotification({ to: user.email, action: 'change' }).catch((e) => {
      console.warn('[Mail/ChangeConfirmFailed]', e?.message || 'Confirmation mail skipped');
    });

    res.json({
      success: true,
      message: 'Password updated. Please sign in again.',
    });
  } catch (err) {
    console.error('[Auth/changePassword]', err);
    res.status(500).json({ success: false, error: 'Failed to change password.' });
  }
}

export { hasAdminPermission };
