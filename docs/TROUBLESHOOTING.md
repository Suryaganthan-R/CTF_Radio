# Troubleshooting

- **App says "You're offline" on a real device**: `EXPO_PUBLIC_API_URL` must be reachable from the phone (LAN IP, not `localhost`); Android cleartext http needs a dev build or https.
- **API won't start, "Invalid environment"**: the zod message names the variable. Secrets must be ≥32 chars.
- **`db:init` fails with Unauthorized**: it needs `MONGODB_ADMIN_URI` (root), not the app URI.
- **Transactions fail ("replica set")**: Mongo isn't a replica set; run `rs.initiate()` (see MONGODB.md). Use `directConnection=true` for single-node admin URIs.
- **Events look old**: banner says "may be outdated" when the last successful sync is >3 h. Check Admin → Sync, or `npm run sync` and the CTFtime reachability.
- **No push**: see Settings → Notifications status text; simulators/Expo Go can't receive push.
- **Google sign-in unavailable**: expected in Expo Go; use a dev build with IDs configured.
- **Reset email "not configured"**: set `SMTP_URL`.
- **Jest fails on Reanimated/Gesture Handler**: keep `resolver: react-native-reanimated/jest/resolver` and `jest.setup.ts`.
