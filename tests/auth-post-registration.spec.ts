import { expect, test } from "@playwright/test";
import { mockApi, respond, user } from "./fixtures";
import { safeAuthReturnTo } from "../src/lib/auth-return-to";

test("post-auth return targets remain on this site", () => {
  expect(safeAuthReturnTo("/selling/start?next=1")).toBe("/selling/start?next=1");
  expect(safeAuthReturnTo("https://example.invalid/steal")).toBe("/account");
  expect(safeAuthReturnTo("//example.invalid/steal")).toBe("/account");
  expect(safeAuthReturnTo("/\\example.invalid")).toBe("/account");
  expect(safeAuthReturnTo("javascript:alert(1)")).toBe("/account");
  expect(safeAuthReturnTo("/%5cexample.invalid")).toBe("/account");
  expect(safeAuthReturnTo("/%2fexample.invalid")).toBe("/account");
  expect(safeAuthReturnTo("/%0a/example.invalid")).toBe("/account");
});

test("mobile signup and OTP confirmation load fresh documents instead of stale RSC navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApi(page);

  await page.route("http://127.0.0.1:8123/api/v1/auth/register/", (route) =>
    respond(route, {
      id: "test-pending-user",
      name: "New Tester",
      email: "newtester@example.invalid",
      requiresVerification: true,
    }),
  );
  await page.route("http://127.0.0.1:8123/api/v1/auth/verify-email/", (route) =>
    respond(route, { success: true, user }),
  );

  const documentNavigations: string[] = [];
  page.on("request", (request) => {
    if (request.isNavigationRequest()) documentNavigations.push(new URL(request.url()).pathname);
  });

  await page.goto("/register");
  await page.locator("#register-name").fill("New Tester");
  await page.locator("#register-email").fill("newtester@example.invalid");
  await page.locator("#register-phone").fill("11987654321");
  await page.locator("#register-password").fill("Example!pass12");
  await page.locator("#register-confirm").fill("Example!pass12");
  await page.locator("input[type=checkbox]").check();
  await page.locator('button[type="submit"]').click();

  await expect(page).toHaveURL(/\/verify\?channel=email/);
  expect(documentNavigations).toContain("/verify");
  await expect
    .poll(() => page.evaluate(() => sessionStorage.getItem("marketlift-pending-user")))
    .toContain("test-pending-user");

  const digits = page.getByRole("group", { name: /código|code/i }).locator("input");
  for (let i = 0; i < 6; i += 1) await digits.nth(i).fill(String(i + 1));
  await page.getByRole("button", { name: /Verificar conta|Verify account/i }).click();

  await expect(page).toHaveURL(/\/account$/);
  expect(documentNavigations).toContain("/account");
  expect(await page.evaluate(() => sessionStorage.getItem("marketlift-pending-user"))).toBeNull();
});

test("registration API errors stay on the form without a global page crash", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApi(page);
  await page.route("http://127.0.0.1:8123/api/v1/auth/register/", (route) =>
    respond(route, { detail: "Email already registered" }, 409),
  );
  await page.goto("/register");
  await page.locator("#register-name").fill("New Tester");
  await page.locator("#register-email").fill("newtester@example.invalid");
  await page.locator("#register-phone").fill("11987654321");
  await page.locator("#register-password").fill("Example!pass12");
  await page.locator("#register-confirm").fill("Example!pass12");
  await page.locator("input[type=checkbox]").check();
  await page.locator('button[type="submit"]').click();
  await expect(page.getByRole("alert").filter({ hasText: "Email already registered" })).toBeVisible();
  await expect(page).toHaveURL(/\/register$/);
});
