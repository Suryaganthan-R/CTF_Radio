# Security overview

- **Secrets**: only in `server/.env`, `infra/.env` (both gitignored). The app bundle contains only public values (`EXPO_PUBLIC_*`: API URL, Google *web* client ID, optional Sentry/PostHog keys). The app never receives DB URIs, JWT secrets, SMTP or Expo tokens.
- **Passwords**: scrypt with per-user salt; constant-time compare. Minimum length 10.
- **Tokens**: 15-minute HS256 access JWT; opaque 256-bit refresh tokens stored **hashed**, rotated on every use, grouped in families; reuse of a rotated token revokes the whole family. Password change/reset/delete revokes all sessions. Role and status are re-read from the DB on every request, so demotion/suspension is immediate.
- **Mobile storage**: tokens in SecureStore (Keychain/Keystore), never AsyncStorage. The persisted offline cache is an allow-list (events, featured, recommended, calendar, saved, own profile, announcements); everything else stays in memory only.
- **Google**: ID tokens verified server-side (audience = configured client IDs, email must be verified).
- **Input**: every route validates with strict zod schemas (unknown keys rejected); `$`-operator keys are rejected to block NoSQL injection; search strings are regex-escaped; 64 KB body limit.
- **Transport/headers**: helmet, CORS allow-list, per-route rate limits (240/min global; 20 per 15 min on auth; 30/min on writes; 5/hour on the strictest endpoints such as password reset). Run behind TLS (nginx/Caddy); set `trust proxy` correctly.
- **RBAC**: `user` / `moderator` / `admin`, enforced in middleware (`requireRole`) on the server; UI hiding is cosmetic only. Admin actions are written to an audit log (TTL 1 year).
- **Content**: Markdown renders without raw HTML; remote images are shown as links; only http(s) links open. Users can report content; moderators can hide it.
- **Privacy**: account deletion removes profile, tokens, bookmarks, reminders, posts, comments, writeups and memberships in one transaction. Analytics are opt-in via env keys.
- **Logging**: unhandled errors stored with request id (no bodies/tokens); 30-day TTL.
- **Dependencies**: `npm run audit` in `server/`; see `mobile` `npm audit` for transitive Expo/RN advisories — review before each release.

Report vulnerabilities privately to the maintainers rather than opening a public issue.
