import { createHash } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { categories, listing, mockApi, respond } from "./fixtures";

const originalTitle = "Bicicleta azul";
const originalDescription = "Bicicleta em boas condições — usada pouco. 🚲";
const translatedTitle = "Blue bicycle";
const translatedDescription = "Bicycle in good condition — lightly used. 🚲";
const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const revision = createHash("sha256").update(JSON.stringify([originalTitle, originalDescription]), "utf8").digest("hex");
const item = {
  ...listing(id, "São Paulo"),
  id, slug: "blue-bike", status: "published", title: originalTitle,
  description: originalDescription, translationRevision: revision,
};
type TranslationRequest = { listingIds: string[]; targetLocale: "en" | "pt-BR"; mode: "summary" | "detail" };

async function setup(page: Page, width: number, published = true, signedIn = false) {
  await page.setViewportSize({ width, height: 844 });
  await page.addInitScript(() => localStorage.setItem("marketlift-locale", "en"));
  await mockApi(page, signedIn);
  await page.route("**/api/v1/search/listings/**", route => respond(route, {
    results: [item], totalCount: 1, nextCursor: null,
  }));
  await page.route("**/graphql/**", route => {
    if (route.request().method() !== "POST") return route.fallback();
    const query = route.request().postDataJSON()?.query ?? "";
    if (query.includes("query Listing(")) {
      // No GraphQL schema change required: full original fields identify revision.
      const fullItem = { ...item, translationRevision: undefined };
      return respond(route, { data: { listing: { ...fullItem, status: published ? "published" : "draft" } } });
    }
    if (query.includes("query ListingCommerce(")) return respond(route, { data: { listingCommerce: { mode: "disabled", checkoutEnabled: false, fulfillmentMethods: [], reasons: [] } } });
    if (query.includes("query MySavedListings")) return respond(route, { data: { mySavedListings: [item] } });
    return respond(route, { data: { categories, similarListings: [], sellerReviews: [], mySavedListingIds: [],
      featuredListings: [], recentListings: [], verifiedSellers: [],
      unreadMessageCount: 0, unreadNotificationCount: 0 } });
  });
}

for (const width of [390, 1363]) {
  test(`visible public summary and cached original toggle (${width}px)`, async ({ page }) => {
    await setup(page, width);
    const requests: TranslationRequest[] = [];
    let release: () => void = () => {};
    const delayed = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/api/v1/listing-translations/", async route => {
      if (route.request().method() !== "POST") return route.fallback();
      const body = route.request().postDataJSON() as TranslationRequest;
      requests.push(body);
      expect(Object.keys(body).sort()).toEqual(["listingIds", "mode", "targetLocale"]);
      expect(route.request().headers()["authorization"]).toBeUndefined();
      expect(route.request().headers()["cookie"]).toBeUndefined();
      await delayed;
      await respond(route, { translations: [{ listingId: id, sourceRevision: revision, targetLocale: body.targetLocale,
        title: body.targetLocale === "en" ? translatedTitle : originalTitle }] });
    });
    await page.goto("/search");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    const original = page.getByRole("link", { name: originalTitle, exact: true });
    await original.scrollIntoViewIfNeeded();
    await expect(original).toBeVisible();
    await expect.poll(() => requests.length).toBe(1);
    expect(requests[0]).toEqual({ listingIds: [id], mode: "summary", targetLocale: "en" });
    release();
    const card = page.locator("article").filter({ has: page.locator('a[href="/listing/blue-bike"]') });
    await expect(card.getByRole("link", { name: translatedTitle, exact: true })).toBeVisible();
    await card.getByRole("button", { name: "Show original" }).click();
    await expect(original).toBeVisible();
    await card.getByRole("button", { name: "Show translation" }).click();
    await expect(card.getByRole("link", { name: translatedTitle, exact: true })).toBeVisible();
    expect(requests.length).toBe(1);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });

  test(`detail exact revision, late locale response and original (${width}px)`, async ({ page }) => {
    await setup(page, width);
    const requests: TranslationRequest[] = [];
    let release: () => void = () => {};
    const delayed = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/api/v1/listing-translations/", async route => {
      if (route.request().method() !== "POST") return route.fallback();
      const body = route.request().postDataJSON() as TranslationRequest;
      requests.push(body);
      if (body.targetLocale === "en") await delayed;
      await respond(route, { translations: [{ listingId: id, sourceRevision: revision, targetLocale: body.targetLocale,
        title: body.targetLocale === "en" ? translatedTitle : originalTitle,
        description: body.targetLocale === "en" ? translatedDescription : originalDescription }] });
    });
    await page.goto("/listing/blue-bike");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { name: originalTitle })).toBeVisible();
    await expect.poll(() => requests.some(r => r.mode === "detail" && r.targetLocale === "en")).toBe(true);
    await page.getByRole("button", { name: "Language: English" }).click();
    await page.getByRole("menuitemradio", { name: /PT.*Português/ }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
    await expect.poll(() => requests.some(r => r.mode === "detail" && r.targetLocale === "pt-BR")).toBe(true);
    release();
    await expect(page.getByRole("heading", { name: originalTitle })).toBeVisible();
    await expect(page.getByRole("heading", { name: translatedTitle })).toHaveCount(0);
    await page.getByRole("button", { name: "Idioma: Português (Brasil)" }).click();
    await page.getByRole("menuitemradio", { name: /EN.*English/ }).click();
    await expect(page.getByRole("heading", { name: translatedTitle })).toBeVisible();
    await expect(page.getByText(translatedDescription, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Show original" }).click();
    await expect(page.getByRole("heading", { name: originalTitle })).toBeVisible();
    await expect(page.getByText(originalDescription, { exact: true })).toBeVisible();
    expect(requests.filter(r => r.mode === "detail" && r.targetLocale === "en")).toHaveLength(1);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("error, stale revision and absent translations keep public original text; literal text is safe", async ({ page }) => {
  await setup(page, 390);
  let response: "failure" | "stale" | "literal" | "missing" | "foreign" | "wrongLocale" = "failure";
  let called = 0;
  await page.route("**/api/v1/listing-translations/", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    called++;
    if (response === "failure") return respond(route, {}, 503);
    const body = route.request().postDataJSON() as TranslationRequest;
    if (response === "missing") return respond(route, { translations: [] });
    return respond(route, { translations: [{ listingId: response === "foreign" ? "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" : id, sourceRevision: response === "stale" ? "a".repeat(64) : revision,
      targetLocale: response === "wrongLocale" ? "pt-BR" : body.targetLocale, title: "<img src=x onerror=alert(1)>", description: translatedDescription }] });
  });
  for (const result of ["failure", "stale", "foreign", "wrongLocale", "missing", "literal"] as const) {
    response = result;
    const prior = called;
    await page.goto("/listing/blue-bike");
    await expect.poll(() => called).toBeGreaterThan(prior);
    if (result === "literal") {
      await expect(page.getByRole("heading", { name: "<img src=x onerror=alert(1)>" })).toBeVisible();
      await expect(page.locator("img[src=x]")).toHaveCount(0);
    } else {
      await expect(page.getByRole("heading", { name: originalTitle })).toBeVisible();
      await expect(page.getByRole("button", { name: "Show original" })).toHaveCount(0);
    }
  }
});

test("draft detail and account pages never request content translation", async ({ page }) => {
  await setup(page, 390, false, true);
  let called = 0;
  await page.route("**/api/v1/listing-translations/", route => {
    if (route.request().method() !== "POST") return route.fallback();
    called++;
    return respond(route, { translations: [] });
  });
  await page.goto("/listing/blue-bike");
  await expect(page.getByRole("heading", { name: originalTitle })).toBeVisible();
  await page.waitForTimeout(300);
  expect(called).toBe(0);
  await page.goto("/account/saved");
  await page.getByRole("link", { name: originalTitle, exact: true }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("link", { name: originalTitle, exact: true })).toBeVisible();
  await page.waitForTimeout(300);
  expect(called).toBe(0);
});

test("search schedules only visible revisioned cards and bounds each summary batch", async ({ page }) => {
  await setup(page, 390);
  const rows = Array.from({ length: 24 }, (_, index) => ({
    ...item,
    id: `aaaaaaaa-aaaa-4aaa-8aaa-${index.toString(16).padStart(12, "0")}`,
    slug: `bike-${index}`,
    title: `Bicicleta ${index}`,
    // Legacy results without an authoritative revision must remain untouched.
    translationRevision: index === 0 ? undefined : revision,
  }));
  await page.route("**/api/v1/search/listings/**", route => respond(route, {
    results: rows, totalCount: rows.length, nextCursor: null,
  }));
  const requests: TranslationRequest[] = [];
  await page.route("**/api/v1/listing-translations/", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    const body = route.request().postDataJSON() as TranslationRequest;
    requests.push(body);
    return respond(route, { translations: [] });
  });
  await page.goto("/search");
  await page.getByRole("link", { name: "Bicicleta 1", exact: true }).scrollIntoViewIfNeeded();
  await expect.poll(() => requests.flatMap(r => r.listingIds).includes(rows[1].id)).toBe(true);
  expect(requests.flatMap(r => r.listingIds)).not.toContain(rows[0].id);
  expect(requests.flatMap(r => r.listingIds)).not.toContain(rows[23].id);
  await page.getByRole("link", { name: "Bicicleta 23", exact: true }).scrollIntoViewIfNeeded();
  await expect.poll(() => requests.flatMap(r => r.listingIds).includes(rows[23].id)).toBe(true);
  expect(requests.every(r => r.mode === "summary" && r.listingIds.length <= 20)).toBe(true);
});

test("explicit pending translations refresh in place while other fields remain original", async ({ page }) => {
  await setup(page, 390);
  let requested = 0;
  await page.route("**/api/v1/listing-translations/", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    const body = route.request().postDataJSON() as TranslationRequest;
    requested++;
    await respond(route, { translations: [{
      listingId: id, sourceRevision: revision, targetLocale: body.targetLocale,
      ...(requested === 1 ? { pending: true } : { title: translatedTitle, description: translatedDescription }),
    }] });
  });
  await page.goto("/listing/blue-bike");
  await expect(page.getByRole("heading", { name: originalTitle })).toBeVisible();
  await expect.poll(() => requested).toBe(1);
  await expect(page.getByRole("heading", { name: translatedTitle })).toBeVisible({ timeout: 12_000 });
  expect(requested).toBe(2);
  await expect(page.getByRole("button", { name: "Show original" })).toBeVisible();
});

test("pending poll is bounded and stops for a hidden card", async ({ page }) => {
  test.setTimeout(75_000);
  await setup(page, 390);
  let requests = 0;
  await page.route("**/api/v1/listing-translations/", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    const body = route.request().postDataJSON() as TranslationRequest;
    requests++;
    await respond(route, { translations: [{ listingId: id, sourceRevision: revision,
      targetLocale: body.targetLocale, pending: true }] });
  });
  await page.goto("/search");
  await page.getByRole("link", { name: originalTitle, exact: true }).scrollIntoViewIfNeeded();
  await expect.poll(() => requests).toBe(1);
  // A visible result can scroll offscreen; it must stop polling then.
  const card = page.locator("article").filter({ has: page.getByRole("link", { name: originalTitle, exact: true }) });
  await card.evaluate(element => { element.style.display = "none"; });
  await page.waitForTimeout(4_500);
  expect(requests).toBe(1);
  // Switching routes unmounts the old observer and query.
  await page.goto("/about");
  await page.waitForTimeout(4_500);
  expect(requests).toBe(1);

  // Always-pending detail is capped to initial lookup + 3 polls, even while visible.
  await page.goto("/listing/blue-bike");
  await expect(page.getByRole("heading", { name: originalTitle })).toBeVisible();
  await expect.poll(() => requests, { timeout: 18_000 }).toBe(5);
  await page.waitForTimeout(4_500);
  expect(requests).toBe(5);
  await expect(page.getByRole("heading", { name: originalTitle })).toBeVisible();
});
