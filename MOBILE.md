# Proptriz Android & iOS apps

The apps are [Capacitor](https://capacitorjs.com) shells around a static export
of this Next.js app. App id / bundle id: **`com.proptriz.app`** (it can't change
after the first store release).

## How it fits together

| | Web | App |
|---|---|---|
| Build | `npm run build` | `npm run build:mobile` → `out/` → `npx cap sync` |
| Record pages | `/property/details/:id` (server-rendered, SEO) | `/property/details?id=` (static) |
| API | `/api/v1` rewrite or `NEXT_PUBLIC_API_URL` | `NEXT_PUBLIC_API_URL`, full https URL |
| Session | httpOnly cookie | JWT in Capacitor Preferences, sent as Bearer |
| Google sign-in | Google web button | native (Credential Manager / GoogleSignIn) |
| Apple sign-in | – | native, iOS only |
| Pi sign-in | `Pi.authenticate` in Pi Browser | Pi Sign-in (OAuth) in the system browser |
| Payments | Pi payments | hidden (`paymentsAvailable` in `src/config/payment.ts`) |
| Push | Firebase web push | native, through Firebase (Android and iPhone) |

- `NEXT_PUBLIC_APP_TARGET=mobile` switches the build: `next.config.mjs` uses
  `output: "export"` and leaves out web-only files named `*.web.tsx` / `*.web.ts`
  (the `[id]` routes, the sitemap, the push service worker).
- Links to one record go through `src/lib/routes.ts`, which picks the right form.
- App-only code checks `isNativeApp()` from `src/lib/platform.ts`.
- Sign-in for the app lives in `src/lib/nativeAuth.ts`.
- Capacitor serves the root `index.html` for unknown paths, so a cold start on a
  deep path renders home first; `useNativeDeepRouteFix` (home page) then routes on.

## Builds (GitHub Actions)

`.github/workflows/mobile.yml` runs on pushes to `dev`, `main`, `ft-mobile-**`,
PRs into `dev`/`main`, and by hand (Actions → Proptriz Mobile → Run workflow).

- **Android:** debug APK every run. Signed release `.aab` (for Google Play) when
  the keystore secrets are set.
- **iOS:** simulator build plus an unsigned release archive every run. Tick
  **Upload the iPhone app to TestFlight** when running by hand to sign and upload it.

Download the builds from the run's **Artifacts**. The debug APK installs on any
Android phone (allow "install unknown apps").

### Repository variables (Settings → Secrets and variables → Actions → Variables)

| Variable | Value |
|---|---|
| `MOBILE_API_URL` | full backend URL, e.g. `https://api.proptriz.com/api/v1` |
| `NEXT_PUBLIC_SITE_URL` | `https://proptriz.com` |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Google **web** client ID (Android uses it too) |
| `NEXT_PUBLIC_GOOGLE_IOS_CLIENT_ID` | Google **iOS** client ID |
| `NEXT_PUBLIC_PI_SIGNIN_CLIENT_ID` | Pi Sign-in client ID (empty hides Pi sign-in in the app) |
| `GOOGLE_SERVICES_JSON` | Android push: contents of `google-services.json` |
| `GOOGLE_SERVICE_INFO_PLIST` | iPhone push: contents of `GoogleService-Info.plist` |
| `APPLE_TEAM_ID` | Apple Developer team ID (10 characters) |

### Secret for Google sign-in in the debug APK

Each CI run otherwise signs the debug APK with a new key, whose SHA-1 Google
doesn't know. Make one debug key, register its SHA-1, and store it as
`ANDROID_DEBUG_KEYSTORE_BASE64`:

```
keytool -genkeypair -v -keystore debug.keystore -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US"
keytool -list -v -keystore debug.keystore -storepass android
```

CI decodes it, prints its SHA-1 in the "Use the shared debug keystore" step,
signs with it through `ANDROID_DEBUG_KEYSTORE_PATH`, and writes the APK's
SHA-1 to the run summary. Both must match the Android OAuth client.

### Secrets for the signed Android release

Create an upload keystore once and keep it safe; losing it blocks updates
(unless Play App Signing resets it):

```
keytool -genkeypair -v -keystore proptriz-upload.keystore -alias proptriz -keyalg RSA -keysize 2048 -validity 10000
```

Then set `ANDROID_KEYSTORE_BASE64` (the file, base64-encoded),
`ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.

## One-time setup outside the code

### Backend (proptriz-backend)
- `GOOGLE_CLIENT_ID`: comma-separated list, web client ID **first**, then the iOS client ID.
- `APPLE_CLIENT_ID`: `com.proptriz.app`.
- CORS: the app origins `https://localhost` (Android) and `capacitor://localhost`
  (iOS) are always allowed.

### Google Cloud console (same project as the web client ID)
- **Android** OAuth client: package `com.proptriz.app` plus the SHA-1 of every
  signing key: the shared debug key (above), your upload key, and the Play App
  Signing key (Play Console → Setup → App signing).
- **iOS** OAuth client: bundle ID `com.proptriz.app`. Its ID goes in
  `NEXT_PUBLIC_GOOGLE_IOS_CLIENT_ID` and in the backend's `GOOGLE_CLIENT_ID`.

### Pi Developer Portal
- Your app → **Pi Sign-in** → enable, copy the client ID to `NEXT_PUBLIC_PI_SIGNIN_CLIENT_ID`.
- Redirect URI: `https://proptriz.com/signin/pi-callback` (your verified domain, no trailing slash).
- The web page at that URL hands the token to the app through the
  `com.proptriz.app://` scheme. If the browser doesn't switch back by itself,
  the page shows an **Open the Proptriz app** button.
- To check: a Pi account that signs in on the web and in the app should be the
  same Proptriz user (same Pi `uid`).

### Firebase (push notifications)
- Use the Firebase project the backend sends from (`FIREBASE_PROJECT_ID`; the
  site's `NEXT_PUBLIC_FIREBASE_PROJECT_ID`). A token from another project can't
  be sent to.
- Project settings → **Add app** → Android, package `com.proptriz.app`.
  Download `google-services.json` and paste its whole contents into the
  repository variable `GOOGLE_SERVICES_JSON`. CI writes it to
  `android/app/google-services.json` (git-ignored) and builds with
  `NEXT_PUBLIC_NATIVE_PUSH=1`; without it the app keeps push off.
- The Android app registers its token with `platform: "android"`. The backend adds an
  `android.notification` block (channel `proptriz_alerts`) to every message so
  Android shows alerts while the app is closed; browsers ignore that block.
- **iPhone:** Add app → Apple, bundle ID `com.proptriz.app`. Paste the contents of
  `GoogleService-Info.plist` into the variable `GOOGLE_SERVICE_INFO_PLIST`.
  Then Project settings → Cloud Messaging → upload the APNs key (below).
  Push can only be tested on a real iPhone, not the simulator.

### Apple (needs an Apple Developer account, $99/year)
1. developer.apple.com → Identifiers → register App ID `com.proptriz.app` with
   **Sign in with Apple** and **Push Notifications** on.
2. Keys → new key with **Apple Push Notifications service (APNs)** (Sandbox &
   Production). Download the `.p8` (only once), and upload it to Firebase with its
   Key ID and the Team ID.
3. App Store Connect → Apps → new iOS app with that bundle ID.
4. App Store Connect → Users and Access → Integrations → App Store Connect API →
   new **team** key with the **Admin** role (needed for cloud signing). Store it as the
   secrets `ASC_KEY_ID`, `ASC_ISSUER_ID` and `ASC_API_KEY_P8` (the `.p8` file's text).
5. Run the workflow with the TestFlight box ticked. No certificate or profile to
   create: Apple keeps the certificate and Xcode fetches the profile.

The Firebase iOS SDK stays on 12.x: 13.x clashes with the Google Sign-In version the
social login plugin uses (`gtm-session-fetcher` 3.x).

The app is iPhone-only (`TARGETED_DEVICE_FAMILY = 1`); iPads run it in iPhone mode.
The data it collects is declared in `ios/App/App/PrivacyInfo.xcprivacy`; keep that and
the App Privacy answers in App Store Connect the same.

### Google Play ($25 one-time)
- Create the app `com.proptriz.app`, upload the first signed `.aab` by hand, then
  turn on Play App Signing.

## Working locally (optional)

Android needs Android Studio (JDK 21, SDK 36); iOS needs a Mac with Xcode.

```
npm run cap:sync        # build:mobile + copy into android/ and ios/
npm run cap:android     # open in Android Studio
npm run cap:ios         # open in Xcode (macOS)
```

Icons and splash screens come from `assets/logo.png`
(`npx capacitor-assets generate`). Use a 1024×1024 logo for best results.
