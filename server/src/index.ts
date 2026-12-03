import * as Sentry from '@sentry/node';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { connectDb, disconnectDb } from './db/connect.js';
import { createApp } from './app.js';
import { startScheduler } from './jobs/scheduler.js';
import * as models from './db/models/index.js';

if (env.SENTRY_DSN) Sentry.init({ dsn: env.SENTRY_DSN, environment: env.NODE_ENV });

async function main() {
  await connectDb(env.MONGODB_URI);
  await Promise.all(Object.values(models).filter((m): m is import('mongoose').Model<any> => typeof m === 'function' && 'syncIndexes' in m).map((m) => m.init()));
  const app = createApp();
  const server = app.listen(env.PORT, () => logger.info({ port: env.PORT }, 'api listening'));
  const stop = startScheduler({ sync: env.SYNC_ENABLED });
  const shutdown = async (sig: string) => {
    logger.info({ sig }, 'shutting down');
    stop();
    server.close(async () => { await disconnectDb(); process.exit(0); });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}
process.on('unhandledRejection', (e) => { logger.error({ err: String(e) }, 'unhandledRejection'); if (env.SENTRY_DSN) Sentry.captureException(e); });
main().catch((e) => { logger.fatal({ err: String(e) }, 'fatal startup error'); process.exit(1); });
