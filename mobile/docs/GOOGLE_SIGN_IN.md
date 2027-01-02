# Google sign-in (mobile) — backend contract

The app opens Google in the system browser (Google blocks embedded WebViews)
and receives the result through the `marketlift://auth/google` deep link.
The mobile client is built; **the backend must support the flow below before
the button appears.** The button is hidden unless
`GET /api/v1/auth/google/` returns `{ "enabled": true }`.

## 1. Start

`POST /api/v1/auth/google/start/`

```json
{
  "countryCode": "BR",
  "returnTo": "/account",
  "terms": true,
  "client": "mobile",
  "redirectUri": "marketlift://auth/google",
  "codeChallenge": "<base64url(sha256(verifier)), no padding>",
  "codeChallengeMethod": "S256"
}
```

Response: `{ "authorizationUrl": "https://accounts.google.com/o/oauth2/v2/auth?..." }`.
The app rejects any other host or path. For `client: "mobile"` the backend must
only accept `redirectUri` equal to `marketlift://auth/google`, and store the
`codeChallenge` with the OAuth `state`.

## 2. Callback

After Google redirects to the web callback, the backend creates no session
cookie for mobile. It generates a single-use, short-lived (about 2 minutes)
handoff code bound to the stored challenge and redirects the browser to:

- success: `marketlift://auth/google?code=<handoff code>`
- failure: `marketlift://auth/google?google_error=<reason>` where reason is one
  of `cancelled`, `expired`, `existing_account`, `account_unavailable`,
  `registration_closed`, `terms_required`, `unavailable`. Unknown reasons show
  a generic message.

## 3. Exchange

`POST /api/v1/auth/google/mobile/exchange/` with `{ "code", "codeVerifier" }`.

The backend must verify `base64url(sha256(codeVerifier))` equals the stored
challenge, consume the code once, and then behave like `POST /api/v1/auth/login/`:
set the session cookies (the app stores them) and return the same user payload,
e.g. `{ "authenticated": true, "user": { ... } }`.

If the new Google account still needs email verification, return
`{ "id": "<pending verification id>" }` with no `user`; the app then opens the
existing verification screen.

The PKCE verifier stays in memory on the device, so another app that registers
the same scheme cannot redeem the code.
