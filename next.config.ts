import { randomUUID } from "node:crypto";
import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

type RemotePattern = NonNullable<
  NonNullable<NextConfig["images"]>["remotePatterns"]
>[number];

function remotePattern(origin?: string): RemotePattern | null {
  const value = origin?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return {
      protocol: url.protocol === "https:" ? "https" : "http",
      hostname: url.hostname,
      port: url.port,
      pathname: "/**",
    };
  } catch {
    return null;
  }
}

const defaultApiOrigin =
  process.env.NODE_ENV === "production"
    ? "https://api.marketlift.com.br"
    : "http://localhost:8000";
const defaultMediaOrigin =
  process.env.NODE_ENV === "production"
    ? "https://assets.marketlift.com.br"
    : undefined;
const imageOrigins = [
  remotePattern("https://assets.marketlift.com.br"),
  remotePattern("https://api.pagar.me"),
  remotePattern(process.env.NEXT_PUBLIC_MARKETLIFT_API_URL || defaultApiOrigin),
  remotePattern(
    process.env.NEXT_PUBLIC_MARKETLIFT_MEDIA_ORIGIN || defaultMediaOrigin,
  ),
].filter((pattern): pattern is RemotePattern => pattern !== null);

// Keep the identity stable across the client and Worker bundles of this build.
const buildId = process.env.MARKETLIFT_BUILD_ID ??= randomUUID();
const revalidate = [{ key: "Cache-Control", value: "no-cache, must-revalidate" }];

const nextConfig: NextConfig = {
  env: { MARKETLIFT_BUILD_ID: buildId },
  cacheComponents: true,
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/sw.js", headers: revalidate },
      { source: "/manifest.webmanifest", headers: revalidate },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/reset--password",
        destination: "/reset-password",
        permanent: false,
      },
    ];
  },
  images: { remotePatterns: imageOrigins },
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: true,
  telemetry: false,
  sourcemaps: {
    disable: !process.env.SENTRY_AUTH_TOKEN || !process.env.SENTRY_ORG || !process.env.SENTRY_PROJECT,
    deleteSourcemapsAfterUpload: true,
  },
});