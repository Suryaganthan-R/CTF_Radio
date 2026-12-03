# Push notifications (Expo Push Service)

1. `eas init` (project id) and build a **physical-device** dev/preview build; Expo Go and simulators can't receive remote push.
2. Android: create a Firebase project, add the Android app `app.ctfradio.mobile`, upload the FCM V1 service-account key via `eas credentials`. iOS: EAS manages APNs keys.
3. Optional: create an Expo access token, set `EXPO_ACCESS_TOKEN` on the server.
4. In the app: Settings → Notifications shows the real registration state (granted, denied, simulator, missing project id…).
5. The server sends tickets, later fetches receipts, and deletes tokens reported `DeviceNotRegistered`. Per-type preferences are honoured before sending.
