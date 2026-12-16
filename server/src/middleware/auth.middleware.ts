import { Request, Response, NextFunction } from 'express';
import prisma from '../config/database';
import {
  clearSessionCookies,
  CSRF_COOKIE_NAME,
  getSessionDurations,
  isEffectiveAdmin,
  parseCookies,
  SESSION_COOKIE_NAME,
  sha256Hex,
} from '../utils/session.service';

export interface AuthRequest extends Request {
  userId?: number;
  userRole?: string;
  canAccessAdmin?: boolean;
  memberId?: number;
  trainerId?: number;
  sessionId?: string;
}

function getTrustedOrigins(): Set<string> {
  const raw = [
    process.env.CLIENT_URL || 'http://localhost:5173',
    ...(process.env.TRUSTED_ORIGINS || '').split(','),
  ];
  const origins = new Set<string>();
  for (const item of raw) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      origins.add(`${parsed.protocol}//${parsed.host}`.toLowerCase());
    } catch {
      // Ignore invalid origin strings
    }
  }
  return origins;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * CSRF protection for cookie-authenticated mutating requests:
 * - Verifies Origin/Referer header matches TRUSTED_ORIGINS / CLIENT_URL whenever sent.
 * - Verifies double-submit X-CSRF-Token header when gymverse_csrf cookie is present.
 */
export function csrfProtection(req: Request, res: Response, next: NextFunction) {
  if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }

  const cookies = parseCookies(req.headers.cookie);
  const hasSessionCookie = Boolean(cookies[SESSION_COOKIE_NAME]);
  if (!hasSessionCookie) {
    next();
    return;
  }

  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  const refererHeader = typeof req.headers.referer === 'string' ? req.headers.referer.trim() : '';

  if (originHeader || refererHeader) {
    const trusted = getTrustedOrigins();
    let candidateOrigin = '';
    try {
      const rawUrl = originHeader || refererHeader;
      const parsed = new URL(rawUrl);
      candidateOrigin = `${parsed.protocol}//${parsed.host}`.toLowerCase();
    } catch {
      res.status(403).json({ success: false, error: 'Blocked cross-origin request (CSRF check).' });
      return;
    }

    if (!trusted.has(candidateOrigin)) {
      res.status(403).json({ success: false, error: 'Blocked untrusted origin (CSRF check).' });
      return;
    }
  }

  const csrfCookie = cookies[CSRF_COOKIE_NAME];
  const csrfHeader = typeof req.headers['x-csrf-token'] === 'string' ? req.headers['x-csrf-token'].trim() : '';
  if (csrfCookie && csrfHeader && csrfCookie !== csrfHeader) {
    res.status(403).json({ success: false, error: 'Invalid CSRF token.' });
    return;
  }
  // If browser sent both session cookie + Origin (real browser XHR/fetch), require matching CSRF header when csrfCookie exists
  if (originHeader && csrfCookie && csrfHeader !== csrfCookie) {
    res.status(403).json({ success: false, error: 'Missing or invalid CSRF token.' });
    return;
  }

  next();
}

export async function authenticate(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const rawSessionToken = cookies[SESSION_COOKIE_NAME];

    // Explicitly reject bearer-only legacy JWTs without a valid server-backed session cookie
    if (!rawSessionToken) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }

    const tokenDigest = sha256Hex(rawSessionToken);
    const session = await prisma.userSession.findUnique({
      where: { tokenDigest },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            role: true,
            isActive: true,
            adminGranted: true,
            adminRevoked: true,
            passwordChangedAt: true,
            member: { select: { id: true } },
            trainer: { select: { id: true, isActive: true } },
          },
        },
      },
    });

    if (!session || session.revokedAt) {
      clearSessionCookies(res);
      res.status(401).json({ success: false, error: 'Session is invalid or signed out' });
      return;
    }

    const nowMs = Date.now();
    if (
      nowMs >= session.expiresAt.getTime() ||
      nowMs >= session.idleExpiresAt.getTime() ||
      (session.user.passwordChangedAt &&
        session.createdAt.getTime() < session.user.passwordChangedAt.getTime())
    ) {
      await prisma.userSession
        .updateMany({
          where: { id: session.id, revokedAt: null },
          data: { revokedAt: new Date(nowMs) },
        })
        .catch(() => {});
      clearSessionCookies(res);
      res.status(401).json({ success: false, error: 'Session expired. Please sign in again.' });
      return;
    }

    if (!session.user.isActive) {
      await prisma.userSession
        .updateMany({
          where: { id: session.id, revokedAt: null },
          data: { revokedAt: new Date(nowMs) },
        })
        .catch(() => {});
      clearSessionCookies(res);
      res.status(403).json({ success: false, error: 'Account is suspended or disabled. Contact admin.' });
      return;
    }

    const canAccessAdmin = isEffectiveAdmin(session.user);
    const durations = getSessionDurations(canAccessAdmin);
    const nextIdleExpiresAt = new Date(
      Math.min(session.expiresAt.getTime(), nowMs + durations.idleMinutes * 60_000)
    );

    await prisma.userSession
      .update({
        where: { id: session.id },
        data: {
          lastActivityAt: new Date(nowMs),
          idleExpiresAt: nextIdleExpiresAt,
        },
      })
      .catch(() => {});

    req.userId = session.user.id;
    req.userRole = session.user.role;
    req.canAccessAdmin = canAccessAdmin;
    req.memberId = session.user.member?.id;
    req.trainerId = session.user.trainer?.id;
    req.sessionId = session.id;
    next();
  } catch (err) {
    console.error('[Auth/authenticate]', err);
    res.status(401).json({ success: false, error: 'Session verification failed' });
  }
}

export function hasAdminPermission(req: AuthRequest): boolean {
  return req.canAccessAdmin === true;
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (!hasAdminPermission(req)) {
    res.status(403).json({ success: false, error: 'Restricted to authorized administrators.' });
    return;
  }
  next();
}

export function requireStaff(req: AuthRequest, res: Response, next: NextFunction) {
  if (!hasAdminPermission(req) && req.userRole !== 'TRAINER') {
    res.status(403).json({ success: false, error: 'Staff access required' });
    return;
  }
  next();
}

export function requireMember(req: AuthRequest, res: Response, next: NextFunction) {
  if (req.userRole !== 'MEMBER' && !req.memberId && !hasAdminPermission(req)) {
    res.status(403).json({ success: false, error: 'Member access required' });
    return;
  }
  next();
}

export function requireMemberIdentity(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.memberId) {
    res.status(403).json({ success: false, error: 'Member profile is required for this operation' });
    return;
  }
  next();
}
