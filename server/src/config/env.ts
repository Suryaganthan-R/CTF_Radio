import 'dotenv/config';
import { z } from 'zod';

const bool = z.enum(['true', 'false']).transform((v) => v === 'true');
const list = z.string().default('').transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean));

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  PUBLIC_API_URL: z.string().default('http://localhost:4000'),
  MONGODB_URI: z.string().min(1),
  MONGODB_TEST_URI: z.string().optional(),
  MONGODB_ADMIN_URI: z.string().optional(),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  ACCESS_TTL_SECONDS: z.coerce.number().int().default(15 * 60),
  REFRESH_TTL_DAYS: z.coerce.number().int().default(30),
  CORS_ORIGINS: list,
  GOOGLE_CLIENT_IDS: list,
  // Email+password accounts are off by default: sign-in is Google-only. Set true to re-enable register/login/reset.
  PASSWORD_AUTH_ENABLED: bool.optional().transform((v) => v ?? false),
  SMTP_URL: z.string().optional().default(''),
  MAIL_FROM: z.string().default('CTF Radio <no-reply@localhost>'),
  EXPO_ACCESS_TOKEN: z.string().optional().default(''),
  SENTRY_DSN: z.string().optional().default(''),
  ADMIN_EMAILS: list,
  SYNC_ENABLED: bool.optional().transform((v) => v ?? true),
  CTFTIME_BASE_URL: z.string().default('https://ctftime.org/api/v1'),
  CTFTIME_USER_AGENT: z.string().default('CTFRadio/1.0 (+event-sync)'),
  LOG_LEVEL: z.string().default('info'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Fail fast with a readable message; never print values.
  const keys = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
  throw new Error(`Invalid environment configuration. Problem keys: ${keys}`);
}
export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';
