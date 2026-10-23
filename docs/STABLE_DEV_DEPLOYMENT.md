# Stable Marketlift development deployment

This **dev branch** targets the permanent domain `dev.marketlift.com.br`.
The default Cloudflare Worker Preview URLs (`<branch>.dev.marketlift.com.br`)
are ephemeral test addresses and must **not** be used for Django CORS or CSRF.

## Worker (separate from production)

Create a **second Cloudflare Worker** named `marketlift-dev` with Git
repository `quarj0/marketlift`, production branch **dev**.
Do not reconfigure the production `marketlift` Worker to deploy this branch.

Workers Builds settings for `marketlift-dev`:
- Build command: `true`
- Deploy command: `pnpm run deploy:dev:vinext`
- Node: `24`; pnpm: `11.28.7`
- Root directory: `/`
- The `deploy:dev:vinext` script pins these public URLs at build time so\n  missing Cloudflare variables cannot silently redirect dev traffic to production:\n  - `NEXT_PUBLIC_SITE_URL=https://dev.marketlift.com.br`
  - `NEXT_PUBLIC_MARKETPLACE_URL=https://dev.marketlift.com.br`
  - `NEXT_PUBLIC_MARKETLIFT_API_URL=https://api-dev.marketlift.com.br`
  - `NEXT_PUBLIC_ADMIN_URL=https://dash-dev.marketlift.com.br`
  - Set any media origin to a **dev R2/CDN** URL.

The existing `cloudflare.config.ts` selects `marketlift-dev` (and separate
dev cache/DO metadata) through `deploy:dev:vinext`. Create private
`marketlift-dev-response-store-cache-bodies` R2 bucket before deploying.
Bind **dev.marketlift.com.br** as a **Production custom domain on the
marketlift-dev Worker**, not the Preview domain of the production Worker.
DNS for the custom domain must be in the same Cloudflare zone.

## API (isolated staging)

Deploy `quarj0/marketlift-backend` **dev** branch to a separate Coolify
application with a **dedicated Neon dev database**, dedicated Redis namespace/
instance, separate R2 buckets, and *test-only* Stripe keys:
- `MARKETLIFT_ENV=staging` (enforces secure cookies and HTTPS, and explicitly\n  allows only the fixed staging API hostname)
- `DJANGO_DEBUG=false`
- `MARKETLIFT_FRONTEND_URL=https://dev.marketlift.com.br`
- `MARKETLIFT_ADMIN_FRONTEND_URL=https://dash-dev.marketlift.com.br`
- `MARKETLIFT_PAYMENTS_ENABLED=false` until sandbox checkout is verified
- `MARKETLIFT_COMMERCE_ENABLED=false` until sandbox buyer checkout is verified

After deployment from a network that can access the site, run\n`pnpm run check:dev` to validate site/admin reachability, Django health,\nreadiness, market capabilities, exact credentialed CORS origins, and GraphQL\npreflight. The script exits nonzero on any failed check.\n\nDjango `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` and WebSocket origin
validation already derive from the two configured frontend URLs.
**Do not add branch/deployment preview URL wildcards or disable CSRF.**
Keep secrets backend-only. Never reuse the production Neon DB for staging.

Expose `api-dev.marketlift.com.br` to the dev Coolify application (HTTPS).
Do not route `api-dev.marketlift.com.br` to production Django.

## Admin

Deploy the `quarj0/marketlift-admin` dev branch as a separate admin app at
`dash-dev.marketlift.com.br`, pointing at the **dev** backend only. Keep
production admin sessions separate.

## Smoke checks

After both sites are deployed, inspect the **actual browser response** from
`https://api-dev.marketlift.com.br/api/v1/market/` with
`Origin: https://dev.marketlift.com.br`:
```sh
curl -i -H 'Origin: https://dev.marketlift.com.br' \
  https://api-dev.marketlift.com.br/api/v1/market/
```
Expected: status 200 and
`Access-Control-Allow-Origin: https://dev.marketlift.com.br`.
Also verify a CSRF-protected login POST, session cookies, and WebSocket
handshake. They cannot be validated by a successful public GET alone.

Ensure the backend `dev` branch remains available: when GitHub's automatic\nbranch deletion is enabled, merging a PR whose head is `dev` may delete it.\nKeep the long-lived `dev` branch separate from short-lived PR branches.\n\n**Never merge to master to test staging.** Push work to `dev`, confirm
separate Worker/API/admin are healthy, then open reviewed PRs to `master`.
