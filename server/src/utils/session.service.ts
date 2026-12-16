import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import prisma from '../config/database';

export const SESSION_COOKIE_NAME = 'gymverse_sid';
export const CSRF_COOKIE_NAME = 'gymverse_csrf';

export interface SessionDurationPolicy {
  idleMinutes: number;
  absoluteHours: number;
  rememberDays: number;
}

export function sha256Hex(raw: string): string {
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

/**
 * Single authoritative server decision for administrator access:
 * - User must be active
 * - User must not have revoked admin privileges (covers legacy ADMIN + explicit grants)
 * - User must have explicit adminGranted === true OR legacy role === 'ADMIN'
 */
export function isEffectiveAdmin(user: {
  isActive?: boolean | null;
  role?: string | null;
  adminGranted?: boolean | null;
  adminRevoked?: boolean | null;
} | null | undefined): boolean {
  if (!user || !user.isActive) return false;
  if (user.adminRevoked) return false;
  return Boolean(user.adminGranted) || String(user.role || '').toUpperCase() === 'ADMIN';
}

function readIntEnv(name: string, fallback: number, min = 1): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isInteger(parsed) && parsed >= min ? parsed : fallback;
}

export function getSessionDurations(canAccessAdmin: boolean): SessionDurationPolicy {
  const baseIdle = readIntEnv('SESSION_IDLE_MINUTES', 60);
  const baseAbsHours = readIntEnv('SESSION_ABSOLUTE_HOURS', 24);
  const rememberDays = readIntEnv('SESSION_REMEMBER_DAYS', 7);

  if (!canAccessAdmin) {
    return {
      idleMinutes: baseIdle,
      absoluteHours: baseAbsHours,
      rememberDays,
    };
  }

  // Retain stricter limits for admin-capable accounts
  const adminIdle = readIntEnv('ADMIN_SESSION_IDLE_MINUTES', 30);
  const adminAbsHours = readIntEnv('ADMIN_SESSION_ABSOLUTE_HOURS', 8);
  return {
    idleMinutes: Math.min(baseIdle, adminIdle),
    absoluteHours: Math.min(baseAbsHours, adminAbsHours),
    rememberDays: Math.min(rememberDays, Math.max(1, Math.floor(adminAbsHours / 24) || 1)),
  };
}

export function shouldUseSecureCookies(): boolean {
  if (process.env.COOKIE_SECURE === 'true') return true;
  if (process.env.COOKIE_SECURE === 'false') return false;
  return process.env.NODE_ENV === 'production';
}

export function setSessionCookies(
  res: Response,
  rawSessionToken: string,
  csrfToken: string,
  options: { rememberMe: boolean; absoluteExpiresAt: Date }
): void {
  const secure = shouldUseSecureCookies();
  const sessionCookieOpts: Record<string, any> = {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure,
  };
  const csrfCookieOpts: Record<string, any> = {
    httpOnly: false,
    sameSite: 'lax',
    path: '/',
    secure,
  };

  if (options.rememberMe) {
    const maxAgeMs = Math.max(1000, options.absoluteExpiresAt.getTime() - Date.now());
    sessionCookieOpts.maxAge = maxAgeMs;
    csrfCookieOpts.maxAge = maxAgeMs;
  }

  res.cookie(SESSION_COOKIE_NAME, rawSessionToken, sessionCookieOpts);
  res.cookie(CSRF_COOKIE_NAME, csrfToken, csrfCookieOpts);
}

export function clearSessionCookies(res: Response): void {
  const secure = shouldUseSecureCookies();
  res.clearCookie(SESSION_COOKIE_NAME, { httpOnly: true, sameSite: 'lax', path: '/', secure });
  res.clearCookie(CSRF_COOKIE_NAME, { httpOnly: false, sameSite: 'lax', path: '/', secure });
}

export async function createUserSession(
  req: Request,
  res: Response,
  params: { userId: number; canAccessAdmin: boolean; rememberMe?: boolean }
) {
  const rememberMe = Boolean(params.rememberMe);
  const durations = getSessionDurations(params.canAccessAdmin);
  const nowMs = Date.now();
  const now = new Date(nowMs);

  const absoluteLifetimeMs = rememberMe
    ? Math.max(durations.absoluteHours * 3600_000, params.canAccessAdmin ? durations.absoluteHours * 3600_000 : durations.rememberDays * 86400_000)
    : durations.absoluteHours * 3600_000;

  const expiresAt = new Date(nowMs + absoluteLifetimeMs);
  const idleMs = durations.idleMinutes * 60_000;
  const idleExpiresAt = new Date(Math.min(expiresAt.getTime(), nowMs + idleMs));

  const rawSessionToken = crypto.randomBytes(32).toString('hex');
  const tokenDigest = sha256Hex(rawSessionToken);
  const csrfToken = crypto.randomBytes(24).toString('hex');

  const userAgent = String(req.headers['user-agent'] || '').slice(0, 250) || null;
  const ipAddress =
    String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.ip ||
    req.socket?.remoteAddress ||
    null;

  const session = await prisma.userSession.create({
    data: {
      userId: params.userId,
      tokenDigest,
      rememberMe,
      expiresAt,
      idleExpiresAt,
      lastActivityAt: now,
      userAgent,
      ipAddress,
    },
  });

  setSessionCookies(res, rawSessionToken, csrfToken, {
    rememberMe,
    absoluteExpiresAt: expiresAt,
  });

  return { session, durations };
}

export async function revokeSessionById(sessionId: string | undefined): Promise<void> {
  if (!sessionId) return;
  await prisma.userSession.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllUserSessions(userId: number): Promise<void> {
  await prisma.userSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
