import { expect, test, type Page } from "@playwright/test";
import { listing, market, mockApi, respond, user } from "./fixtures";

const ghMarket = {
  ...market, code: "GH", countryCode: "GH", countryName: "Ghana",
  locale: "en-GH", currency: "GHS", currencySymbol: "GH₵",
  dialCode: "+233", paymentProvider: "paystack",
  commerceEnabled: true, paymentsEnabled: true, identityVerificationEnabled: true,
  paymentMethods: ["card", "mobile_money"],
};
const ghListing = {
  ...listing("ghana-item", "Kumasi"),
  location: { countryCode: "GH", stateCode: "AH", state: "Ashanti", city: "Kumasi" },
  seller: { id: "other-seller", name: "Ghana Shop" },
};

async function setup(page: Page, ready = true) {
  await mockApi(page, true);
  await page.route("http://127.0.0.1:8123/api/v1/market/", route => respond(route, {
    active: ghMarket, enabledMarkets: [ghMarket],
    commerce: { enabled: true, provider: "paystack" },
    payments: { enabled: true, provider: "paystack", methods: ["card", "mobile_money"] },
    identityVerification: { enabled: true, provider: "didit" },
  }));
  await page.route("http://127.0.0.1:8123/api/v1/auth/session/", route => respond(route, {
    authenticated: true, user: {
      ...user, countryCode: "GH",
      sellerProfile: { ...user.sellerProfile, sellerId: "ghana-seller" },
    },
  }));
  await page.route("http://127.0.0.1:8123/graphql/**", route => {
    const { query } = route.request().postDataJSON() as { query: string };
    if (query.includes("query ListingCommerce(")) return respond(route, { data: {
      listingCommerce: {
        mode: "optional", checkoutEnabled: ready, sellerCheckoutEnabled: true,
        inspectionAllowed: true, stockQuantity: 2, fulfillmentMethods: ["pickup", "local_delivery"],
        reasons: ready ? [] : ["commerce_not_enabled"], requiresVerifiedSeller: true,
      },
    } });
    if (query.includes("query Listing(")) return respond(route, { data: { listing: ghListing } });
    if (query.includes("query CommerceCheckoutQuote")) return respond(route, { data: {
      commerceCheckoutQuote: {
        listingId: ghListing.id, fulfillmentMethod: "pickup", quantity: 1,
        subtotalCents: 10000, shippingAmountCents: 0, totalCents: 10000, currency: "GHS",
      },
    } });
    return route.fallback();
  });
}

test("Ghana buyers get Card or MoMo checkout, never Pix", async ({ page }) => {
  await setup(page);
  let selectedMethod = "";
  await page.route("http://127.0.0.1:8123/graphql/**", route => {
    const { query, variables } = route.request().postDataJSON() as {
      query: string; variables?: { paymentMethod?: string };
    };
    if (!query.includes("mutation CreateCommerceCheckout")) return route.fallback();
    selectedMethod = variables?.paymentMethod || "";
    return respond(route, { data: { createCommerceCheckout: { order: {
      id: "ghana-order", status: "pending_payment", payment: {
        status: "pending", provider: "paystack",
        checkoutData: { checkout_url: "https://checkout.paystack.com/ghana-test" },
      },
    } } } });
  });
  await page.route("https://checkout.paystack.com/**", route =>
    route.fulfill({ contentType: "text/html", body: "Paystack test checkout" }));
  await page.goto("/checkout/ghana-item");
  await expect(page.getByRole("button", { name: "Mobile Money" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Card" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pix" })).toHaveCount(0);
  await expect(page.getByText(/Paystack to pay securely/)).toBeVisible();
  await page.getByRole("button", { name: /Pay.*GH/ }).click();
  await expect(page).toHaveURL("https://checkout.paystack.com/ghana-test");
  expect(selectedMethod).toBe("mobile_money");
});

test("Ghana checkout launch flag prevents paying an unavailable listing", async ({ page }) => {
  await setup(page, false);
  await page.goto("/checkout/ghana-item");
  await expect(page.getByRole("heading", { name: "Online purchase unavailable" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Pay.*GH/ })).toHaveCount(0);
});

test("Ghana payout setup uses Paystack institution and masked destination", async ({ page }) => {
  await setup(page);
  let submitted: Record<string, unknown> | null = null;
  let active = false;
  await page.route("http://127.0.0.1:8123/graphql/**", route => {
    const { query, variables } = route.request().postDataJSON() as {
      query: string;
      variables?: Record<string, unknown>;
    };
    if (query.includes("query SellerVerificationOverview")) return respond(route, { data: {
      sellerVerificationOverview: {
        tier1: { id: "tier1", status: "verified" },
        tier2: { id: "tier2", status: "verified" },
        paymentIdentityVerified: true, detailsAvailable: true, paymentsAvailable: true,
      },
    } });
    if (query.includes("query MySellerPayoutSetupOptions")) return respond(route, { data: {
      mySellerPayoutSetupOptions: { provider: "paystack", payoutMethods: ["bank_account", "mobile_money"], onboardingType: "embedded", requiresProviderVerification: false },
    } });
    if (query.includes("query SellerPaymentAccount")) return respond(route, { data: {
      mySellerPaymentAccount: active ? {
        provider: "paystack", status: "active", payoutsEnabled: true,
        payoutDestinationMasked: "MoMo ••••4567", setupState: "approved",
      } : null,
    } });
    if (query.includes("query SellerWallet")) return respond(route, { data: {
      mySellerWallet: { pendingCents: 10000, availableCents: 0, payoutRequestedCents: 0, paidOutCents: 0, currency: "GHS" },
    } });
    if (query.includes("query GhanaPayoutInstitutions")) return respond(route, { data: {
      ghanaPayoutInstitutions: [{ code: "MTN", name: "MTN Mobile Money" }],
    } });
    if (query.includes("mutation ActivateSellerPayments")) {
      submitted = variables || {};
      active = true;
      return respond(route, { data: { activateSellerPayments: {
        provider: "paystack", status: "active", payoutsEnabled: true,
        payoutDestinationMasked: "MoMo ••••4567", setupState: "approved",
      } } });
    }
    return route.fallback();
  });
  await page.goto("/selling/payments");
  await expect(page.getByText("Set up payout destination")).toBeVisible();
  await page.getByLabel("Mobile Money provider").selectOption("MTN");
  await page.getByLabel("Mobile Money number").fill("0241234567");
  await page.getByRole("button", { name: "Save payout destination" }).click();
  await expect(page.getByText(/Payout destination ready/)).toBeVisible();
  expect(submitted).toMatchObject({
    recipient: { account_number: "0241234567", bank_code: "MTN" },
    payoutMethod: "mobile_money",
  });
  await expect(page.getByText("MoMo ••••4567")).toBeVisible();
});
