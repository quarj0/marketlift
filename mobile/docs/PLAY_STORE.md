# Android release handoff

Play Console registration, final application identity and upload signing are deliberately deferred at the owner's request. The current application ID is `br.com.marketlift.marketlift_mobile`; decide the final ID **before** the first Play upload. Changing it later creates a different app.

## Local development

Install Flutter, a full JDK (not a JRE) and the Android SDK. From `mobile/`:

```sh
bash scripts/configure_native.sh
flutter analyze --no-fatal-infos
flutter test
flutter build apk --debug
```

Android configuration is now versioned. The setup script can regenerate missing platforms and reapply manifest/signing/branding settings. `android/local.properties`, Gradle caches, keystores and signing passwords are ignored. Generated iOS files remain outside version control; iOS is not validated by this Android handoff.

## Signing later

Create or retrieve an upload key in your secure development/CI environment; never paste it into chat or commit it. Create an ignored `android/key.properties`:

```properties
storeFile=/absolute/path/to/upload-keystore.jks
storePassword=YOUR_SECRET
keyAlias=upload
keyPassword=YOUR_SECRET
```

Use the existing key for an existing application. Back it up securely. Enable Play App Signing and keep upload-key and app-signing certificate fingerprints distinct.

Run:

```sh
bash scripts/build_release.sh --build-name=1.0.0 --build-number=1
```

The script requires HTTPS endpoints and signing configuration, runs analysis/tests and builds `build/app/outputs/bundle/release/app-release.aab`. The Gradle release configuration never falls back to a debug certificate. The upload build number must increase for every subsequent upload.

Verify the AAB signature, application ID, version, target API, merged permissions and native-library/page-size compatibility using the actual release bundle and Play Console checks. Do not infer these from source files or a debug build.

## Domain links

Android manifest link handling must be tested with the final application ID. Publish `https://marketlift.com.br/.well-known/assetlinks.json` with `delegate_permission/common.handle_all_urls`, the final package name and the **Play app-signing** SHA-256 fingerprint. Use a separate development association if needed; never publish a placeholder certificate. Test listing/seller/password-reset links on an installed release before approval.

## Console and product checks

Use `WEBSITE_PARITY.md` for known functional limits. Complete device/staging testing first. Prepare the listing, screenshots, feature graphic, support details, content rating, ads/target audience declarations, app-access reviewer instructions, Data Safety and the privacy/deletion URLs from actual collection and retention practices. Provide working review credentials through Play Console's app-access flow, not a public repository.

Review account-deletion retention with the published policy. Location is requested only for foreground Nearby search; photos are chosen through the platform picker; session/preferences use OS-backed secure storage. The app has no native background push or silently enabled analytics collection. Payments/identity/media/support processing must be accurately reflected in your disclosures.

Seller plans/promotions need their own Google Play billing review before native purchase controls are added. Physical-goods checkout is separate.

Upload first to an internal test track, run pre-launch checks and fulfill any account-specific closed-testing requirement shown by Play Console. Production submission and a signed AAB are not part of this unsigned development handoff.

## Local Google sign-in development certificate

On 16 November 2026, an ignored development certificate was created at
`android/debug.keystore`. Debug builds use this certificate when the file exists;
other developers and CI keep their own default debug certificates. This file is
not committed and is not a production upload/signing key.

For this workspace's debug builds, register an Android OAuth client with:

- Package: `br.com.marketlift.marketlift_mobile`
- SHA-1: `10:2D:1A:6B:8C:32:9C:15:52:33:5B:EB:B7:54:3C:06:A5:63:B3:3C`

Keep the development keystore if you want to reuse this fingerprint. A build
signed by another development key needs its own Android OAuth client fingerprint.
Production requires the Play app-signing certificate fingerprint, registered
separately when Play App Signing is configured. Native Google sign-in integration
still needs implementation; registering the client alone does not enable it.
