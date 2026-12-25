import { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../utils/jwt';
import prisma from '../config/database';

export interface AuthRequest extends Request {
  userId?: number;
  userRole?: string;
  memberId?: number;
}

export async function authenticate(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(401).json({ success: false, error: 'No token provided' });
      return;
    }
    const token = authHeader.split(' ')[1];
    const payload = verifyToken(token);
    req.userId = payload.userId;
    req.userRole = payload.role;
    req.memberId = payload.memberId;
    next();
  } catch {
    res.status(401).json({ success: false, error: 'Invalid or expired token' });
  }
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (req.userRole !== 'ADMIN') {
    res.status(403).json({ success: false, error: 'Admin access required' });
    return;
  }
  next();
}

export function requireMember(req: AuthRequest, res: Response, next: NextFunction) {
  if (req.userRole !== 'MEMBER' && req.userRole !== 'ADMIN') {
    res.status(403).json({ success: false, error: 'Member access required' });
    return;
  }
  next();
}
