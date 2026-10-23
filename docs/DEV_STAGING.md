# Marketlift permanent development environment

**Goal:** one stable hostname for development, independent of Cloudflare's
per-branch preview URLs. Do not add changing preview URLs to Django CORS.

| | Development | Production |
|---|---|---|
| Frontend | `https://dev.marketlift.com.br` | `https://marketlift.com.br` |
| API | `https://api-dev.marketlift.com.br` | `https://api.marketlift.com.br` |
| Frontend git branch | `dev` | `master` |
| Backend git branch | `dev` | `master` |
| Worker script | `marketlift-dev` | `marketlift` |
| R2 response cache | `marketlift-dev-response-store-cache-bodies` | `marketlift-response-store-cache-bodies` |
| Data | Separate test Neon database, Redis, R2 | Existing production resources |
| Stripe | `sk_test_` keys and test-mode webhooks | Live mode only after launch approval |

**No production worker, database, DNS, or payment flag is changed by
committing this document.** The dashboard actions below are required to
activate the staging environment.

## 1. Free `dev.marketlift.com.br` for a persistent Worker

On the *existing* `marketlift` production Worker, Cloudflare currently
uses `dev.marketlift.com.br` as a **Preview-only hostname**, which does not
serve the app when visited directly.

Under the Worker **Domains** settings, remove the preview-only hostname
`dev.marketlift.com.br`. Keep Workers.dev Preview URLs enabled so branches
can still be previewed. If custom Preview URLs are needed, use a different
base such as `previews.marketlift.com.br` and leave it **Preview-only**.
Do not touch `marketlift.com.br` on the production Worker.

## 2. Provision the staging cache

Cloudflare R2 > Create bucket (private):

```
marketlift-dev-response-store-cache-bodies
```

This must be separate from both production response cache and user media
buckets. The dev script name also creates a **separate** Durable Object
namespace for response metadata.

## 3. Create a second Worker connected to the same GitHub repo

Cloudflare Workers & Pages > Create > Import `quarj0/marketlift`.

- Worker name: **marketlift-dev**.
- Production branch **for this new Worker only**: **dev**.
- Build command: `true` (explicit no-op).
- Deploy command: `pnpm run deploy:dev:vinext`.
- Preview builds: off initially (dedicated dev is stable).
- Root: `/`.
- Build Node.js: `24`.
- Build pnpm: `11.28.7`.

Set these on the *new development Worker build environment* before
the initial build:

```env
NEXT_PUBLIC_SITE_URL=https://dev.marketlift.com.br
NEXT_PUBLIC_MARKETPLACE_URL=https://dev.marketlift.com.br
NEXT_PUBLIC_MARKETLIFT_API_URL=https://api-dev.marketlift.com.br
NEXT_PUBLIC_ADMIN_URL=https://dash-dev.marketlift.com.br
```

**Important:** these `NEXT_PUBLIC_` values are build-time/public only.
No Django, Neon, Stripe secret or Cloudflare API token belongs in them.

The dedicated `deploy:dev:vinext` script injects
`MARKETLIFT_CF_WORKER_NAME=marketlift-dev` for the CLI invocation and uses
its own R2 cache. Verify in the deployment log that the script is
**marketlift-dev**, **not marketlift**. Cancel deployment if the script name
is wrong.

After successful deploy: `marketlift-dev` > Settings > Domains & Routes >
Add **Custom Domain** > `dev.marketlift.com.br`. Verify the certificate,
Cloudflare DNS and the home page.

## 4. Create a separately deployed staging Django API in Coolify

Clone the **service configuration** for production `marketlift-api` (do
not duplicate production data/secrets). Use branch `dev` from
`quarj0/marketlift-backend` and assign the hostname
`api-dev.marketlift.com.br`. DNS must point to the Coolify proxy. Provision:

- Separate Neon **development** database (and PostGIS/geospatial
  extensions required by the backend); never use the production DATABASE_URL.
- Isolated Redis instance or safely isolated databases/namespaces; staging
  should not process production Celery queues.
- Separate R2 media/temp/evidence buckets and staging-specific credentials.
- New Django secret key; production-like HTTPS and secure cookies.
- **Stripe test-mode keys** with matching test-mode webhook destinations on
  the `api-dev` hostname. Do not share production webhook destinations.

Set these **on the Coolify staging Django application**:

```env
MARKETLIFT_ENV=staging
DJANGO_DEBUG=false
MARKETLIFT_FRONTEND_URL=https://dev.marketlift.com.br
MARKETLIFT_ADMIN_FRONTEND_URL=https://dash-dev.marketlift.com.br
MARKETLIFT_ADMIN_SESSION_ORIGINS=https://dash-dev.marketlift.com.br
MARKETLIFT_WEBSOCKET_ALLOWED_ORIGINS=https://dev.marketlift.com.br,https://dash-dev.marketlift.com.br
MARKETLIFT_PAYMENTS_ENABLED=false
MARKETLIFT_COMMERCE_ENABLED=false
MARKETLIFT_PAYMENT_PROVIDER=auto
```

Also provide separate `DJANGO_SECRET_KEY`, `DATABASE_URL`, `REDIS_URL`,
required R2 settings and Stripe **test** keys as runtime secrets.
Enable payment flags on **staging only** after the code/DB are tested.

The staging backend's `MARKETLIFT_FRONTEND_URL` becomes its exact CORS
and CSRF trusted origin. No changing branch URLs are allowed.
`MARKETLIFT_ENV=staging` enables secure-cookie, HTTPS and HSTS defaults
and accepts only the fixed staging API hostname additionally.

**Important:** Because the API and frontend are same-site HTTPS subdomains,
the existing `SameSite=Lax`, `__Host-` cookies can work with credentialed
CORS. Workers.dev branch previews are **cross-site** and deliberately
unsupported for authenticated/payment tests.

## 5. Give the admin dashboard a stable staging hostname

Use the `quarj0/marketlift-admin` **dev** branch in a separate Vercel
project or isolated hosting service (not the current production admin
deployment). Attach the custom domain `dash-dev.marketlift.com.br` and set
these public build variables:

```env
NEXT_PUBLIC_MARKETLIFT_API_URL=https://api-dev.marketlift.com.br
NEXT_PUBLIC_MARKETPLACE_URL=https://dev.marketlift.com.br
NEXT_PUBLIC_ADMIN_URL=https://dash-dev.marketlift.com.br
NEXT_PUBLIC_MARKETLIFT_ENVIRONMENT=development
```

The **staging** Django backend must have
`MARKETLIFT_ADMIN_FRONTEND_URL=https://dash-dev.marketlift.com.br`.
Use a separate test admin account and do not grant access to production
data or live Stripe keys.

## 6. Verify before merging any payment feature to master

Check the API and exact CORS headers (no `*` allowed):

```bash
curl -i https://api-dev.marketlift.com.br/api/v1/health/
curl -si -H 'Origin: https://dev.marketlift.com.br' \
  https://api-dev.marketlift.com.br/api/v1/market/ \
  | grep -iE '^(HTTP/|access-control-allow-origin:|access-control-allow-credentials:|vary:)'
curl -i -X OPTIONS 'https://api-dev.marketlift.com.br/graphql/' \
  -H 'Origin: https://dev.marketlift.com.br' \
  -H 'Access-Control-Request-Method: POST' \
  -H 'Access-Control-Request-Headers: content-type,x-csrftoken'
```

Expected: `Access-Control-Allow-Origin: https://dev.marketlift.com.br`,
`Access-Control-Allow-Credentials: true`; preflight handles requested
headers. Verify the *actual response* on the backend (not just DNS).

Test login/logout, browser refresh, CSRF-protected GraphQL mutation,
WebSocket handshake, listing/media uploads, mobile/PWA, then Stripe
test-mode billing and buyer Connect checkout end-to-end with separate
test buyer/seller accounts and **test-only** data.

## 7. Workflow

Use `dev` as the integration branch. Feature PRs can target `dev` for
integration and testing before new PRs from `dev` to `master` undergo
review and release. This **does not** automatically update production.

Production `marketlift` Worker stays on its `master` branch; dedicated
`marketlift-dev` Worker tracks `dev`. Similarly use separate Coolify
prod/staging deployments. Never change the existing production Worker's
branch to `dev`.
