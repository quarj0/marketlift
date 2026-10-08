# Marketlift Flutter — local Android/iOS QA (2026-10-08)

**Scope:** `feat/flutter-mobile`, `mobile/`. This is a **development build**, not a production release. Run against an isolated staging API where possible. The currently configured default is `https://api.marketlift.com.br`; do **not** create public test advertisements, initiate real payments or send sensitive identification data on production just to test.

## 1. Prerequisites

- Ubuntu/Linux or macOS with Flutter stable, Dart (bundled), Android SDK, Java/Gradle prerequisites; `flutter doctor -v` should show Android tooling ready.
- Android 10+ physical phone with USB debugging (preferred), or an Android emulator. Install `adb` (usually `android-sdk-platform-tools`) and verify `adb devices`.
- Internet access to the chosen API, email inboxes for verification, two **separate** test accounts (Buyer A, Buyer B/Seller B) and ideally a second device/browser logged in as the other account.
- Use a permitted marketplace WebSocket Origin; Django Channels checks it. The `Origin` is **not** an auth credential. The backend must list it in `MARKETLIFT_WEBSOCKET_ALLOWED_ORIGINS`.
- iOS: a **Mac with Xcode and CocoaPods**. Android/Flutter tests can be run on Ubuntu; actual iOS build/signing cannot.

## 2. Obtain the current branch / run the complete preflight

```bash
git clone https://github.com/quarj0/marketlift.git
cd marketlift
git switch feat/flutter-mobile
cd mobile
flutter doctor -v
adb devices                        # Android connected and authorized
bash scripts/local_verify.sh       # Generates runners, analyzes, tests, builds APK
```

The preflight uses `https://api.marketlift.com.br` unless overridden.
**Prefer staging:** `MARKETLIFT_API_URL=https://<your-staging-api> MARKETLIFT_WEBSOCKET_ORIGIN=https://<allowed-marketplace-origin> bash scripts/local_verify.sh`.
For offline-only unit/build testing, prefix `SKIP_API_CHECK=1`. This skips only the public health request, not later network-dependent tests on the phone.

Install and run on Android:

```bash
adb install -r build/app/outputs/flutter-apk/app-debug.apk
flutter devices
flutter run --dart-define=MARKETLIFT_API_URL=https://api.marketlift.com.br \
  --dart-define=MARKETLIFT_WEBSOCKET_ORIGIN=https://marketlift.com.br
```

Use the same staging values used to build if testing staging. **Changing the API URL requires rebuilding the APK.** When using a local server, `localhost` inside a physical phone is the phone, not your computer: use a reachable LAN address or `adb reverse tcp:8000 tcp:8000` for an Android USB device. An HTTPS staging API is recommended; never weaken production TLS verification.

On macOS, after `bash scripts/configure_native.sh`, run `flutter run -d <iOS-simulator-id> --dart-define=MARKETLIFT_API_URL=https://api.marketlift.com.br --dart-define=MARKETLIFT_WEBSOCKET_ORIGIN=https://marketlift.com.br`; `flutter devices` shows simulator IDs. A physical iPhone needs Xcode signing. **No iOS executable is supplied by Linux CI.**

## 3. Automated checks (must pass before manual QA)

| ID | Command/check | Pass criteria |
| --- | --- | --- |
| A01 | `flutter analyze --no-fatal-infos` | No analyzer errors/warnings (style infos may remain). |
| A02 | `flutter test` | Every test passes, including BRL/model/accessibility and native WebSocket URL/Origin tests. |
| A03 | `flutter build apk --debug` via script | Nonempty `build/app/outputs/flutter-apk/app-debug.apk`. |
| A04 | `adb install -r ...` and open Marketlift | Installs and launches without fatal exception or endless loading. |
| A05 | `curl -i <API>/api/v1/health/` | HTTP 200 is healthy. If deployed API returns 404, preflight warns and continues compiling; actual API flows stay **BLOCKED** until investigated. |

## 4. Manual QA matrix

Mark each as PASS / FAIL / BLOCKED, note phone/OS/API, screenshot (with private data hidden), steps, actual vs expected result. Start as guest; then use test Buyer A, Buyer B/Seller B.

| ID | Priority | Steps | Expected |
| --- | --- | --- | --- |
| M01 | P0 | Fresh install and open while signed out | Home loads or explains backend failure; no crash or fake products. |
| M02 | P0 | Home: tap a category tile, then clear category | Search is filtered to that **live** category and resets correctly. |
| M03 | P0 | Search `Samsung`, rapidly change text/category/state before previous request returns | Results reflect *last* query/filter, not stale responses; no duplicates. |
| M04 | P1 | Scroll down multiple pages of results | More items load without duplicates, flashing or an infinite spinner. |
| M05 | P1 | Sort by newest/price; choose multiple UFs across all Brazilian regions; enter a city | Results and order change appropriately, including city-level filtering; empty results display clearly. |
| M06 | P0 | Open a listing; swipe photos, inspect location/price/seller | Real images and details load, and navigation/back work. |
| M07 | P1 | Rotate screen, use large font, inspect long title/empty image | No clipped critical text, overflow or broken controls. |
| M08 | P0 | As guest tap Save, Sell, Messages | Login prompt is shown; private data is never exposed. |
| M09 | P0 | Register Buyer A on **staging**, receive code, enter wrong then correct code | Bad code rejected, correct code starts the customer session. |
| M10 | P0 | Sign out/in and close/reopen app | Valid session persists after restart; logout invalidates app session. |
| M11 | P0 | Saved: save listing, inspect Saved, unsave | Count and tiles match server after refresh/restart. |
| M12 | P0 | Sign out Buyer A; sign in Buyer B | Buyer A's Saved/Inbox/Orders/Preferences are not shown to B. |
| M13 | P0 | From Buyer A, open B's listing and start a chat | Correct conversation appears, no duplicate threads on repeat. |
| M14 | P0 | On second device/browser logged in as B, exchange 3 messages | Messages arrive realtime or refresh; order/content correct, no cross-user leakage. |
| M15 | P0 | Read conversation, return to Inbox, reopen after app resumed | Read counts and latest message are consistent with server. |
| M16 | P1 | Disconnect Wi‑Fi and mobile data during search/chat, reconnect | Errors are visible; retry recovers; typed unsent text stays on screen. |
| M17 | P1 | Send message with slow/flaky network and tap Send twice | No silent duplicate from rapid taps; error is actionable. |
| M18 | P0 | Seller B activates seller profile | Seller dashboard becomes available or explains server-side requirement. |
| M19 | P0 | Seller B creates draft/test listing with 2 photos, then 3 valid photos | Under-limit publication blocked; valid images upload if staging settings permit. |
| M20 | P0 | Change between a top-level category and subcategory; fill dynamic required text/number/select/boolean fields and dependent brand/model selections | Server category rules appear correctly, invalid values are rejected before upload, valid attributes persist on listing detail. |
| M21 | P1 | Pause/publish/mark sold on own staging listing | Status changes server-side and persists after refresh. |
| M22 | P1 | Open notifications and read one | Its unread status updates on refresh; no unrelated notification changes. |
| M23 | P0 | Toggle one email preference at a time, refresh/restart | Only selected setting changes; other toggles retain values. |
| M24 | P1 | Switch Português/English, then reopen screen | Labels/navigation/controls adapt; no clipped labels. |
| M25 | P0 | Check buyer and seller order lists using **staging fixture orders** | Correct account sees only its orders and BRL amounts are correct. |
| M26 | P0 | On staged non-local shipped order, use Confirm received; on local-rider order inspect controls | Nonlocal requires explicit confirmation; local-rider order must **not** show the buyer confirm action. |
| M27 | P0 | Enable TalkBack, swipe through Home/Search/Login/Listing/Chat | Every interactive element has a useful label and correct reading order. |
| M28 | P0 | Set system text to 200%, display zoom up, enable dark mode and high contrast | Main flows remain operable, button hit targets comfortable, messages readable. |
| M29 | P1 | Background app during login/chat/uploads and resume; rotate during network call | No unexpected logout, lost navigation, crash or duplicate uploads. |
| M30 | P0 | Inspect Android logcat while repeating a failed login or malformed response | No passwords, session cookies, CSRF tokens, full API secrets, or identification documents logged. |

| M31 | P0 | On emulator, use Extended Controls → Location to simulate a location, select Near me, accept foreground permission and adjust 5–100km radius | Nearby listing search sends precise coordinates only after consent; radius changes results; removing chip stops location use. |
| M32 | P0 | Open Seller verification for a staging seller, submit invalid CPF then a permitted staging identity | Invalid CPF blocked locally; backend status updates or clear feature-disabled response. Never use a stranger's CPF. |
| M33 | P0 | With an eligible **staging** commerce listing, select pickup/ship, inspect quote and confirm Pix/card | Quote comes from server; nonpickup requires complete address; Stripe hosted HTTPS checkout opens without card fields in app; order status remains server-authoritative. **Do not conduct a real transaction on production.** |
| M34 | P0 | Rapidly tap checkout, induce network timeout, retry with same details | Same idempotency key is reused for that attempt; no duplicate charges/orders; external link accepts Stripe HTTPS only. |

**Safety/production:** M19–M21, M25–M26, M32–M34 need seeded staging data. If only production is available, mark them BLOCKED instead of publishing junk listings or making payments. Do not use a real credit card to test checkout.

## 5. Known limits — explicitly **not** passing / not implemented

- Native background pushes (FCM/APNs, token registration/backend sending) are **not available**; in-app/realtime notifications are not a substitute. Mark native push tests BLOCKED.
- Checkout/Pix/card handoff, CPF submission/status, schema-driven category attributes, all-UF/city filtering and foreground GPS are **implemented but not yet integration-tested**. Backend verification can be disabled by feature flag, and hosted payments require activated Stripe Connect accounts/keys. Mark unavailable tests BLOCKED, not PASS.
- Category option search for very large lazy catalogs, complete profile/account management, device-native deep-link attribution and some long-tail desktop-web features still need verification or further implementation.
- Production Android/iOS bundle IDs, release signing, APNs entitlements, universal/app links, iOS CI/build validation, screen reader QA and store policies are outside this Android debug handoff.
- API and CI passing does not prove a user can complete all end-to-end journeys.

## 6. Capture failures for remediation

When reporting a failure, record `Mxx`, device model, Android/iOS version, Flutter version, branch commit SHA, API environment, steps, expected/actual, network state, and a redacted screenshot/video. For logs, start `flutter run` (debug) and reproduce, or `adb logcat -c; adb logcat -d > marketlift-redacted.log` **then redact** cookies, authorization headers, email/phone, uploaded media and personal data before sharing.

**Exit criteria for the local-test milestone:** Flutter analyzer + tests + Android debug build pass; physical Android launch, guest browsing, sign-in, two-account separation and chat (M01, M03, M06, M08, M10, M12, M13/M14) have human-observed results. Keep PR draft until failures are addressed; app-store release requires a separate gate.
