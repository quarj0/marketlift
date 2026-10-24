import { expect, test, type Page } from "@playwright/test";
import { categories, listing, market, mockApi, respond, user } from "./fixtures";

async function setup(page: Page, mode = "disabled", sellerEnabled = false) {
  await mockApi(page, true);
  const enabledMarket = { ...market, commerceEnabled: true, identityVerificationEnabled: true };
  await page.route("http://127.0.0.1:8123/api/v1/market/", (route) => respond(route, { active: enabledMarket, enabledMarkets: [enabledMarket], commerce: { enabled: true, provider: "stripe" }, identityVerification: { enabled: true } }));
  await page.route("http://127.0.0.1:8123/api/v1/auth/session/", (route) => respond(route, { authenticated: true, user: { ...user, countryCode: "BR" } }));
  await page.route("http://127.0.0.1:8123/graphql/**", (route) => {
    const query = (route.request().postDataJSON() as { query: string }).query;
    if (query.includes("query MyListings")) return respond(route, { data: { myListings: [{ ...listing("flash-drive", "São Paulo"), title: "Flash Drives", status: "published" }] } });
    if (query.includes("query CategoryCommercePolicy")) return respond(route, { data: { categoryCommercePolicy: { categoryId: "phones", mode, requiresVerifiedSeller: true, shippingAllowed: true, localDeliveryAllowed: true, pickupAllowed: true } } });
    if (query.includes("query ListingCommerce")) return respond(route, { data: { listingCommerce: { mode, sellerCheckoutEnabled: sellerEnabled, checkoutEnabled: false, stockQuantity: 2, fulfillmentMethods: ["pickup"], inspectionAllowed: true, requiresVerifiedSeller: true, reasons: ["seller_payment_identity_required", "seller_payments_not_active"] } } });
    if (query.includes("query SellerVerificationOverview")) return respond(route, { data: { sellerVerificationOverview: { tier1: { id: "first", status: "verified" }, tier2: null, detailsAvailable: true, paymentsAvailable: true, paymentIdentityVerified: false } } });
    return respond(route, { data: { categories, mySavedListingIds: [], unreadMessageCount: 0, unreadNotificationCount: 0 } });
  });
}

test("classified help explains direct payment and purchase protection on click", async ({ page }) => {
  await setup(page);
  await page.goto("/selling/online-sales");
  await page.getByText(/Somente classificado|Classified only/, { exact: false }).click();
  await expect(page.getByText(/não oferece pagamento online nem proteção|does not offer online payment or Marketlift purchase protection/)).toBeVisible();
});

test("saved checkout preference stays off while payment setup is pending", async ({ page }) => {
  await setup(page, "optional", false);
  await page.goto("/selling/online-sales");
  await expect(page.getByRole("checkbox").first()).not.toBeChecked();
  await expect(page.getByRole("link", { name: /Concluir verificação|Complete identity verification/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Concluir ativação|Complete Stripe setup/ })).toBeVisible();
});

test("payment identity requires consent before starting a hosted verification", async ({ page }) => {
  await setup(page);
  let receivedConsent = false;
  await page.route("http://127.0.0.1:8123/graphql/**", async (route) => {
    const body = route.request().postDataJSON() as { query: string; variables?: { consent?: boolean } };
    if (!body.query.includes("mutation StartPaymentIdentityVerification")) return route.fallback();
    receivedConsent = body.variables?.consent === true;
    return respond(route, { data: { startPaymentIdentityVerification: { id: "second", status: "pending", verificationUrl: "https://verify.didit.me/session/test" } } });
  });
  await page.route("https://verify.didit.me/**", (route) => route.fulfill({ contentType: "text/html", body: "Secure verification" }));
  await page.goto("/selling/verification");
  const start = page.getByRole("button", { name: /Verificar identidade com Didit|Verify identity with Didit/ });
  await expect(start).toBeDisabled();
  await page.getByRole("checkbox").check();
  await start.click();
  await expect(page).toHaveURL("https://verify.didit.me/session/test");
  expect(receivedConsent).toBe(true);
});

test("pending orders resume only a Stripe-hosted checkout", async ({ page }) => {
  await setup(page);
  let paymentUrl = "https://checkout.stripe.com/c/pay/test";
  await page.route("http://127.0.0.1:8123/graphql/**", (route) => {
    const body = route.request().postDataJSON() as { query: string };
    if (!body.query.includes("query MyOrders")) return route.fallback();
    return respond(route, { data: { myOrders: [{ id: "order-one", reference: "ML-TEST", status: "pending_payment", fulfillmentMethod: "pickup", totalCents: 2000, currency: "BRL", listingSnapshot: { title: "Flash drive" }, payment: { method: "card", status: "pending", checkoutData: { checkout_url: paymentUrl } } }] } });
  });
  await page.goto("/account/orders");
  await expect(page.getByRole("link", { name: /Continuar pagamento seguro|Continue secure payment/ })).toHaveAttribute("href", paymentUrl);
  paymentUrl = "https://example.com/fake-payment";
  await page.reload();
  await expect(page.getByRole("heading", { name: /Meus pedidos|My orders/ })).toBeVisible();
  await expect(page.getByText("ML-TEST")).toBeVisible();
  await expect(page.getByRole("link", { name: /Continuar pagamento seguro|Continue secure payment/ })).toHaveCount(0);
});
