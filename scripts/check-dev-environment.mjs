#!/usr/bin/env node
/**
 * Verify the three stable Marketlift staging domains from an external network.
 * No keys, accounts, or production services are used.
 *
 * Run: node scripts/check-dev-environment.mjs
 */
const site = "https://dev.marketlift.com.br";
const admin = "https://dash-dev.marketlift.com.br";
const api = "https://api-dev.marketlift.com.br";
const timeout = Number(process.env.MARKETLIFT_CHECK_TIMEOUT_MS || 15000);

let failures = 0;

function assert(label, condition, detail = "") {
  const symbol = condition ? "PASS" : "FAIL";
  console.log(`[${symbol}] ${label}${detail ? ` — ${detail}` : ""}`);
  if (!condition) failures += 1;
}

async function probe(label, url, headers = {}) {
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json, text/html", ...headers },
      redirect: "follow",
      signal: AbortSignal.timeout(timeout),
      cache: "no-store",
    });
    const contentType = response.headers.get("content-type") || "";
    const body = await response.text();
    console.log(`  ${label}: HTTP ${response.status} ${response.url}`);
    return { response, contentType, body };
  } catch (error) {
    assert(label, false, error instanceof Error ? error.message : String(error));
    return null;
  }
}

async function main() {
  console.log("Marketlift stable development smoke check");
  console.log("No temporary Cloudflare preview domains or production API are permitted.\n");

  for (const [label, url] of [
    ["marketplace", site],
    ["admin", admin],
  ]) {
    const result = await probe(label, url);
    if (result) {
      assert(`${label} reachable`, result.response.ok, `HTTP ${result.response.status}`);
      assert(`${label} serves HTML`, result.contentType.includes("text/html"), result.contentType);
    }
  }

  for (const [label, route, checkJson] of [
    ["health", "/api/v1/health/", true],
    ["readiness", "/api/v1/ready/", false],
    ["market configuration", "/api/v1/market/", false],
  ]) {
    const result = await probe(label, api + route);
    if (!result) continue;
    assert(`API ${label} HTTP 200`, result.response.status === 200, `HTTP ${result.response.status}`);
    if (checkJson && result.response.status === 200) {
      try {
        const payload = JSON.parse(result.body);
        assert("Django health response", payload.status === "ok" && payload.service === "marketlift");
      } catch {
        assert("Django health response is JSON", false);
      }
    }
  }

  for (const origin of [site, admin]) {
    const result = await probe(`CORS GET ${origin}`, api + "/api/v1/health/", { Origin: origin });
    if (result) {
      assert(
        `CORS permits ${origin}`,
        result.response.headers.get("access-control-allow-origin") === origin,
        `Allow-Origin: ${result.response.headers.get("access-control-allow-origin") || "(missing)"}`,
      );
      assert(
        `CORS credentials permitted for ${origin}`,
        result.response.headers.get("access-control-allow-credentials") === "true",
      );
    }
    try {
      const preflight = await fetch(api + "/graphql/", {
        method: "OPTIONS",
        headers: {
          Origin: origin,
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "content-type,x-csrftoken",
        },
        signal: AbortSignal.timeout(timeout),
      });
      const allowedMethods = preflight.headers.get("access-control-allow-methods") || "";
      assert(
        `GraphQL preflight ${origin}`,
        preflight.ok &&
          preflight.headers.get("access-control-allow-origin") === origin &&
          allowedMethods.toUpperCase().includes("POST"),
        `HTTP ${preflight.status}, methods: ${allowedMethods || "(missing)"}`,
      );
    } catch (error) {
      assert(`GraphQL preflight ${origin}`, false, String(error));
    }
  }

  const untrusted = "https://untrusted-marketlift-check.invalid";
  const denied = await probe("CORS reject untrusted", api + "/api/v1/health/", { Origin: untrusted });
  if (denied) {
    assert(
      "API does not reflect arbitrary origins",
      denied.response.headers.get("access-control-allow-origin") !== untrusted &&
        denied.response.headers.get("access-control-allow-origin") !== "*",
    );
  }

  console.log(`\n${failures ? `${failures} development check(s) failed` : "All development checks passed"}.`);
  process.exitCode = failures ? 1 : 0;
}

await main();
