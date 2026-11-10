import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// A cheap, non-runtime regression guard for the production revert that
// removed the customer Google sign-in button. Full integration and OAuth
// flow tests live in tests/google-auth.spec.ts and need a bigger runner.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const login = read("src/app/login/page.tsx");
const register = read("src/app/register/page.tsx");
const component = read("src/components/auth/google-sign-in.tsx");
const service = read("src/services/auth.service.ts");

for (const [name, source] of [["login", login], ["register", register]]) {
  test(`${name} page renders Google sign-in`, () => {
    assert.match(source, /import\s*\{\s*GoogleSignIn\s*\}\s*from\s*["']@\/components\/auth\/google-sign-in["']/);
    assert.match(source, /<GoogleSignIn\b/);
  });
}

test("Google sign-in availability comes from backend configuration", () => {
  assert.match(component, /authService\.googleStatus\(\)/);
  assert.match(component, /status\.enabled\s*===\s*true/);
  assert.match(component, /\{enabled\s*&&/);
  assert.match(service, /apiRequest<\{\s*enabled:\s*boolean\s*\}>\(["']\/api\/v1\/auth\/google\/["']\)/);
});

test("Google sign-in uses the backend authorization flow and CSRF", () => {
  assert.match(component, /authService\.startGoogle\(/);
  assert.match(component, /safeAuthReturnTo\(/);
  assert.match(component, /url\.hostname\s*!==\s*["']accounts\.google\.com["']/);

  // Inspect the startGoogle request itself. An unrelated auth method must
  // never satisfy the method, payload, or CSRF assertions.
  const startGoogle = service.match(
    /async\s+startGoogle\s*\([^]*?\)\s*\{([^]*?)\n\s{2}\},/,
  )?.[1];
  assert.ok(startGoogle, "startGoogle implementation is missing");
  assert.match(
    startGoogle,
    /apiRequest<\{\s*authorizationUrl:\s*string\s*\}>\(\s*["']\/api\/v1\/auth\/google\/start\/["']\s*,\s*\{\s*method:\s*["']POST["']\s*,\s*json:\s*input\s*,\s*csrf:\s*true\s*,?\s*\}\s*\)/,
    "startGoogle must submit the registration payload with POST and CSRF",
  );
});
