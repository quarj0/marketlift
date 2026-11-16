# Marketlift for Android and iOS

Cross-platform **native Flutter application** connected to the existing Marketlift
Django API at `https://api.marketlift.com.br`. No duplicate backend is created.

## Android functionality and release review

See [WEBSITE_PARITY.md](docs/WEBSITE_PARITY.md) for the website comparison, implemented native flows, verification and remaining gaps. See [PLAY_STORE.md](docs/PLAY_STORE.md) for the signing/build handoff. Play Console setup and signing are intentionally deferred; this is not a certified production release.

## Local QA handoff

See [docs/LOCAL_TESTING.md](docs/LOCAL_TESTING.md) for Android/iOS
prerequisites, the 30-case manual test matrix, staged test-account setup,
privacy safeguards and known blockers. On Ubuntu, run:

```bash
cd mobile
bash scripts/local_verify.sh
adb install -r build/app/outputs/flutter-apk/app-debug.apk
```

The script reports public backend health (HTTP 404 is a warning, not a build blocker), generates Android/iOS runners,
runs Flutter analysis and unit tests, then builds a **debug APK**. Override
`MARKETLIFT_API_URL` and `MARKETLIFT_WEBSOCKET_ORIGIN` for staging, rather
than changing source code. An APK passing CI is not a substitute for device QA.

## Quick start

Install the current stable Flutter SDK, Android SDK, and (for iOS) Xcode on macOS.
The Android runner and release-signing configuration are versioned. The setup
script generates missing platform files, reapplies native configuration and builds
brand icons; iOS remains generated from your installed Flutter SDK:

```sh
cd mobile
bash scripts/configure_native.sh
flutter analyze
flutter test
flutter run --dart-define=MARKETLIFT_API_URL=https://api.marketlift.com.br --dart-define=MARKETLIFT_WEBSOCKET_ORIGIN=https://marketlift.com.br
```

Use `flutter build appbundle --release` for a Play Store build after configuring
Android signing, and `flutter build ipa --release` **on macOS** after configuring
the Apple Developer team and iOS provisioning.

### Android manifest and build warnings

The generated `android/app/src/main/AndroidManifest.xml` is created by
`bash scripts/configure_native.sh`. This script declares
`android.permission.INTERNET`, `ACCESS_COARSE_LOCATION`,
`ACCESS_FINE_LOCATION` (foreground-only Nearby search), with
no notification permission (native background push is not yet available). **After pulling changes, rerun the
script before rebuilding**; a previously generated local `android/` directory
will not update its manifest automatically.

These manifest declarations do not grant runtime permission. Geolocator requests
foreground location only when the user chooses Nearby. Native background push
delivery is **not** implemented yet. In-app/realtime notifications are available; the app does not request an unused background-notification permission. Do not claim Android notifications are active until those flows exist.

To inspect generated manifest declarations:

```bash
grep -o 'android.permission.[A-Z_]*' android/app/src/main/AndroidManifest.xml | sort -u
```

The Java `System.load` native-access warning from Gradle and Flutter's
`package_info_plus` Kotlin Gradle Plugin deprecation warning are not build
errors by themselves. Do not change `android.builtInKotlin` or remove plugin
code simply to hide the warnings. Before a future AGP/Flutter upgrade, update
any plugins that still apply KGP to releases supporting built-in Kotlin:
[Flutter's migration guide](https://docs.flutter.dev/release/breaking-changes/migrate-to-built-in-kotlin).

The mobile WebSocket client supplies an `Origin` header because Django Channels
validates it even for native clients. Set `MARKETLIFT_WEBSOCKET_ORIGIN` to an
**exact origin permitted by the backend's**
`MARKETLIFT_WEBSOCKET_ALLOWED_ORIGINS` (typically the marketplace frontend
origin). The session cookie still provides authentication; `Origin` alone
does not authenticate a client.

Discovery and search category selections are loaded from the live backend
category catalog rather than shipping a fixed mobile catalog.

### What is implemented

- Material 3, compact product cards, responsive grid, dark/light/high text scale support.
- Brazilian currency (BRL), Portuguese and English settings, accessible navigation.
- Marketplace landing, search and filters, product details, multi-image gallery.
- Sign-in, registration, email verification, password-reset request, secure session storage.
- Saved listings, offer-to-chat, inbox, real-time messages with REST as source of truth.
- Selling dashboard, seller activation, listing publication with presigned image uploads,
  status updates, live category/subcategory schemas, dependent attributes and image validation.
- Brazil location lookup for all states and city-level search, opt-in nearby GPS/radius search
  (foreground location permission only, not stored as a profile setting).
- Seller CPF verification submission and current backend review status; availability
  depends on the identity-verification flag/provider configuration.
- Eligible-listing Stripe-hosted checkout for Pix or card using server price quotes,
  idempotent order creation, required delivery address and external HTTPS payment links.
  **Payment settlement is not confirmed inside the app**; the backend webhook is authoritative.
- Buyer and seller order history, delivery receipt confirmation, profile and email notification preferences, in-app notifications.
- Safe error, loading, empty and connectivity states; route deep links.

### Dependencies and release blockers

- **Do not submit to app stores yet.** The owner has deferred Play Console registration and signing. Review `docs/WEBSITE_PARITY.md` for the remaining functional and device-test gates. Native Android/iOS runners are generated by
  `scripts/configure_native.sh` and branded launcher icons are produced from the
  existing Marketlift artwork. Store signing, physical-device QA, privacy
  questionnaires, deep link association files, crash monitoring, screenshots
  and release builds remain necessary.
- Real **background mobile push** needs APNs/FCM project credentials and a backend
  device-token registration/sending channel. Marketlift's existing Web Push service
  cannot deliver native Android/iOS background push by itself.
- Live payment completion requires an active Stripe account and verified seller,
  complete webhooks, sandbox integration tests, and app-store compliance review. Never store payment-card information in app.
- The existing platform uses a CSRF-protected Django session; the native client
  uses encrypted OS keystore/keychain storage for its session cookie. API hostname
  must match the production environment, and self-signed development certificates
  are not allowed in production.
- Backend API permissions, seller verification and moderation rules remain server
  enforced. See `lib/data/marketlift_repository.dart` for contract mapping.

## Structure

`lib/core` networking/session security; `lib/data` backend mapping;
`lib/models` typed models; `lib/design` theme + shared components;
`lib/screens` independent feature screens and navigation.
