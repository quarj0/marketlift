# Android functionality review — 13 November 2026

Compared the native Flutter client with the customer and seller routes and service contracts in this repository, and with the Django schema in `marketlift-backend`. Admin-site features are staff-only and are not included in the customer app.

## Implemented in this change

| Website capability | Native Android implementation |
| --- | --- |
| Profile, avatar and account security | Edit profile/avatar; change password; request permanent account and personal-data deletion, with explicit confirmation and current password |
| Legal/help access | Public help/privacy/terms/safety links for guests and registered users; readable terms before registration |
| Customer support | Paginated ticket list, creation, message history, pagination and replies |
| User-generated content moderation | Listing/seller/user/message reports using backend reason codes; block/unblock conversation participants |
| Public seller pages | Seller details, listing list, reviews and following |
| Reviews | Write seller reviews; view/delete own reviews; seller replies |
| Seller profile/preferences | Native store profile editor and individual server-backed preference updates |
| Edit listing | Load an owned listing, edit category/content/location/attributes, keep existing images unless replacement photos are chosen |
| Online sales | Stock, fulfillment methods, package dimensions and checkout enablement; backend policy remains authoritative |
| Orders | Existing buyer/seller history plus payment refresh/resume, disputes, processing, shipment tracking updates and delivery PIN display |
| Seller payments | Wallet balances, Stripe-hosted payout onboarding and confirmed payout request |
| Identity verification | Explicit consent and country identity fields; hosted payment identity verification with refresh on app resume |
| Search alerts | Save current search, view saved searches, replay supported criteria, toggle alerts and delete |
| Markets | Fetch enabled countries from the backend, preserve selection/language, use country-specific registration/search and listing currency, verified geocoder location selection for non-Brazil markets |
| Checkout | Server currency, hosted payment URL allowlist, disabled editing while submitting, duplicate-dialog prevention and attempt idempotency |
| Android release foundation | Versioned Android runner, branded icons, HTTPS-only traffic, private-data backup disabled, no unused notification permission, release signing that fails closed, release-build script |

The live public capabilities response during this review enabled **Brazil only**, with **card payments** and Stripe. Other countries are offered only if enabled by the backend; their live flows have not been exercised. Browser and native sessions are separate; hosted providers do not receive the native session cookie.

## Verification evidence and limits

- Flutter analyzer: no errors or warnings; informational lints/deprecation notices remain with the installed SDK.
- Full application Dart debug bundle: compiled successfully with the local Android SDK.
- Native setup idempotency and unsigned-release rejection: passed.
- Flutter tests: 21 passing after account, form and payment-link regressions were added.
- GraphQL contract review: 67 composed documents (including runtime operation alternatives) validated against the local backend schema, without executing production mutations.
- Physical-device, two-account staging, payment settlement, identity-provider callbacks and accessibility acceptance tests are **not verified** by these checks. Follow `LOCAL_TESTING.md` and extend it with the cases below.
- APK packaging was attempted with a full local JDK and Android SDK. It is currently blocked by HTTP 503 responses for Kotlin build-tool artifacts from the dependency repositories; no signed release artifact is claimed. A successful Dart bundle or debug APK is not a signed Play Store app bundle.

## Remaining parity and release gates

Do not interpret this change as a claim of complete website parity or Play Store approval.

1. **Google sign-in:** native Android SDK and backend token-exchange support were added on 16 November 2026. Backend deployment, the Android-client allowlist setting, a signed APK matching the registered SHA-1 and a real-device acceptance test are still required. See `GOOGLE_SIGN_IN_TESTING.md`.
2. **Background notifications:** FCM registration, permission request, token rotation, backend delivery and Firebase project configuration are not implemented. In-app/realtime notifications remain available. The unused Android notification permission has been removed.
3. **Digital seller plans and listing promotions:** purchases are not exposed in this Android app. A Google Play billing/policy decision and implementation are required before adding purchases of in-app digital benefits; website Stripe checkout must not simply be copied into Android for those purchases.
4. **Still outside this Android app:** background phone alerts need a Firebase project and backend delivery. Buying a seller plan inside the app needs Google Play Billing products; the app shows the current plan but does not send the user through the website’s Stripe checkout. Listing restore is not a customer action in the backend. Activity download, recoverable account closure, deactivation, chat archive and support image attachments now use the existing backend APIs.
5. **Integration acceptance:** run the staging/device matrix, including checkout timeout/retry, payment webhook completion, identity return, seller onboarding, refunds/disputes, blocked-account behavior and retention/deletion. Backend rejection must remain visible; schema validity alone is not runtime acceptance.
6. **Play setup deferred by owner:** final application ID, upload key, Play App Signing, production signing certificate/domain association, current target API/native-library compatibility, Play Console declarations and listing assets, internal/closed testing eligibility and signed AAB verification.
7. **Operations:** configure production crash monitoring and validate published privacy/deletion links and support contact against the actual data practices. No crash analytics SDK was silently added.

## Added manual acceptance cases

- As a guest, open Preferences, switch language, read privacy/terms and register only after accepting them.
- Submit an invalid deletion confirmation: no request. Submit correct confirmation and password on staging: server records erasure request and the app signs out. Test a rejected password and retention explanation.
- Report each supported target; block, resume/restart, confirm persisted state, unblock. Verify the other account cannot send across a block.
- Create/reply to support tickets, read >50 messages and >25 tickets; confirm only the correct account sees them.
- Edit an owned listing with unchanged images; verify image IDs persist. Change category and validate required attributes. Replace photos and verify media limits.
- Configure stock/fulfillment/package dimensions and check the buyer quote reflects the saved settings.
- Background and resume during hosted verification/Stripe onboarding; refresh from the server, never infer success from an external page closing.
- Rapidly tap checkout while quote/confirmation is pending, induce a timeout, and retry unchanged details. Confirm one order/charge and resume via order history.
- Save/replay a text, category, city and nearby search; toggle alerts; delete a saved search. Reopen under another account and verify isolation.
- Receive an old saved-listing response after switching accounts; verify it cannot populate the new account.

## Native Google update — 16 November 2026

- Native Google integration added to Android sign-in and registration; the API
  verifies the ID token before issuing the standard Marketlift session.
- 43 backend tests pass, including native signed-token tests and browser OAuth
  regressions; 33 Flutter tests pass, including cancellation, consent, pending
  inbox verification and prevention of competing password/Google exchanges.
- Full Android debug APK built successfully after the new integration. The
  package is `br.com.marketlift.marketlift_mobile`, minimum SDK 24, target SDK 36.
  APK signature verification confirms the registered development SHA-1:
  `10:2D:1A:6B:8C:32:9C:15:52:33:5B:EB:B7:54:3C:06:A5:63:B3:3C`.
- The earlier dependency-download failure is resolved for this build. A Play
  release AAB, production signing and a real-device Google login remain separate.
- Deploy the backend and configure `GOOGLE_OAUTH_ANDROID_CLIENT_IDS` as described
  in `GOOGLE_SIGN_IN_TESTING.md` before expecting the Google button to appear.
