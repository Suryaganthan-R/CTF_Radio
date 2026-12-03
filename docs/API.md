# API reference

Base path `/v1`. JSON in/out. Auth: `Authorization: Bearer <access token>`. Errors: `{ "error": { "code", "message", "details?" } }`. Event responses include `sync: { lastSuccessAt, lastAttemptAt, lastError, stale }`. Also unversioned: `GET /health` (liveness), `GET /ready` (database).

| Method | Path | Access |
|---|---|---|
| GET | `/v1/admin/reports` | moderator or admin |
| POST | `/v1/admin/reports/:id/resolve` | moderator or admin |
| GET | `/v1/admin/health` | admin |
| GET | `/v1/admin/sync/runs` | admin |
| POST | `/v1/admin/sync/run` | admin |
| GET | `/v1/admin/users` | admin |
| PATCH | `/v1/admin/users/:id` | admin |
| GET | `/v1/admin/errors` | admin |
| GET | `/v1/admin/audit` | admin |
| GET | `/v1/admin/announcements` | admin |
| POST | `/v1/admin/announcements` | admin |
| PATCH | `/v1/admin/announcements/:id` | admin |
| DELETE | `/v1/admin/announcements/:id` | admin |
| POST | `/v1/auth/register` | public (returns `202 {verificationRequired}` when SMTP is configured, else `201` + session) |
| POST | `/v1/auth/verify-email` | public (`{email, code}`, 6-digit code, 5 attempts, 15 min) |
| POST | `/v1/auth/resend-verification` | public |
| POST | `/v1/auth/login` | public |
| POST | `/v1/auth/google` | public |
| POST | `/v1/auth/refresh` | public |
| POST | `/v1/auth/logout` | public |
| POST | `/v1/auth/logout-all` | signed-in* |
| POST | `/v1/auth/forgot-password` | public |
| POST | `/v1/auth/reset-password` | public |
| POST | `/v1/auth/change-password` | signed-in* |
| GET | `/v1/auth/sessions` | signed-in* |
| DELETE | `/v1/auth/sessions/:id` | signed-in* |
| POST | `/v1/auth/delete-account` | signed-in* |
| POST | `/v1/community/posts` | signed-in* |
| GET | `/v1/community/posts` | signed-in* |
| GET | `/v1/community/posts/:id` | signed-in* |
| DELETE | `/v1/community/posts/:id` | signed-in* |
| PUT | `/v1/community/posts/:id/like` | signed-in* |
| PUT | `/v1/community/writeups/:id/like` | signed-in* |
| DELETE | `/v1/community/posts/:id/like` | signed-in* |
| DELETE | `/v1/community/writeups/:id/like` | signed-in* |
| GET | `/v1/community/posts/:id/comments` | signed-in* |
| GET | `/v1/community/writeups/:id/comments` | signed-in* |
| POST | `/v1/community/posts/:id/comments` | signed-in* |
| POST | `/v1/community/writeups/:id/comments` | signed-in* |
| DELETE | `/v1/community/comments/:id` | signed-in* |
| POST | `/v1/writeups` | signed-in* |
| GET | `/v1/writeups` | signed-in* |
| GET | `/v1/writeups/:id` | signed-in* |
| PATCH | `/v1/writeups/:id` | signed-in* |
| DELETE | `/v1/writeups/:id` | signed-in* |
| PUT | `/v1/writeups/:id/bookmark` | signed-in* |
| DELETE | `/v1/writeups/:id/bookmark` | signed-in* |
| POST | `/v1/reports` | signed-in* |
| GET | `/v1/search` | signed-in* |
| GET | `/v1/events` | signed-in* |
| GET | `/v1/events/formats` | signed-in* |
| GET | `/v1/events/featured` | signed-in* |
| GET | `/v1/events/recommended` | signed-in* |
| GET | `/v1/events/calendar` | signed-in* |
| GET | `/v1/events/:id` | signed-in* |
| POST | `/v1/events/:id/bookmark` | signed-in* |
| DELETE | `/v1/events/:id/bookmark` | signed-in* |
| PUT | `/v1/events/:id/reminders` | signed-in* |
| PUT | `/v1/events/:id/participation` | signed-in* |
| DELETE | `/v1/events/:id/participation` | signed-in* |
| GET | `/v1/me` | signed-in* |
| PUT / DELETE | `/v1/me/avatar` | signed-in: raw image body upload / remove profile picture |
| GET | `/v1/users/:id/avatar` | public image |
| PATCH | `/v1/me` | signed-in* |
| PUT / DELETE | `/v1/me/avatar` | signed-in: raw image body upload / remove profile picture |
| GET | `/v1/users/:id/avatar` | public image |
| GET | `/v1/me/stats` | signed-in* |
| GET | `/v1/me/bookmarks/events` | signed-in* |
| GET | `/v1/me/bookmarks/writeups` | signed-in* |
| GET | `/v1/me/reminders` | signed-in* |
| GET | `/v1/me/participations` | signed-in* |
| PUT | `/v1/me/devices` | signed-in* |
| DELETE | `/v1/me/devices` | signed-in* |
| GET | `/v1/users` | signed-in* |
| GET | `/v1/users/:username` | signed-in* |
| GET | `/v1/notifications` | signed-in* |
| GET | `/v1/notifications/unread-count` | signed-in* |
| POST | `/v1/notifications/read-all` | signed-in* |
| POST | `/v1/notifications/:id/read` | signed-in* |
| GET | `/v1/announcements` | signed-in* |
| POST | `/v1/teams` | signed-in* |
| GET | `/v1/teams` | signed-in* |
| GET | `/v1/teams/mine` | signed-in* |
| GET | `/v1/teams/invitations` | signed-in* |
| GET | `/v1/teams/:id` | signed-in* |
| PATCH | `/v1/teams/:id` | signed-in* |
| DELETE | `/v1/teams/:id` | signed-in* |
| GET | `/v1/teams/:id/members` | signed-in* |
| POST | `/v1/teams/:id/join` | signed-in* |
| POST | `/v1/teams/:id/invitations/accept` | signed-in* |
| POST | `/v1/teams/:id/invitations/decline` | signed-in* |
| POST | `/v1/teams/:id/invite` | signed-in* |
| POST | `/v1/teams/:id/members/:userId/approve` | signed-in* |
| PATCH | `/v1/teams/:id/members/:userId` | signed-in* |
| DELETE | `/v1/teams/:id/members/:userId` | signed-in* |
| POST | `/v1/teams/:id/leave` | signed-in* |
| POST | `/v1/teams/:id/transfer` | signed-in* (owner only; makes a member the captain/owner) |
| GET / PUT / DELETE | `/v1/teams/:id/logo` | GET public; PUT raw `image/jpeg\|png\|webp` body (≤1 MB), DELETE: managers |
| GET | `/v1/teams/:id/results` | public: recorded CTF results |
| POST | `/v1/teams/:id/results` | managers: add a result (place, field size, score, rating points, solves, categories, players, notes) |
| PATCH / DELETE | `/v1/teams/:id/results/:rid` | managers |
| GET | `/v1/teams/:id/analytics` | public: summary, trend, timeline, per-year, per-category, player participation (team-reported) |
| POST | `/v1/recruitment` | signed-in* |
| GET | `/v1/recruitment` | signed-in* |
| POST | `/v1/recruitment/:id/close` | signed-in* |

\*Whether a read endpoint additionally allows anonymous access (`optionalAuth`) is defined per route in `server/src/routes/*.ts`; that source is authoritative. Admin routes are admin-only except reports moderation (moderator allowed).