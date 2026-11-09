# African country domains: canonical entry links

Marketlift supports BR, GH, NG, KE, ZA and CI with country-scoped listings,
currencies, plans and verification. For a new African brand, start with one
country-neutral canonical domain (replace `example.com` with the domain you
actually acquire).

## Canonical homepage links

- Ghana: `https://example.com/?market=GH`
- Nigeria: `https://example.com/?market=NG`
- Kenya: `https://example.com/?market=KE`
- South Africa: `https://example.com/?market=ZA`
- Côte d’Ivoire: `https://example.com/?market=CI`
- Brazil: `https://example.com/?market=BR` (only if BR is enabled for the same brand)

The `market` parameter is a **public market selection**, never an authorization
or user-account change. The frontend accepts only built-in country codes
and validates them against `GET /api/v1/market/` before persisting the selected
market. Unenabled markets fall back to the configured default. Users can still
switch enabled markets through the existing market selector.

## Optional national domain setup

A Ghanaian entrypoint such as `example.com.gh` or `example.gh` can redirect
to `https://example.com/?market=GH`, Nigeria to `?market=NG`,
Kenya to `?market=KE`, and so on. These names are **placeholders**;
register and verify ownership of actual domains first.

For each entrypoint, configure a verified 301/302 redirect in Cloudflare
(or your registrar's redirect service) to the **single canonical hostname**.
Do not run separate Next.js deployments, share cookie sessions across different
country TLDs, or reuse the `.com.br` client brand merely for domain routing.
The central app's OAuth callback, API cookies, payment callback, canonical
URLs and TLS can remain on their existing *brand-owned* host until deliberately
changed. Cross-site API cookie policies may block a multi-TLD serving design.

A country-specific redirect is not server-side localised routing: this release
does not introduce `/gh` Next routes or country-specific SEO sitemaps. It
only makes country-entry links deterministic and shareable. Production DNS
and domain registration remain external administrator tasks.

## Launch caution

A user selecting a market does not activate paid features in that market.
The Admin Markets readiness checks still gate billing, identity verification,
pricing, plan activation and marketplace commerce. Ghana uses Paystack and
Didit; other African countries require their own approved payment/identity
capabilities. Do not assume a single Ghana Paystack secret can charge in every
other local currency.
