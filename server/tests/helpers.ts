import mongoose from 'mongoose';
import request from 'supertest';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, beforeEach } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDb, disconnectDb } from '../src/db/connect.js';
import * as models from '../src/db/models/index.js';
import { ingest } from '../src/services/ctftime/sync.js';
import { resetFreshnessCache } from '../src/services/events.js';

export const app = createApp();
export const api = () => request(app);
export const fixture = <T = unknown[]>(name: string): T => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));

export function useDb() {
  beforeAll(async () => {
    await connectDb(process.env.MONGODB_URI!);
    const ms = Object.values(models).filter((m) => typeof m === 'function' && 'syncIndexes' in m) as unknown as { init(): Promise<unknown> }[];
    await Promise.all(ms.map((m) => m.init()));
  });
  beforeEach(async () => { await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({}))); resetFreshnessCache(); });
  afterAll(async () => { await disconnectDb(); });
}

let n = 0;
export async function signup(over: Partial<{ email: string; username: string; password: string }> = {}) {
  n++;
  const body = { email: over.email ?? `user${n}-${Date.now()}@example.com`, username: over.username ?? `user_${n}_${Math.floor(Math.random() * 1e5)}`, password: over.password ?? 'correct-horse-battery' };
  const res = await api().post('/v1/auth/register').send(body);
  if (res.status !== 201) throw new Error('signup failed: ' + JSON.stringify(res.body));
  return { ...body, id: res.body.user.id as string, token: res.body.session.accessToken as string, refresh: res.body.session.refreshToken as string, auth: { Authorization: `Bearer ${res.body.session.accessToken}` } };
}
export async function makeRole(userId: string, role: 'moderator' | 'admin') { await models.User.updateOne({ _id: userId }, { role }); }

/** Seeds the DB with REAL recorded CTFtime responses via the production ingest path. */
export async function seedRealEvents() {
  const up = fixture('ctftime-upcoming'); const past = fixture('ctftime-past');
  await ingest([...up, ...past]);
  await models.SyncRun.create({ kind: 'manual', startedAt: new Date(), finishedAt: new Date(), ok: true });
}
