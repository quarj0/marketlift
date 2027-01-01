import { createServer, type Server } from "node:http";
import { expect, test, type Page } from "@playwright/test";
import { categories, listing, market, user } from "./fixtures";

// Keep synthetic requests outside production service-worker caching.
test.use({ serviceWorkers: "block" });

const sellerId = "33333333-3333-4333-8333-333333333333";
const free = { id: "free", name: "Free", countryCode: "BR", currency: "BRL", monthlyPrice: 0, yearlyPrice: 0, listingLimit: 15, promotionCredits: 0, features: ["5 active listings", "Standard visibility"], visibilityWeight: 1, active: true };
const plans = [
  free,
  { ...free, id: "basic", name: "Basic", monthlyPrice: 39.9, yearlyPrice: 399, listingLimit: 50, features: ["25 active listings", "Basic performance statistics"] },
  { ...free, id: "pro", name: "Pro", monthlyPrice: 89.9, yearlyPrice: 899, listingLimit: 200, promotionCredits: 4, features: ["100 active listings", "Priority visibility"] },
  { ...free, id: "business", name: "Business", monthlyPrice: 199.9, yearlyPrice: 1999, listingLimit: 600, promotionCredits: 12, features: ["300+ active listings", "600+ active listings", "Business storefront"] },
];
const seller = { id: sellerId, name: "Large store", verified: false, memberSince: "2026-01-01T00:00:00Z", activeListings: 600, sellerType: "business", location: { city: "São Paulo", state: "São Paulo", stateCode: "SP" } };
const listings = Array.from({ length: 600 }, (_, i) => ({
  ...listing(String(i + 1), "São Paulo"),
  slug: `catalog-item-${i + 1}`, title: `Catalog item ${i + 1}`,
  status: "published", seller,
}));
const requests: Array<{ offset: number; limit: number; sellerId: string }> = [];

function pageResponse(query: string, variables: Record<string, unknown>) {
  if (query.includes("SellerProfileSeller") || query.includes("SellerProfileBio")) return { data: { seller } };
  if (query.includes("SellerProfileReviews")) return { data: { sellerReviews: [] } };
  if (query.includes("SellerProfileListings")) {
    if (!query.includes('sort: "newest"') || variables.sellerId !== sellerId || variables.limit !== 25 ||
      typeof variables.offset !== "number" || variables.offset < 0 || variables.offset % 24 !== 0) {
      return { errors: [{ message: "Unsafe storefront page query" }] };
    }
    requests.push({ offset: variables.offset, limit: 25, sellerId });
    return { data: { listings: listings.slice(variables.offset, variables.offset + 25) } };
  }
  return { data: { categories, mySavedListingIds: [], unreadMessageCount: 0, unreadNotificationCount: 0 } };
}

// Real loopback HTTP instead of interception: WebKit can stall a concurrent
// fulfilled GraphQL request, and the seller's first page is server-rendered.
// Each test resets the fixture state before navigation; no live API is used.
let fixture: Server;
let locale: "en" | "pt-BR" = "en";
let scenario: { canSell?: boolean; limits?: typeof plans } = {};
function graphResponse(query: string, variables: Record<string, unknown>) {
  if (query.includes("query SellerPlans")) return { data: { sellerPlans: scenario.limits ?? plans } };
  if (query.includes("query MySubscription")) return { data: { mySubscription: null, mySellerPlan: free } };
  if (query.includes("query MyPayments")) return { data: { myPayments: [] } };
  if (query.includes("myAccountSettings")) return { data: { myAccountSettings: { language: locale } } };
  if (query.includes("query SellingDashboard")) return { data: {
    mySellingDashboard: { active: 13, drafts: 4, underReview: 1, views: 0, messages: 0,
      plan: { code: "free", name: "Free", limit: 15, used: 14 }, recentListings: [] }, myListings: [],
  } };
  return pageResponse(query, variables);
}

test.beforeAll(async () => {
  fixture = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://127.0.0.1:8123");
      const origin = req.headers.origin;
      if (origin && /^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Access-Control-Allow-Credentials", "true");
        res.setHeader("Access-Control-Allow-Headers", "content-type,x-csrftoken");
        res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
      }
      if (req.method === "OPTIONS") { res.writeHead(204).end(); return; }
      let body: unknown = {};
      if (url.pathname === "/graphql/") {
        if (req.method === "POST") {
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(Buffer.from(chunk));
          const request = JSON.parse(Buffer.concat(chunks).toString());
          body = graphResponse(request.query ?? "", request.variables ?? {});
        } else body = graphResponse(url.searchParams.get("query") ?? "", JSON.parse(url.searchParams.get("variables") ?? "{}"));
      } else if (url.pathname.includes("/session/")) {
        body = { authenticated: true, user: { ...user, countryCode: "BR", sellerProfile: scenario.canSell === false ? null : user.sellerProfile } };
      } else if (url.pathname.includes("/csrf/")) body = { csrfToken: "test" };
      else if (url.pathname.includes("/market/")) body = { active: market, enabledMarkets: [market], payments: { enabled: false }, identityVerification: { enabled: false } };
      else if (url.pathname.includes("/locations/")) body = [];
      else if (url.pathname.includes("/search/")) body = { results: [], totalCount: 0, nextCursor: null };
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      const payload = JSON.stringify(body);
      res.setHeader("Content-Length", Buffer.byteLength(payload));
      res.setHeader("Connection", "close");
      res.end(payload);
    } catch { res.writeHead(400).end(); }
  });
  await new Promise<void>((resolve, reject) => {
    fixture.on("upgrade", (_req, socket) => socket.destroy());
    fixture.once("error", reject);
    fixture.listen(8123, "127.0.0.1", resolve);
  });
});
test.afterAll(async () => {
  fixture?.closeAllConnections();
  await new Promise<void>((resolve) => fixture?.close(() => resolve()) ?? resolve());
});

async function sellerMock(page: Page, lang: "en" | "pt-BR", options: { canSell?: boolean; limits?: typeof plans } = {}) {
  locale = lang;
  scenario = options;
  await page.addInitScript((value) => window.localStorage.setItem("marketlift-locale", value), lang);
}

for (const [lang, width] of [["en", 1363], ["pt-BR", 390]] as const) {
  test(`authoritative plan caps and slots (${lang}, ${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await sellerMock(page, lang);
    await page.goto("/selling/plan");
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    for (const count of [15, 50, 200, 600]) {
      await expect(page.getByText(lang === "en" ? `Up to ${count} active listings` : `Até ${count} anúncios ativos`, { exact: true })).toBeVisible();
    }
    await expect(page.getByText(/^(?:5|25|100|300\+|600\+) (?:active listings|anúncios ativos)$/)).toHaveCount(0);
    await expect(page.getByText(lang === "en" ? "Business storefront" : "Vitrine comercial", { exact: true })).toBeVisible();
    await page.goto("/selling");
    await expect(page.getByText(lang === "en" ? "1 slot(s) available" : "1 vaga(s) disponível(is)", { exact: true })).toBeVisible();
  });

  test(`onboarding follows returned Free capacity (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    // A distinct cap guards against replacing one hardcoded number with another.
    await sellerMock(page, lang, { canSell: false, limits: [{ ...free, listingLimit: 17 }] });
    await page.goto("/selling/start");
    await expect(page.getByText(lang === "en" ? "Start with up to 17 active listings." : "Comece com até 17 anúncios ativos.", { exact: true })).toBeVisible();
  });

  test(`unavailable onboarding catalog never guesses capacity (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await sellerMock(page, lang, { canSell: false, limits: [] });
    await page.goto("/selling/start");
    await expect(page.getByText(lang === "en" ? "Start selling for free and view your current plan limits in your seller account." : "Comece a vender de graça e consulte os limites atuais do seu plano na sua conta de vendedor.", { exact: true })).toBeVisible();
  });

  test(`large storefront stays bounded beyond old 100-item cap (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await sellerMock(page, lang);
    test.setTimeout(90_000);
    requests.length = 0;
    await page.goto(`/seller/${sellerId}`);
    // The first 24 rows arrive in server HTML; wait for actual session
    // hydration before sending the first client-only page-control click.
    await expect(page.getByRole("button", { name: /^(?:Save|Salvar) Catalog item 1$/ })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    const region = page.locator('section[aria-labelledby="seller-listings-heading"]');
    const next = region.getByRole("button", { name: /Next listings|Próximos anúncios/ });
    const prev = region.getByRole("button", { name: /Previous listings|Anúncios anteriores/ });
    await expect(region.locator("article")).toHaveCount(24);
    await expect(prev).toBeDisabled();
    await expect(region.getByRole("link", { name: /Catalog item 1$/ }).first()).toBeVisible();
    for (let i = 1; i < 25; i++) {
      await next.click();
      await expect(region.getByRole("status").filter({ hasText: new RegExp(`(?:Page|Página) ${i + 1}$`) })).toBeVisible();
      await expect(region.locator("article")).toHaveCount(24);
      await expect(region.getByRole("link", { name: new RegExp(`Catalog item ${i * 24 + 1}$`) }).first()).toBeVisible();
    }
    expect(requests.map(r => r.offset)).toContain(120);
    expect(requests.map(r => r.offset)).toContain(576);
    expect(requests.every(r => r.limit === 25 && r.sellerId === sellerId)).toBeTruthy();
    await expect(region.getByRole("link", { name: /Catalog item 600$/ }).first()).toBeVisible();
    await expect(next).toBeDisabled();
    await prev.click();
    await expect(region.getByRole("link", { name: /Catalog item 553$/ }).first()).toBeVisible();
    await expect(region.locator("article")).toHaveCount(24);
  });
}
