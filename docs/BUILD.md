# Building the mobile app

Prereqs: Node 22, an Expo account (free), `npm i -g eas-cli`, then `eas login`.

1. `cd mobile && cp .env.example .env` and set `EXPO_PUBLIC_API_URL` (https in production).
2. `eas init` → writes your real project id; replace `REPLACE_WITH_EAS_PROJECT_ID` in `app.json` and the Sentry placeholders (or remove the Sentry plugin if unused).
3. Set the Google iOS URL scheme in `app.json` (see GOOGLE_OAUTH.md).
4. **Android APK for testing**: `eas build -p android --profile preview` → install the APK.
5. **Android AAB for Play Store**: `eas build -p android --profile production`; upload to Play Console (internal testing first). Google Play requires a one-time developer fee paid to Google; CTF Radio itself charges nothing.
6. **iOS**: `eas build -p ios --profile production` (needs an Apple Developer membership), then `eas submit -p ios`.
7. Local alternative: `npx expo prebuild && cd android && ./gradlew assembleRelease` (needs Android SDK/JDK 17).
8. Dev client for Google sign-in/push: `eas build --profile development`, then `npx expo start --dev-client`.

Not verified in this repository: actual device/emulator builds (no Android SDK was available during development). Run `npx expo-doctor` before your first build.
