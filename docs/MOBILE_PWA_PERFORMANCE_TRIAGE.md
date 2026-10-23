# Marketlift Brazil mobile PWA acceptance checklist

Chromium/Playwright passing is **not** proof of Safari or iOS push support. Test on a **physical iPhone or iPad on iOS/iPadOS 16.4 or later** and a representative Android device.

## iOS / iPadOS acceptance

1. In Safari open `https://marketlift.com.br/` over HTTPS. Open the Share menu and **Add to Home Screen**; open the Marketlift icon from the Home Screen. A normal Safari tab cannot register for iOS Home Screen Web Push.
2. Verify standalone/fullscreen UI, status bar, safe area inset, logo/icon, Portuguese copy, navigation, registration, logout, listing creation/edit, images and location selection.
3. In Account → Settings enable push messages from a direct tap. Grant the iOS permission prompt. Confirm the device shows "registered"; reload the app and reopen it to verify reconciliation.
4. Send a real test message from a second account while the recipient's PWA is backgrounded. The recipient must receive a visible push, and tapping it must open the corresponding conversation. Repeat after network disconnect/reconnect, and after an app update.
5. Verify notification settings can independently enable/disable message and listing updates. Opting out and logging out must not leak notifications from another account.
6. Check installation on a clean profile and an existing Home Screen install; clear obsolete service worker registrations only if debugging requires it. Ask users to retain screenshots and exact iOS version/device, not credentials or personal messages.

## Measure performance before choosing a fix

From the Contabo host (this measures **server-side/EU latency**, not Brazil user latency):

```bash
for endpoint in \
  https://marketlift.com.br/ \
  https://marketlift.com.br/search \
  https://marketlift.com.br/manifest.webmanifest \
  https://api.marketlift.com.br/api/v1/health/ \
  https://api.marketlift.com.br/api/v1/ready/ \
  https://api.marketlift.com.br/api/v1/market/; do
  echo "Endpoint: $endpoint"
  curl --max-time 15 --silent --show-error --location \
    --output /dev/null \
    --write-out 'status=%{http_code} DNS=%{time_namelookup}s TCP=%{time_connect}s TLS=%{time_appconnect}s TTFB=%{time_starttransfer}s total=%{time_total}s bytes=%{size_download}\n' \
    "$endpoint"
done
```

Compare with the same commands executed by an actual Brazil-based user/network (no authentication). Also review sampled `marketlift.web_vitals` logs by route for LCP, INP and TTFB; they are already emitted anonymously by the frontend.

Possible causes include long intercontinental trips between Brazilian browsers and Europe-hosted API/Neon, serial API calls during login, cache misses, expensive DB queries, image optimization, and unbounded requests when the app resumes. A healthy `/health/` alone does not prove fast real listing/search endpoints.

## Back-end notifications preflight

Before claiming Web Push works in production, confirm a running **Celery worker and Beat**, outbound HTTPS from the API/worker to `*.push.apple.com`, and a configured VAPID private key on **all workers**. Examine failed `WebPushDelivery` records and `last_error` safely using the Django admin/ORM; never print subscription endpoint URLs, auth secrets, or tokens in shared logs.

## Release acceptance

Only release after CI is green, a separate iOS Home Screen test is confirmed, and backend/Stripe sandbox checkout tests pass. Do not enable production payments based on a mocked browser response.
