/** Only approved Stripe and Paystack payment hosts. Never follow arbitrary
 * URLs from a provider response, browser storage or untrusted GraphQL data. */
export function safeHostedCheckoutUrl(value: unknown, provider: "stripe" | "paystack"): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password) return null;
    const allowed = provider === "paystack"
      ? ["checkout.paystack.com", "checkout.paystack.co", "standard.paystack.co"]
      : ["checkout.stripe.com"];
    if (!allowed.includes(url.hostname) || (url.port && url.port !== "443")) return null;
    return url.href;
  } catch {
    return null;
  }
}
