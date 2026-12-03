# CTF Radio — *Tune In. Compete. Conquer.*

A free, ad-free CTF discovery and community app (Android first, iOS from the same codebase).
Real competitions come from [CTFtime.org](https://ctftime.org), synced by our backend into a
**self-hosted MongoDB** (not Atlas). The mobile app only ever talks to the API.

```
mobile/   Expo + React Native + TypeScript (Expo Router, NativeWind, Reanimated, Zustand, TanStack Query)
server/   Node + Express + TypeScript + Mongoose (JWT + Google sign-in, CTFtime sync, push, admin/RBAC)
infra/    docker-compose for MongoDB 7 (single-node replica set, auth + keyfile, loopback only)
scripts/  mongo-backup.sh / mongo-restore.sh
deploy/   systemd unit;  server/Dockerfile;  mobile/eas.json
docs/     MONGODB, API, SECURITY, DEPLOYMENT, BUILD (APK/AAB/iOS), PUSH, GOOGLE_OAUTH, TROUBLESHOOTING
```

## Quick start (development)

```bash
# 1. MongoDB (Docker). Creates a replica set and a least-privilege app user.
cp infra/.env.example infra/.env        # then set strong passwords
docker compose -f infra/docker-compose.yml --env-file infra/.env up -d

# 2. API
cd server && cp .env.example .env       # fill MONGODB_URI, MONGODB_ADMIN_URI, JWT secrets (openssl rand -base64 48)
npm ci
npm run db:init && npm run db:migrate   # collections, $jsonSchema validators, indexes (uses the admin URI)
npm run sync                            # first CTFtime import
npm run dev                             # http://localhost:4000

# 3. App
cd ../mobile && cp .env.example .env    # EXPO_PUBLIC_API_URL=http://<your-LAN-IP>:4000
npm ci && npx expo start                # Expo Go for most screens; dev build for Google sign-in/push
```

Add your email to `ADMIN_EMAILS` to become admin on first registration.

## Tests

```bash
cd server && npm test        # vitest against a real MongoDB test database (MONGODB_TEST_URI)
cd mobile && npm test        # jest-expo: API client, time/level utils, highlighter, UI states
npx tsc --noEmit             # in either package
```

## What is real, and what needs your credentials

| Area | Status |
|---|---|
| CTFtime sync, events API, search/filters, bookmarks, reminders | Implemented, tested against recorded real CTFtime payloads and a live sync |
| Auth (email/password, JWT + rotating refresh, reset, delete) | Implemented and tested |
| Google sign-in | Implemented; **needs** your OAuth client IDs ([docs/GOOGLE_OAUTH.md](docs/GOOGLE_OAUTH.md)) and a dev build |
| Sign-up email verification (6-digit code) and password-reset email | Implemented; **needs** `SMTP_URL`. Without it, sign-ups skip verification (logged as a warning) and reset says so honestly |
| Push notifications | Implemented (Expo push, receipts, token cleanup); **needs** an EAS project + physical-device build ([docs/PUSH.md](docs/PUSH.md)) |
| Sentry / PostHog | Opt-in; off unless keys are set |
| Android/iOS binaries | Config provided ([docs/BUILD.md](docs/BUILD.md)); not built in this repo's CI |

Data honesty rules baked in: cached data is flagged stale after 3 h and shown as such; unrated events
show "Unrated", never 0; participation is labelled *user-reported*; the activity level is derived only from
verified in-app actions and is not a skill rating. CTF Radio does not invent CTFtime rankings.

Event data © CTFtime.org, used via its public API with request spacing and attribution.
