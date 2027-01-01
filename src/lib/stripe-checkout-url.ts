/** Stripe-hosted checkout only. Never navigate to a provider-supplied or stored arbitrary URL. */
export function safeStripeCheckoutUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (url.hostname !== "checkout.stripe.com") return null;
    return url.href;
  } catch {
    return null;
  }
}
