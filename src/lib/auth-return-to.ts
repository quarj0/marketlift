/**
 * Authentication return paths must stay on this site. Never send a newly
 * registered or verified account to an absolute/external URL.
 */
export function safeAuthReturnTo(value: string | null | undefined, fallback = "/account"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\u0000-\u001f\u007f]/.test(value)) {
    return fallback;
  }
  try {
    const url = new URL(value, "https://marketlift.invalid");
    if (url.origin !== "https://marketlift.invalid") return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
