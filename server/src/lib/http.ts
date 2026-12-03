import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { z, type ZodType } from 'zod';
import { badRequest } from './errors.js';
import { Types } from 'mongoose';

export const ah = (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler => (req, res, next) => { fn(req, res, next).catch(next); };

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
export const oid = (s: string) => new Types.ObjectId(s);

/** Parses+validates req.body/query/params with Zod. Strict objects reject unknown keys (blocks mass assignment / operator injection). */
export function parse<T extends ZodType>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data);
  if (!r.success) throw badRequest('Validation failed', r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  return r.data;
}

export const pageQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(200).optional(),
});

export const encodeCursor = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
export function decodeCursor<T>(c?: string): T | null {
  if (!c) return null;
  try { return JSON.parse(Buffer.from(c, 'base64url').toString()) as T; } catch { throw badRequest('Invalid cursor'); }
}
export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
