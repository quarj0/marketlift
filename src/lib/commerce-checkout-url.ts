/** Strict allowlist for payment redirects. No arbitrary user/provider URL navigation. */
export function safeCommerceCheckoutUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (!["checkout.stripe.com", "checkout.paystack.com"].includes(url.hostname)) return null;
    if (url.port && url.port !== "443") return null;
    return url.href;
  } catch {
    return null;
  }
}
