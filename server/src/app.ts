import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import mongoose from 'mongoose';
import { env, isProd } from './config/env.js';
import { requestId, globalLimiter, noSqlGuard, errorHandler } from './middleware/security.js';
import { auth } from './routes/auth.js';
import { me, users, notifications, announcements } from './routes/me.js';
import { events } from './routes/events.js';
import { teams, recruitment } from './routes/teams.js';
import { community, writeups, reports, search } from './routes/community.js';
import { admin } from './routes/admin.js';
import { syncStatus } from './services/ctftime/sync.js';
import { logger } from './lib/logger.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', isProd ? 1 : false);
  app.use(requestId);
  app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } }, crossOriginResourcePolicy: { policy: 'same-site' }, hsts: isProd }));
  // Native apps send no Origin header; CORS only matters for browser clients, so it is allow-list only.
  app.use(cors({ origin: env.CORS_ORIGINS.length ? env.CORS_ORIGINS : false, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], maxAge: 600 }));
  app.use((req, _res, next) => { logger.debug({ method: req.method, url: req.path }, 'req'); next(); });
  app.use(express.json({ limit: '64kb' }));
  app.use(noSqlGuard);
  app.use(globalLimiter);

  // Health: liveness is cheap; readiness verifies the DB and reports data freshness honestly.
  app.get('/health', (_req, res) => res.json({ ok: true }));
  app.get('/ready', async (_req, res) => {
    const dbOk = mongoose.connection.readyState === 1 && (await mongoose.connection.db!.admin().ping().then(() => true).catch(() => false));
    const sync = dbOk ? await syncStatus() : null;
    res.status(dbOk ? 200 : 503).json({ ok: dbOk, database: dbOk, sync });
  });

  const v1 = express.Router();
  v1.use('/auth', auth);
  v1.use('/me', me);
  v1.use('/users', users);
  v1.use('/notifications', notifications);
  v1.use('/announcements', announcements);
  v1.use('/events', events);
  v1.use('/teams', teams);
  v1.use('/recruitment', recruitment);
  v1.use('/community', community);
  v1.use('/writeups', writeups);
  v1.use('/reports', reports);
  v1.use('/search', search);
  v1.use('/admin', admin);
  app.use('/v1', v1);

  app.use((_req, res) => res.status(404).json({ error: { code: 'not_found', message: 'Route not found' } }));
  app.use(errorHandler);
  return app;
}
