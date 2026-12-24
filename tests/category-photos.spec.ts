import { expect, test, type Page } from "@playwright/test";
import { mockApi, respond } from "./fixtures";
import { readFileSync } from "node:fs";
const registry = JSON.parse(readFileSync(new URL("../src/components/categories/category-photos.json", import.meta.url), "utf8")) as Record<string, {src: string}>;

const roots = ["properties","land","home","agriculture","electronics","business","vehicles","property","home-furniture-appliances","fashion","beauty-personal-care","babies-kids","animals-pets","food-agriculture-farming","jobs","services","repair-construction","business-industry","leisure-activities","other"];
const localIds = ["properties", "land", "home", "agriculture", "business", "other"];
const category = (id: string, subcategories: unknown[] = []) => ({
  id, name: id === "vehicles" ? "Vehicles" : id === "vehicle-accessories" ? "Vehicle accessories" : id === "unknown-category" ? "Unreviewed category" : id,
  active: true, icon: "PackageSearch",
  // The API used to return an identical inherited photo for multiple rows.
  imageUrl: "https://assets.marketlift.com.br/categories/photographic/v1/electronics.webp",
  subcategories, fields: [], pricing: { mode: "required", label: "Price" }, condition: { enabled: true, options: ["Used"] },
});
const catalog = [...roots.map(id => category(id, id === "vehicles" ? [category("vehicle-accessories")] : [])), category("unknown-category")];

async function setup(page: Page, width: number, signedIn = false) {
  await page.setViewportSize({ width, height: 844 });
  await page.addInitScript(() => localStorage.setItem("marketlift-locale", "en"));
  await mockApi(page, signedIn);
  await page.route("**/graphql/**", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    return respond(route, { data: {
      categories: catalog, category: catalog[0], featuredListings: [], recentListings: [],
      verifiedSellers: [], mySavedListingIds: [], unreadMessageCount: 0, unreadNotificationCount: 0,
    } });
  });
  // Stub existing externally hosted artwork only; new bundled photos load
  // through the real application static handler.
  await page.route("https://assets.marketlift.com.br/categories/photographic/v1/**", route =>
    route.fulfill({ status: 200, contentType: "image/webp", path: "public/images/categories/other.webp" }));
}

for (const width of [390, 1363]) {
  test(`category cards show distinct photographs instead of icons at ${width}px`, async ({ page }) => {
    await setup(page, width);
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("[data-category-artwork]")).toHaveCount(catalog.length);
    if (width === 390) {
      await page.getByRole("button", { name: "All categories", exact: true }).click();
    }
    for (const id of localIds) {
      const tile = page.locator(`[data-category-artwork="${id}"]`);
      await tile.scrollIntoViewIfNeeded();
      const img = tile.locator("img");
      await expect(img).toBeVisible();
      await expect.poll(() => img.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
      expect(new URL((await img.getAttribute("src"))!, page.url()).pathname).toBe(registry[id].src);
      await expect(tile.locator("svg")).toHaveCount(0);
    }
    const imgSrcs = await page.locator("[data-category-artwork] img").evaluateAll(imgs => imgs.map(img => img.getAttribute("src")));
    expect(imgSrcs).toHaveLength(roots.length);
    expect(new Set(imgSrcs).size).toBe(roots.length);
    const unknown = page.locator('[data-category-artwork="unknown-category"]');
    await expect(unknown.locator("svg,img")).toHaveCount(0);
    await expect(page.locator('a[href="/category/unknown-category"]').filter({ has: unknown })).toContainText("Unreviewed category");
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });

  test(`posting category picker uses the correct child photograph at ${width}px`, async ({ page }) => {
    await setup(page, width, true);
    await page.goto("/selling/listings/new");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await page.getByRole("button", { name: "Choose a category", exact: true }).click();
    const options = page.locator("#marketlift-category-options");
    await expect(options).toBeVisible();
    await options.getByRole("button", { name: "Vehicles", exact: true }).click();
    const child = options.locator('[data-category-thumbnail="vehicle-accessories"]');
    expect(new URL((await child.locator("img").getAttribute("src"))!, page.url()).pathname).toBe("/images/categories/vehicle-accessories.webp");
    await expect.poll(() => child.locator("img").evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await expect(child.locator("svg")).toHaveCount(0);
    await options.getByRole("button", { name: /^Vehicle accessories$/i }).click();
    await expect(options).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Vehicles \/ Vehicle accessories/i })).toBeVisible();
  });
}
