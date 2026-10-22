import { expect, test } from "@playwright/test";
import { mockApi } from "./fixtures";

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
