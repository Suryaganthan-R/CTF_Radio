# Google sign-in

1. Google Cloud Console → APIs & Services → OAuth consent screen (External), then Credentials.
2. Create client IDs: **Web** (used as `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` and verifying audience), **Android** (package `app.ctfradio.mobile` + your signing SHA-1 from `eas credentials`), **iOS** (bundle `app.ctfradio.mobile`).
3. Server: `GOOGLE_CLIENT_IDS=<web>,<android>,<ios>`.
4. App: set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`; put the iOS reversed client ID in `app.json` (`iosUrlScheme`).
5. Needs a dev/production build (native module). In Expo Go the button explains that it's unavailable; email/password still works.
