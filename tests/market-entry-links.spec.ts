import { test, expect } from "@playwright/test";
import { mockApi, market, respond } from "./fixtures";

const ghana = {
  ...market,
  code: "GH",
  countryCode: "GH",
  countryName: "Ghana",
  dialCode: "+233",
  locale: "en-GH",
  currency: "GHS",
  currencySymbol: "GH₵",
  paymentProvider: "paystack",
  identityLabel: "Ghana Card",
  identityKey: "national_id",
  locationMode: "geocoder",
};

test("country-entry link selects Ghana and persists after navigation", async ({ page }) => {
  await mockApi(page);
  await page.route("http://127.0.0.1:8123/api/v1/market/", (route) =>
    respond(route, {
      active: market,
      enabledMarkets: [market, ghana],
      payments: { enabled: false },
      identityVerification: { enabled: false },
    }),
  );
  await page.goto("/?market=GH");
  await expect.poll(() =>
    page.evaluate(() => document.documentElement.dataset.market),
  ).toBe("GH");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("__m"))).toBe("GH");
  await page.goto("/about");
  await expect.poll(() =>
    page.evaluate(() => document.documentElement.dataset.market),
  ).toBe("GH");

  // An explicit manual selection overrides the entry-link market.
  await page.goto("/?market=GH");
  await page.getByRole("button", { name: "Marketplace country: Ghana" }).click();
  await page.getByRole("button", { name: /Brasil/ }).click();
  await expect(page).not.toHaveURL(/market=GH/);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("__m"))).toBe("BR");
});

test("unknown country entry-link code is not persisted", async ({ page }) => {
  await mockApi(page);
  await page.goto("/?market=ZZ");
  await expect.poll(() =>
    page.evaluate(() => document.documentElement.dataset.market),
  ).toBe("BR");
  await expect(page.evaluate(() => localStorage.getItem("__m"))).resolves.toBeNull();
});
