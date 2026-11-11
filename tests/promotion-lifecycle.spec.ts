import { expect, test, type Page } from "@playwright/test";
import { categories, listing, market, mockApi, respond, user } from "./fixtures";

async function setup(page: Page, options: { paid?: boolean; failRefresh?: boolean } = {}) {
  await mockApi(page, true);
  const billingMarket = { ...market, paymentsEnabled: true, paymentProvider: "stripe", paymentMethods: ["card"] };
  const state = { paid: options.paid || false, failRefresh: options.failRefresh || false, refreshes: 0, checkouts: 0 };
  await page.route("http://127.0.0.1:8123/api/v1/market/", route => respond(route, { active: billingMarket, enabledMarkets: [billingMarket], payments: { enabled: true }, commerce: { enabled: false } }));
  await page.route("http://127.0.0.1:8123/api/v1/auth/session/", route => respond(route, { authenticated: true, user: { ...user, countryCode: "BR" } }));
  await page.route("http://127.0.0.1:8123/graphql/**", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    const { query } = route.request().postDataJSON();
    const item = { ...listing("promoted", "São Paulo"), title: "Promoted item", status: "published", featured: state.paid, topSearch: state.paid, urgent: state.paid, homepage: state.paid };
    const payment = () => ({ id: "payment-one", reference: "ML-PROMOTION", sellerId: "seller", purpose: "promotion", method: "card", status: state.paid ? "paid" : "pending", amount: 19.9, currency: "BRL", provider: "stripe", providerOrderId: "cs_test", checkoutData: {}, listingId: "promoted", promotionId: "featured", createdAt: "2026-10-24T10:00:00Z" });
    if (query.includes("createPromotionPayment")) state.checkouts++;
    if (query.includes("mutation RefreshPayment")) {
      state.refreshes++;
      if (state.failRefresh) return respond(route, { errors: [{ message: "Stripe is temporarily unavailable." }] });
      state.paid = true;
      return respond(route, { data: { refreshPayment: payment() } });
    }
    if (query.includes("query MyPayments")) return respond(route, { data: { myPayments: [payment()] } });
    if (query.includes("query MyListings")) return respond(route, { data: { myListings: [item] } });
    if (query.includes("query SellerVerificationOverview")) return respond(route, { data: { sellerVerificationOverview: { tier1: null, tier2: null, detailsAvailable: true, paymentsAvailable: true, paymentIdentityVerified: false } } });
    return respond(route, { data: { categories, mySavedListingIds: [], unreadMessageCount: 0, unreadNotificationCount: 0 } });
  });
  return state;
}

const labels = [/^Destaque$|^Featured$/, /Topo da busca|Top of Search/, /^Urgente$|^Urgent$/, /Destaque na página inicial|Homepage Featured/];

test("all promotion badges come from the server and survive seller listing reload", async ({ page }) => {
  await setup(page, { paid: true });
  await page.goto("/selling/listings");
  for (const label of labels) await expect(page.getByText(label)).toBeVisible();
  await page.reload();
  for (const label of labels) await expect(page.getByText(label)).toBeVisible();
});

test("Stripe return verifies payment and reloads active promotions without another purchase", async ({ page }) => {
  const state = await setup(page);
  await page.goto("/selling/listings?promotionPayment=payment-one");
  await expect(page.getByRole("status").filter({ hasText: /promoção está ativa|promotion is active/ })).toBeVisible();
  for (const label of labels) await expect(page.getByText(label)).toBeVisible();
  await expect(page).not.toHaveURL(/promotionPayment/);
  expect(state.refreshes).toBeGreaterThan(0);
  expect(state.checkouts).toBe(0);
});

test("payment history recovers paid promotions even while payout identity is unverified", async ({ page }) => {
  const state = await setup(page);
  await page.goto("/selling/payments");
  const history = page.getByRole("region", { name: /Histórico de pagamentos|Payment history/ });
  await expect(history.getByText(/Pago|Paid/, { exact: true })).toBeVisible();
  await expect(history.getByRole("button", { name: /Atualizar|Refresh/ })).toHaveCount(0);
  expect(state.refreshes).toBeGreaterThan(0);
  expect(state.checkouts).toBe(0);
});

test("failed provider refresh preserves pending state and offers an explicit retry", async ({ page }) => {
  const state = await setup(page, { failRefresh: true });
  await page.goto("/selling/payments");
  const history = page.getByRole("region", { name: /Histórico de pagamentos|Payment history/ });
  await expect(history.getByText(/Pendente|Pending/, { exact: true })).toBeVisible();
  await expect.poll(() => state.refreshes).toBeGreaterThan(0);
  state.failRefresh = false;
  await history.getByRole("button", { name: /Atualizar|Refresh/ }).click();
  await expect(history.getByText(/Pago|Paid/, { exact: true })).toBeVisible();
  expect(state.checkouts).toBe(0);
});

test("public search cards display badges for all four active promotion products", async ({ page }) => {
  await setup(page, { paid: true });
  await page.route("**/api/v1/search/listings/**", route => respond(route, { results: [{ ...listing("promoted", "São Paulo"), featured: true, topSearch: true, urgent: true, homepage: true }], totalCount: 1, nextCursor: null }));
  await page.goto("/search");
  const card = page.locator("article").filter({ hasText: "Samsung promoted" });
  for (const label of labels) await expect(card.getByText(label)).toBeVisible();
});

test("older listing APIs remain usable while the backend deployment catches up", async ({ page }) => {
  await setup(page);
  let compatibleRequests = 0;
  await page.route("http://127.0.0.1:8123/graphql/**", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    const { query } = route.request().postDataJSON();
    if (!query.includes("query MyListings")) return route.fallback();
    if (query.includes("topSearch")) return respond(route, { errors: [{ message: 'Cannot query field "topSearch" on type "ListingType".' }] });
    expect(query).not.toContain("homepage");
    compatibleRequests++;
    return respond(route, { data: { myListings: [{ ...listing("legacy", "São Paulo"), status: "published", featured: true }] } });
  });
  await page.goto("/selling/listings");
  await expect(page.getByText("Samsung legacy", { exact: true })).toBeVisible();
  await expect(page.getByText(/^Destaque$|^Featured$/)).toBeVisible();
  expect(compatibleRequests).toBeGreaterThan(0);
});

test("payment history can resume a recovered checkout without another purchase", async ({ page }) => {
  const state = await setup(page);
  let refreshes = 0;
  await page.route("http://127.0.0.1:8123/graphql/**", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    const { query } = route.request().postDataJSON();
    const payment = {
      id: "payment-one", reference: "ML-PENDING", purpose: "subscription", method: "card",
      status: "pending", amount: 39.9, currency: "BRL", provider: "stripe",
      providerOrderId: "cs_recovered", planId: "pro", billingCycle: "monthly",
      checkoutData: refreshes > 1 ? { authorization_url: "https://checkout.stripe.com/c/pay/cs_recovered" } : {},
      createdAt: "2026-11-11T10:00:00Z",
    };
    if (query.includes("query MyPayments")) return respond(route, { data: { myPayments: [payment] } });
    if (query.includes("mutation RefreshPayment")) {
      refreshes++;
      return respond(route, { data: { refreshPayment: { ...payment, checkoutData: refreshes > 1 ? { authorization_url: "https://checkout.stripe.com/c/pay/cs_recovered" } : {} } } });
    }
    return route.fallback();
  });
  await page.goto("/selling/payments");
  const history = page.getByRole("region", { name: /Histórico de pagamentos|Payment history/ });
  await expect(history.getByText(/Pendente|Pending/, { exact: true })).toBeVisible();
  await expect.poll(() => refreshes).toBe(1);
  await history.getByRole("button", { name: /Atualizar|Refresh/ }).click();
  const resume = history.getByRole("link", { name: /Continuar pagamento|Continue payment/ });
  await expect(resume).toHaveAttribute("href", "https://checkout.stripe.com/c/pay/cs_recovered");
  await expect(resume).toHaveAttribute("rel", "noopener noreferrer");
  expect(state.checkouts).toBe(0);
});
