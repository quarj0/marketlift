import { expect, test } from "@playwright/test";
import { market, mockApi, respond } from "./fixtures";

// Verify responsive behavior across common Android, iPhone, and small tablets.
// These browser-emulated sizes cannot replace real Safari/iOS testing.
for (const width of [360, 390, 430, 768]) {
  test(`marketplace search stays usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 840 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await mockApi(page);
    await page.goto("/search");
    await expect(page.locator("h1").first()).toBeVisible();

    const pageWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(pageWidth).toBeLessThanOrEqual(width);
  });
}

test("mobile navigation is reachable with touch-sized action", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApi(page);
  await page.goto("/about");
  const menu = page.getByRole("button", { name: /Abrir menu|Open menu/ });
  await expect(menu).toBeVisible();
  const box = await menu.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeGreaterThanOrEqual(40);
  expect(box!.height).toBeGreaterThanOrEqual(40);
  await menu.click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("changing Ghana and Brazil on a phone preserves the current page and search draft", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => window.localStorage.setItem("__m", "GH"));
  await mockApi(page);
  await page.route("http://127.0.0.1:8123/api/v1/market/", (route) =>
    respond(route, {
      active: market,
      enabledMarkets: [
        { ...market, countryName: "Brazil" },
        {
          ...market,
          code: "GH", countryCode: "GH", countryName: "Ghana",
          dialCode: "+233", locale: "en-GH", currency: "GHS", currencySymbol: "GH₵",
          locationMode: "geocoder", paymentProvider: "paystack",
          paymentMethods: ["card", "mobile_money"], identityLabel: "Ghana Card",
          identityKey: "national_id",
        },
      ],
      payments: { enabled: false },
      identityVerification: { enabled: false },
    }),
  );

  const hydrationErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && /hydration|did not match|server rendered/i.test(message.text())) {
      hydrationErrors.push(message.text());
    }
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Marketplace country: Ghana" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  const searchDraft = page.locator("main form input").first();
  await searchDraft.fill("Samsung Galaxy");
  await page.getByRole("button", { name: "Marketplace country: Ghana" }).click();
  await page.getByRole("menuitem", { name: /BR.*Brazil/ }).click();
  await expect(page.getByRole("button", { name: "Marketplace country: Brazil" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  await expect(searchDraft).toHaveValue("Samsung Galaxy");
  await page.getByRole("button", { name: "Marketplace country: Brazil" }).click();
  await page.getByRole("menuitem", { name: /GH.*Ghana/ }).click();
  await expect(searchDraft).toHaveValue("Samsung Galaxy");
  await expect(page.getByRole("button", { name: "Marketplace country: Ghana" })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(hydrationErrors).toEqual([]);
});
