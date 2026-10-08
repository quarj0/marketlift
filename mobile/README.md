# Marketlift for Android and iOS

Cross-platform **native Flutter application** connected to the existing Marketlift
Django API at `https://api.marketlift.com.br`. No duplicate backend is created.

## Quick start

Install the current stable Flutter SDK, Android SDK, and (for iOS) Xcode on macOS.
The platform-specific Android/iOS runner files are generated from your installed
Flutter SDK to avoid checking outdated native templates into the web repository:

```sh
cd mobile
flutter create . --platforms=android,ios --org br.com.marketlift --project-name marketlift_mobile
flutter pub get
flutter analyze
flutter test
flutter run --dart-define=MARKETLIFT_API_URL=https://api.marketlift.com.br
```

Use `flutter build appbundle --release` for a Play Store build after configuring
Android signing, and `flutter build ipa --release` **on macOS** after configuring
the Apple Developer team and iOS provisioning.

### What is implemented

- Material 3, compact product cards, responsive grid, dark/light/high text scale support.
- Brazilian currency (BRL), Portuguese and English settings, accessible navigation.
- Marketplace landing, search and filters, product details, multi-image gallery.
- Sign-in, registration, email verification, password reset, secure session storage.
- Saved listings, offer-to-chat, inbox, real-time messages with REST as source of truth.
- Selling dashboard, seller activation, listing publication with presigned image uploads,
  status updates and image validation.
- Profile and notification preferences, in-app notifications.
- Safe error, loading, empty and connectivity states; route deep links.

### Dependencies and release blockers

- **Do not submit to app stores yet.** Native iOS/Android runner generation,
  signing, physical-device QA, store privacy questionnaires, deep link association
  files, crash monitoring, screenshots and release builds remain necessary.
- Real **background mobile push** needs APNs/FCM project credentials and a backend
  device-token registration/sending channel. Marketlift's existing Web Push service
  cannot deliver native Android/iOS background push by itself.
- Payment checkouts should only be enabled after the relevant payment-provider
  and app-store compliance reviews. Never store payment-card information in app.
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
