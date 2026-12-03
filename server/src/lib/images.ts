import express, { type Response } from 'express';
import type { Types } from 'mongoose';
import { StoredImage } from '../db/models/index.js';
import { badRequest, notFound } from './errors.js';

export const MAX_IMAGE_BYTES = 1_000_000;
/** Raw binary body parser for image uploads (the global JSON parser ignores these content types). */
export const imageBody = express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: MAX_IMAGE_BYTES });

export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp';
/** Decides the type from the file's magic bytes; the client-supplied Content-Type is never trusted. */
export function sniffImage(b: unknown): ImageType | null {
  if (!Buffer.isBuffer(b) || b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

export async function saveImage(kind: 'user' | 'team', owner: string | Types.ObjectId, body: unknown) {
  if (!Buffer.isBuffer(body) || !body.length) throw badRequest('Send the image as the raw request body (image/jpeg, image/png or image/webp)');
  const contentType = sniffImage(body);
  if (!contentType) throw badRequest('Unsupported image. Use JPEG, PNG or WebP.');
  await StoredImage.updateOne({ kind, owner }, { $set: { contentType, data: body } }, { upsert: true });
}

export async function sendImage(res: Response, kind: 'user' | 'team', owner: string) {
  const img = await StoredImage.findOne({ kind, owner }); // hydrated (not lean) so `data` is a real Buffer, not a BSON Binary
  if (!img) throw notFound('No image');
  res.set({ 'Content-Type': img.contentType, 'Cache-Control': 'public, max-age=86400', 'Cross-Origin-Resource-Policy': 'cross-origin', 'Content-Security-Policy': "default-src 'none'; sandbox" });
  res.send(Buffer.from(img.data));
}

export const imageUrl = (base: string, path: string, version: Date | number) => `${base.replace(/\/$/, '')}${path}?v=${+version}`;
