# Deploying the API

## Environment variables (`server/.env`)
| Var | Req | Purpose |
|---|---|---|
| `NODE_ENV` | ✔ | `production` |
| `PORT` | | default 4000 |
| `PUBLIC_API_URL` | ✔ | external https URL |
| `MONGODB_URI` | ✔ | least-privilege app user, replica set |
| `MONGODB_ADMIN_URI` | for init/migrate | root/dbOwner; not needed at runtime |
| `MONGODB_TEST_URI` | tests | separate DB, wiped by tests |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | ✔ | ≥32 chars, distinct (`openssl rand -base64 48`) |
| `CORS_ORIGINS` | | comma list; native apps don't need CORS, web builds do |
| `GOOGLE_CLIENT_IDS` | for Google | comma list of web/android/ios client IDs |
| `ADMIN_EMAILS` | yes | comma-separated Google emails that get the admin role at sign-in, e.g. `mistermanuniq@gmail.com` |
| `PASSWORD_AUTH_ENABLED` | no | default `false`: sign-in is Google-only. `true` re-enables email/password register, login and reset |
| `SMTP_URL`, `MAIL_FROM` | for sign-up email verification codes + password reset (without SMTP, new accounts are NOT email-verified) | e.g. `smtps://user:pass@smtp.example.com` |
| `EXPO_ACCESS_TOKEN` | optional | enhanced Expo push security |
| `SENTRY_DSN` | optional | server error reporting |
| `ADMIN_EMAILS` | | comma list auto-promoted to admin on register/login |
| `SYNC_ENABLED` | | default true; disable on secondary instances |

## Steps
1. Provision MongoDB ([MONGODB.md](MONGODB.md)).
2. `cd server && npm ci && npm run build && npm run db:init && npm run db:migrate`.
3. Run with systemd (`deploy/ctfradio-api.service`) or Docker (`docker build -t ctfradio-api server`).
4. Put nginx/Caddy in front with TLS; proxy to `127.0.0.1:4000`.
5. `npm run sync` once; the scheduler then syncs automatically (running events every 10 min, upcoming every 30 min at :07/:37, past events daily at 03:23; reminders every minute, push receipts every 15 min). Run **one** instance with `SYNC_ENABLED=true`.
6. Point the app at it: `EXPO_PUBLIC_API_URL=https://api.yourdomain` and rebuild the app.
7. Schedule backups.

## CTFtime etiquette
The client serializes requests with a ≥1.1 s gap, honours `Retry-After`, uses exponential backoff, and caches in MongoDB so app traffic never hits CTFtime directly.
