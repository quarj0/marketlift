# Marketlift Delivery

The separate Flutter app for approved couriers (Android/iOS, application identity
`br.com.marketlift.delivery`). It is not the consumer marketplace app or a
second backend. The delivery backend draft must be reviewed and deployed before
this app can operate against a live host.

## Local verification

Use the current Flutter stable SDK, Java 21 and Android SDK. Run:

```sh
cd delivery-mobile
bash tool/configure_native.sh
flutter pub get --enforce-lockfile
dart run flutter_launcher_icons
dart format --output=none --set-exit-if-changed lib test
flutter analyze
flutter test
flutter build apk --debug --dart-define=MARKETLIFT_API_URL=https://api.marketlift.com.br
```

The native runner script generates Android and iOS project files; generated
folders are excluded. The CI workflow uses GitHub-hosted runners, publishes
only a debug APK, and builds an unsigned iOS simulator app with
`BYPASS_PERMISSION_LOCATION_ALWAYS=1` (the geolocator SwiftPM foreground-only
configuration); it never deploys.
The launcher icon reuses the Marketlift brand mark. App-store signing, package registration, store marketing assets, Apple privacy declarations,
physical device tests and production delivery API commissioning must be done
before release. Use an isolated HTTPS staging origin for functional acceptance.

## Contract and safety

- Marketlift's existing Django session login/CSRF endpoints establish an
  authenticated session. Cookies are kept in app-scoped secure storage and
  associated with the configured HTTPS origin. An ordinary marketplace account
  may request courier access, but a human administrator must approve it.
  No assignment data is fetched until the server confirms the active role.
  Existing Google-only marketplace accounts can explicitly open the verified
  website password setup/reset page, establish a password by email, then
  sign in here. Account creation also uses the existing marketplace website.
  These handoffs do not share app sessions or credentials. True native Google
  login requires a separate Android/iOS OAuth registration for
  `br.com.marketlift.delivery`, release signing fingerprints and authorized
  client IDs; no marketplace OAuth client is reused and no fake Google login
  button is provided.
- `/api/v1/delivery/me/`, `onboarding/`, `availability/`,
  `assignments/?history=0|1&limit=30&offset=…`, and assignment POST actions
  (`accept`, `decline`, `start`, `complete`, `exception`, `return`,
  `location`) are authoritative. The assignment ID is the rotating dispatch
  identifier, not the order ID. The server advertises allowed actions.
- Only the assigned shipment's reference, title, quantity, state and delivery
  address are displayed. No unrelated orders, payment details, or customer
  accounts are exposed; history must omit addresses. No raw error messages
  from the server or tokens are logged.
- Pickup is physically confirmed after instructions from dispatch. An optional
  dispatcher-provided pickup address appears only in assigned/accepted state;
  no pickup address is invented when the backend lacks one. Completion requires the
  recipient PIN; issue codes are selected without personal free-text. Return
  records physical return, not any refund or settlement.
- Commands are single-flight. Uncertain network outcomes retain a UUID
  idempotency key and exact request in memory only; retry or reconcile against
  the fresh server state before sending another command. No optimistic
  success or blind offline mutations. A fresh server authorization check is
  made on app resume and every list refresh. Sign-out, session denial and role
  removal clear local sensitive state. An offline logout explicitly makes no
  claim of server-side revocation.
- Foreground-only GPS requires explicit consent, device permission and an active
  assignment; it stops on pause, role/session removal, history switch, assignment
  change, network failure or rider request. No background tracking or push
  permissions. Directions use an explicit system browser/maps handoff and never
  attach authentication credentials. No paid map API.
- This app refreshes assignments on foreground resume/pull-to-refresh and
  periodically while visible. It does not fake push notifications or claim
  always-on tracking. FCM/APNs credentials, token enrollment/revocation,
  notification consent, a backend delivery queue, device tests, and app-store
  review would be prerequisites for optional true push. Background tracking
  requires a separately approved policy and platform privacy review.
- User interfaces follow device language (Brazilian Portuguese or English)
  and light/dark system theme, using native Material semantics and visible
  error/recovery states.

The unit/widget suite uses synthetic fixtures and does not post real shipments
or mutate production. Review together with backend API tests for role/scope,
assignment rotation, exact-once actions, PIN lockout and exception semantics.
