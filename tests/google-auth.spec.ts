import { expect, test } from "@playwright/test";
import { mockApi, respond } from "./fixtures";

for (const path of ["/login", "/register"]) {
  test(`${path} starts Google authentication with terms and preserves the destination`, async ({ page }) => {
    await mockApi(page);
    await page.route("http://127.0.0.1:8123/api/v1/auth/google/", route => respond(route, { enabled: true }));
    let input: Record<string, unknown> | undefined;
    await page.route("http://127.0.0.1:8123/api/v1/auth/google/start/", async route => {
      if (route.request().method() === "OPTIONS") return respond(route, {});
      input = route.request().postDataJSON();
      expect(route.request().headers()["x-csrftoken"]).toBe("test");
      return respond(route, { authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth?state=test-state" });
    });
    await page.route("https://accounts.google.com/**", route => route.fulfill({ contentType: "text/html", body: "<h1>Google sign-in</h1>" }));
    await page.goto(`${path}?returnTo=${encodeURIComponent("/selling?tab=items")}`);
    const button = page.getByRole("button", { name: /Continue with Google|Continuar com o Google/ });
    await expect(button).toBeVisible();
    await expect(page.locator('a[href="/privacy"]').first()).toBeVisible();
    // No password, name or phone form is needed to start a Google sign-up.
    await button.click();
    await expect(page).toHaveURL("https://accounts.google.com/o/oauth2/v2/auth?state=test-state");
    expect(input).toEqual({ countryCode: "BR", returnTo: "/selling?tab=items", terms: true });
  });
}

test("Google cancellation gives a useful message while password login stays available", async ({ page }) => {
  await mockApi(page);
  await page.route("http://127.0.0.1:8123/api/v1/auth/google/", route => respond(route, { enabled: true }));
  await page.goto("/login?google_error=cancelled");
  await expect(page.getByRole("alert").filter({ hasText: /cancelled|cancelado/ })).toBeVisible();
  await expect(page.locator("#login-password")).toBeVisible();
  await expect(page.getByRole("button", { name: /Continue with Google|Continuar com o Google/ })).toBeEnabled();
});

test("unconfigured Google does not offer a broken sign-in option", async ({ page }) => {
  await mockApi(page);
  await page.route("http://127.0.0.1:8123/api/v1/auth/google/", route => respond(route, { enabled: false }));
  await page.goto("/register");
  await expect(page.locator("#register-email")).toBeVisible();
  await expect(page.getByRole("button", { name: /Continue with Google|Continuar com o Google/ })).toHaveCount(0);
});

test("unsafe provider redirect is rejected and malicious returnTo is replaced", async ({ page }) => {
  await mockApi(page);
  await page.route("http://127.0.0.1:8123/api/v1/auth/google/", route => respond(route, { enabled: true }));
  await page.route("http://127.0.0.1:8123/api/v1/auth/google/start/", async route => {
    if (route.request().method() === "OPTIONS") return respond(route, {});
    expect(route.request().postDataJSON().returnTo).toBe("/account");
    return respond(route, { authorizationUrl: "https://accounts.google.com.attacker.invalid/collect" });
  });
  await page.goto(`/login?returnTo=${encodeURIComponent("/\\attacker.invalid")}`);
  await page.getByRole("button", { name: /Continue with Google|Continuar com o Google/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: /temporarily unavailable|temporariamente indisponível/ })).toBeVisible();
  await expect(page).toHaveURL(/\/login\?/);
});

test("non-Gmail Google sign-up completes the existing inbox-code flow", async ({ page }) => {
  await mockApi(page);
  await page.route("http://127.0.0.1:8123/api/v1/auth/google/pending/", route => respond(route, { id: "google-pending", name: "Google User", email: "buyer@example.com", requiresVerification: true }));
  await page.route("http://127.0.0.1:8123/api/v1/auth/verify-email/", async route => {
    if (route.request().method() === "OPTIONS") return respond(route, {});
    expect(route.request().postDataJSON()).toEqual({ userId: "google-pending", code: "123456" });
    return respond(route, { success: true, user: null });
  });
  await page.goto("/verify?google=1&channel=email&returnTo=/help");
  const digits = page.getByRole("group").locator("input");
  for (let i = 0; i < 6; i++) await digits.nth(i).fill(String(i + 1));
  await page.getByRole("button", { name: /Verify account|Verificar conta/ }).click();
  await expect(page).toHaveURL(/\/help$/);
});
