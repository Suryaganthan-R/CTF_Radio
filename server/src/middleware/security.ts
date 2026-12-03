import type { ErrorRequestHandler, RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import { randomUUID } from 'node:crypto';
import { ZodError } from 'zod';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { ErrorLog } from '../db/models/index.js';
import { env } from '../config/env.js';

export const requestId: RequestHandler = (req, res, next) => {
  const id = randomUUID();
  (req as unknown as { id: string }).id = id;
  res.setHeader('X-Request-Id', id);
  next();
};

const limiterBase = { standardHeaders: 'draft-7' as const, legacyHeaders: false, skip: () => env.NODE_ENV === 'test' && !process.env.TEST_RATE_LIMIT,
  handler: (_req: unknown, res: import('express').Response) => { res.status(429).json({ error: { code: 'rate_limited', message: 'Too many requests, slow down.' } }); } };
export const globalLimiter = rateLimit({ ...limiterBase, windowMs: 60_000, limit: 240 });
export const authLimiter = rateLimit({ ...limiterBase, windowMs: 15 * 60_000, limit: 20 });
export const writeLimiter = rateLimit({ ...limiterBase, windowMs: 60_000, limit: 30 });
export const strictLimiter = rateLimit({ ...limiterBase, windowMs: 60 * 60_000, limit: 5 });

/** Rejects any key beginning with "$" or containing "." in JSON bodies/queries (NoSQL operator injection). */
export const noSqlGuard: RequestHandler = (req, _res, next) => {
  const bad = (v: unknown, d = 0): boolean => {
    if (d > 8) return true;
    if (Buffer.isBuffer(v)) return false; // raw image uploads
    if (Array.isArray(v)) return v.some((x) => bad(x, d + 1));
    if (v && typeof v === 'object') return Object.entries(v).some(([k, x]) => k.startsWith('$') || k.includes('.') || bad(x, d + 1));
    return false;
  };
  if (bad(req.body) || bad(req.query)) return next(new AppError(400, 'bad_request', 'Invalid characters in request keys'));
  next();
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const rid = (req as unknown as { id?: string }).id;
  if (err instanceof AppError) {
    return void res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details, requestId: rid } });
  }
  if (err instanceof ZodError) return void res.status(400).json({ error: { code: 'bad_request', message: 'Validation failed', requestId: rid } });
  const e = err as { type?: string; status?: number; code?: number; name?: string; message?: string };
  if (e.type === 'entity.too.large') return void res.status(413).json({ error: { code: 'payload_too_large', message: 'Request body too large', requestId: rid } });
  if (e.type === 'entity.parse.failed') return void res.status(400).json({ error: { code: 'bad_request', message: 'Malformed JSON', requestId: rid } });
  if (e.name === 'CastError') return void res.status(400).json({ error: { code: 'bad_request', message: 'Invalid identifier', requestId: rid } });
  if (e.code === 11000) return void res.status(409).json({ error: { code: 'conflict', message: 'Already exists', requestId: rid } });
  logger.error({ err: e.message, stack: isDev() ? (err as Error).stack : undefined, path: req.path, requestId: rid }, 'unhandled error');
  void ErrorLog.create({ method: req.method, path: req.path, status: 500, code: e.name, message: String(e.message).slice(0, 300), requestId: rid }).catch(() => undefined);
  res.status(500).json({ error: { code: 'internal', message: 'Something went wrong', requestId: rid } });
};
const isDev = () => env.NODE_ENV !== 'production';
