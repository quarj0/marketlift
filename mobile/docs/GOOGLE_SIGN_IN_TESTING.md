# Google sign-in phone test

Native Google sign-in is implemented in source. It has not yet been deployed or
verified against the owner's real Google account on a phone.

## Backend preparation

Deploy the `marketlift-backend` native Google changes. Keep the existing Web client
ID and secret. Add this new setting to the selected API environment:

```env
GOOGLE_OAUTH_ANDROID_CLIENT_IDS=137095485655-h9fcdgm8ie58ja2cnjp0il6sl6jhohnp.apps.googleusercontent.com
```

The Web and Android OAuth clients must be in the same Google Cloud project. The
Android client must match the installed APK's package and signing SHA-1. Native
sign-in is disabled until the Web client ID and Android allowlist are configured.

Visit `https://<chosen-api-host>/api/v1/auth/google/native/`. It should return
`enabled: true` and the public Web/server client ID. No secret should be returned.
The app reads this public ID and passes it to Google's SDK as `serverClientId`.
No Android secret or `google-services.json` is needed for this implementation.

## Build and install

From `mobile/`, with Flutter, a full JDK and Android SDK available:

```sh
flutter pub get
bash scripts/configure_native.sh
flutter analyze --no-fatal-infos
flutter test
flutter build apk --debug \
  --dart-define=MARKETLIFT_API_URL=https://YOUR-STAGING-API \
  --dart-define=MARKETLIFT_WEBSOCKET_ORIGIN=https://YOUR-STAGING-FRONTEND
adb install -r build/app/outputs/flutter-apk/app-debug.apk
```

Use actual staging URLs trusted by the backend, or the deployed production URLs
for normal account use. The workspace's ignored `android/debug.keystore` is used
when present. If it is absent (e.g. a fresh checkout/CI), the developer's default
key is used instead and its SHA-1 needs separate Google Cloud registration.

Registered development identity:

- Package: `br.com.marketlift.marketlift_mobile`
- SHA-1: `10:2D:1A:6B:8C:32:9C:15:52:33:5B:EB:B7:54:3C:06:A5:63:B3:3C`

Keep this development key if you want builds to retain that fingerprint; it is
not committed or included in public artifacts. Later Play-distributed builds
need a separate OAuth client for the Play app-signing certificate.

## On the phone

Use an Android device with Google Play services and a Google account. If the
Google OAuth audience is in Testing, add that account to Test users in Google
Auth Platform first.

1. Open Sign in or Register → Continue with Google. Read the terms and continue.
2. Choose an account. Confirm the Marketlift Account page loads and the correct
   customer is signed in. Google credentials must never be entered in Marketlift.
3. Close/reopen the app; the Marketlift session should remain available.
4. Sign out, then sign in again. Confirm the same customer account is used.
5. Cancel the chooser: remain signed out with no success screen.
6. Where applicable, test a non-Gmail/non-Workspace email: the inbox code must
   complete before login. Verify that an existing unverified password account
   cannot be silently linked to Google.

The new button is hidden when the backend status endpoint is unavailable or
disabled. A chooser that closes after selection without login can indicate a
package/SHA-1/server-client mismatch reported by Credential Manager as cancellation.
A real phone test is still needed; mocked SDK/token tests cannot establish that
Google Cloud and the APK signing configuration match.

## Verification performed in this workspace

On 16 November 2026: 43 backend tests and 33 Flutter tests passed. Flutter analysis
has no errors or warnings (informational notices remain). The universal Android
debug APK built successfully and its package/signing certificate were verified
with Android SDK tools. The APK is at
`build/app/outputs/flutter-apk/app-debug.apk`; it uses the production API URL by
default. The native API changes have not been deployed by these local commands,
and a real Google account/device login has not been performed.
