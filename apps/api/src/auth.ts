import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';

// Outside production, an unset JWT_SECRET falls back to a random per-process key (tokens reset on restart).
const SECRET = process.env.JWT_SECRET ?? (process.env.NODE_ENV === 'production' ? '' : randomBytes(32).toString('hex'));
if (!SECRET) throw new Error('JWT_SECRET must be set in production');

export interface AuthUser { id: string; email: string; role: 'member' | 'trainer' | 'admin' }
declare global { namespace Express { interface Request { user?: AuthUser } } }

export const hashPassword = (p: string) => bcrypt.hash(p, 10);
export const checkPassword = (p: string, h: string) => bcrypt.compare(p, h);
export const signToken = (u: AuthUser) => jwt.sign(u, SECRET, { expiresIn: '30d' });

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const h = req.headers.authorization;
  if (!h?.startsWith('Bearer ')) return res.status(401).json({ error: 'unauthorized' });
  try {
    const p = jwt.verify(h.slice(7), SECRET) as AuthUser;
    req.user = { id: p.id, email: p.email, role: p.role };
    next();
  } catch {
    res.status(401).json({ error: 'unauthorized' });
  }
}

export function requireRole(role: AuthUser['role']) {
  return (req: Request, res: Response, next: NextFunction) => (req.user?.role === role ? next() : res.status(403).json({ error: 'forbidden' }));
}
