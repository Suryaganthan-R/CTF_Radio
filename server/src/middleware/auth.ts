import type { Request, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { forbidden, unauthorized } from '../lib/errors.js';
import { User } from '../db/models/index.js';
import type { Role } from '../db/constants.js';

export interface AuthedUser { id: string; role: Role; username: string }
declare module 'express-serve-static-core' { interface Request { user?: AuthedUser } }

export function signAccess(u: { id: string; role: string }) {
  return jwt.sign({ role: u.role }, env.JWT_ACCESS_SECRET, { subject: u.id, expiresIn: env.ACCESS_TTL_SECONDS, algorithm: 'HS256', issuer: 'ctfradio' });
}

async function resolve(req: Request): Promise<AuthedUser | null> {
  const h = req.headers.authorization;
  if (!h?.startsWith('Bearer ')) return null;
  let payload: jwt.JwtPayload;
  try { payload = jwt.verify(h.slice(7), env.JWT_ACCESS_SECRET, { algorithms: ['HS256'], issuer: 'ctfradio' }) as jwt.JwtPayload; } catch { throw unauthorized('Invalid or expired token'); }
  const user = await User.findById(payload.sub, { role: 1, status: 1, username: 1 }).lean(); // role/suspension are always live from DB
  if (!user || user.status !== 'active') throw unauthorized('Account unavailable');
  return { id: String(user._id), role: user.role as Role, username: user.username };
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  resolve(req).then((u) => { if (!u) throw unauthorized(); req.user = u; next(); }).catch(next);
};
export const optionalAuth: RequestHandler = (req, _res, next) => {
  resolve(req).then((u) => { if (u) req.user = u; next(); }).catch(next);
};
export const requireRole = (...roles: Role[]): RequestHandler => (req, _res, next) => {
  if (!req.user) return next(unauthorized());
  if (!roles.includes(req.user.role)) return next(forbidden('Insufficient permissions'));
  next();
};
export const requireAdmin = requireRole('admin');
export const requireMod = requireRole('moderator', 'admin');
