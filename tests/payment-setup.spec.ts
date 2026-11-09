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
    if (query.includes("query MySellerPayoutSetupOptions")) return respond(route, { data: { mySellerPayoutSetupOptions: { provider: "stripe", payoutMethods: ["bank_account"], onboardingType: "provider_hosted", requiresProviderVerification: true } } });
    if (query.includes("query SellerVerificationOverview")) return respond(route, { data: { sellerVerificationOverview: { tier1: { id: "first", status: "verified" }, tier2: null, detailsAvailable: true, paymentsAvailable: true, paymentIdentityVerified: false } } });
    return respond(route, { data: { categories, mySavedListingIds: [], unreadMessageCount: 0, unreadNotificationCount: 0 } });
  });
}

test("online sales hides ineligible classifieds and all internal category-policy copy", async ({ page }) => {
  await setup(page);
  await page.goto("/selling/online-sales");
  await expect(page.getByRole("heading", { name: /Nenhum anúncio disponível|No listings available for online checkout/ })).toBeVisible();
  await expect(page.getByText(/Somente classificado|Classified only|Category protection|Administrators define/)).toHaveCount(0);
});

test("saved checkout preference stays off while payment setup is pending", async ({ page }) => {
  await setup(page, "optional", false);
  await page.goto("/selling/online-sales");
  await expect(page.getByRole("checkbox", { name: /Aceitar compras online|Accept online purchases/ })).not.toBeChecked();
  await expect(page.getByRole("link", { name: /Verificar identidade|Verify identity/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Configurar recebimentos|Set up payouts/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Salvar alterações|Save changes/ })).toBeDisabled();
  await expect(page.getByText(/Administrators define|Category protection|Optional checkout|Checkout opcional/)).toHaveCount(0);
});

test("eligible listings share a single atomic save and return to My Listings", async ({ page }) => {
  await setup(page, "optional", false);
  const saved: Array<Record<string, unknown>> = [];
  await page.route("http://127.0.0.1:8123/graphql/**", (route) => {
    const payload = route.request().postDataJSON() as { query: string; variables?: { configurations?: Array<Record<string, unknown>> } };
    if (payload.query.includes("query MyListings")) {
      return respond(route, { data: { myListings: [
        { ...listing("flash-drive", "São Paulo"), title: "Flash Drive", status: "published" },
        { ...listing("keyboard", "São Paulo"), title: "Keyboard", status: "published" },
      ] } });
    }
    if (payload.query.includes("mutation ConfigureListingsCommerce")) {
      saved.push(...(payload.variables?.configurations || []));
      return respond(route, { data: { configureListingsCommerce: true } });
    }
    return route.fallback();
  });
  await page.goto("/selling/online-sales");
  await expect(page.getByRole("heading", { name: /Anúncios disponíveis para venda online|Listings available for online sales/ })).toBeVisible();
  const toggles = page.getByRole("checkbox", { name: /Aceitar compras online|Accept online purchases/ });
  await expect(toggles).toHaveCount(2);
  await toggles.nth(0).check();
  await toggles.nth(1).check();
  await expect(page.getByRole("button", { name: /Salvar alterações|Save changes/ })).toHaveCount(1);
  await page.getByRole("button", { name: /Salvar alterações|Save changes/ }).click();
  await expect(page).toHaveURL(/\/selling\/listings\?onlineSales=saved/);
  expect(saved).toHaveLength(2);
  expect(saved.every((item) => item.checkoutEnabled === true)).toBe(true);
  await expect(page.getByRole("status").filter({ hasText: /Configurações de vendas online salvas|Online sales settings saved/ })).toBeVisible();
});

test("server schema mismatch on save displays a friendly message, not GraphQL internals", async ({ page }) => {
  await setup(page, "optional", false);
  await page.route("http://127.0.0.1:8123/graphql/**", (route) => {
    const body = route.request().postDataJSON() as { query: string };
    if (!body.query.includes("mutation ConfigureListingsCommerce")) return route.fallback();
    return respond(route, { errors: [{ message: "Unknown type 'ListingCheckoutConfigurationInput'. Did you mean 'MarketConfigurationInput'?" }] });
  });
  await page.goto("/selling/online-sales");
  await page.getByRole("checkbox", { name: /Aceitar compras online|Accept online purchases/ }).check();
  await page.getByRole("button", { name: /Salvar alterações|Save changes/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: /Não foi possível salvar|Could not save/ })).toBeVisible();
  await expect(page.getByText(/Unknown type|ListingCheckoutConfigurationInput|Did you mean/)).toHaveCount(0);
});

test("payment identity requires consent before starting a hosted verification", async ({ page }) => {
  await setup(page);
  let receivedConsent = false;
  await page.route("http://127.0.0.1:8123/graphql/**", async (route) => {
    const body = route.request().postDataJSON() as { query: string; variables?: { consent?: boolean } };
    if (!body.query.includes("mutation StartPaymentIdentity")) return route.fallback();
    receivedConsent = body.variables?.consent === true;
    return respond(route, { data: { startPaymentIdentityVerification: { id: "second", status: "pending", verificationUrl: "https://verify.didit.me/session/test" } } });
  });
  await page.route("https://verify.didit.me/**", (route) => route.fulfill({ contentType: "text/html", body: "Secure verification" }));
  await page.goto("/selling/verification");
  const start = page.getByRole("button", { name: /Verificar minha identidade|Verify my identity/ });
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

test("Tier 2 identity is checked before payout queries are made", async ({ page }) => {
  await setup(page);
  const payoutQueries: string[] = [];
  await page.route("http://127.0.0.1:8123/graphql/**", (route) => {
    const body = route.request().postDataJSON() as { query: string };
    if (/query (SellerPaymentAccount|MySellerPayoutSetupOptions|SellerWallet)/.test(body.query)) {
      payoutQueries.push(body.query);
    }
    return route.fallback();
  });
  await page.goto("/selling/payments");
  await expect(page.getByRole("link", { name: /Verificar identidade|Verify identity/ })).toBeVisible();
  expect(payoutQueries).toHaveLength(0);
});

test("payment activation waits beyond the normal API deadline and opens hosted setup", async ({ page }) => {
  await setup(page);
  let release: (() => Promise<void>) | undefined;
  await page.route("http://127.0.0.1:8123/graphql/**", async route => {
    const body = route.request().postDataJSON() as { query: string };
    if (body.query.includes("query SellerVerificationOverview")) return respond(route, { data: { sellerVerificationOverview: { tier1: null, tier2: null, detailsAvailable: true, paymentsAvailable: true, paymentIdentityVerified: true } } });
    if (body.query.includes("query MySellerPayoutSetupOptions")) return respond(route, { data: { mySellerPayoutSetupOptions: { provider: "stripe", payoutMethods: ["bank_account"], onboardingType: "provider_hosted", requiresProviderVerification: true } } });
    if (body.query.includes("query SellerPaymentAccount")) return respond(route, { data: { mySellerPaymentAccount: null } });
    if (body.query.includes("query SellerWallet")) return respond(route, { data: { mySellerWallet: { pendingCents: 0, availableCents: 0, payoutRequestedCents: 0, paidOutCents: 0, currency: "BRL" } } });
    if (body.query.includes("mutation ActivateSellerPayments")) {
      await new Promise<void>(resolve => {
        release = async () => {
          await respond(route, { data: { activateSellerPayments: { provider: "stripe", recipientId: "acct_test", status: "pending", payoutsEnabled: false, kycUrl: "https://connect.stripe.com/setup/test" } } });
          resolve();
        };
      });
      return;
    }
    return route.fallback();
  });
  await page.route("https://connect.stripe.com/**", route => route.fulfill({ contentType: "text/html", body: "Secure payment setup" }));
  await page.goto("/selling/payments");
  await expect(page.getByText(/Identidade Nível 2 verificada no Marketlift|Marketlift Tier 2 identity verified/)).toBeVisible();
  await expect(page.getByText(/Informações adicionais podem ser necessárias|Additional information may be needed/)).toBeVisible();
  await expect(page.getByText(/Identity verified with Marketlift|Identidade verificada no Marketlift/)).toHaveCount(0);
  await expect(page.getByText(/Pix will be offered|Pix só será oferecido/)).toHaveCount(0);
  const activate = page.getByRole("button", { name: /Continuar configuração de pagamentos|Continue payment setup/ });
  await expect(activate).toBeVisible();
  await page.clock.install();
  await activate.click();
  await expect.poll(() => Boolean(release)).toBe(true);
  await page.clock.runFor(16_000);
  await expect(page.getByRole("button", { name: /Abrindo cadastro seguro|Opening secure setup/ })).toBeDisabled();
  await release?.();
  await expect(page).toHaveURL("https://connect.stripe.com/setup/test");
});


test("Stripe onboarding return shows under review, not the activation loop", async ({ page }) => {
  await setup(page);
  await page.route("http://127.0.0.1:8123/graphql/**", (route) => {
    const body = route.request().postDataJSON() as { query: string };
    if (body.query.includes("query SellerVerificationOverview")) return respond(route, { data: { sellerVerificationOverview: { paymentIdentityVerified: true } } });
    if (body.query.includes("query MySellerPayoutSetupOptions")) return respond(route, { data: { mySellerPayoutSetupOptions: { provider: "stripe", payoutMethods: ["bank_account"], onboardingType: "provider_hosted", requiresProviderVerification: true } } });
    if (body.query.includes("query SellerPaymentAccount")) return respond(route, { data: { mySellerPaymentAccount: { provider: "stripe", recipientId: "acct_test_review", status: "pending", setupState: "under_review", payoutsEnabled: false, kycUrl: null } } });
    if (body.query.includes("query SellerWallet")) return respond(route, { data: { mySellerWallet: { pendingCents: 0, availableCents: 0, payoutRequestedCents: 0, paidOutCents: 0, currency: "BRL" } } });
    return route.fallback();
  });
  await page.goto("/selling/payments?stripe=return&accountId=acct_test_review");
  await expect(page.getByRole("heading", { name: /Configuração em análise|Payment setup under review/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Continuar configuração de pagamentos|Continue payment setup/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Atualizar status|Refresh status/ })).toBeVisible();
});

test("Stripe onboarding return requesting details shows action required", async ({ page }) => {
  await setup(page);
  await page.route("http://127.0.0.1:8123/graphql/**", (route) => {
    const body = route.request().postDataJSON() as { query: string };
    if (body.query.includes("query SellerVerificationOverview")) return respond(route, { data: { sellerVerificationOverview: { paymentIdentityVerified: true } } });
    if (body.query.includes("query MySellerPayoutSetupOptions")) return respond(route, { data: { mySellerPayoutSetupOptions: { provider: "stripe", payoutMethods: ["bank_account"], onboardingType: "provider_hosted", requiresProviderVerification: true } } });
    if (body.query.includes("query SellerPaymentAccount")) return respond(route, { data: { mySellerPaymentAccount: { provider: "stripe", recipientId: "acct_test_action", status: "restricted", setupState: "action_required", payoutsEnabled: false } } });
    if (body.query.includes("query SellerWallet")) return respond(route, { data: { mySellerWallet: { pendingCents: 0, availableCents: 0, payoutRequestedCents: 0, paidOutCents: 0, currency: "BRL" } } });
    return route.fallback();
  });
  await page.goto("/selling/payments?stripe=return");
  await expect(page.getByRole("heading", { name: /Informações adicionais necessárias|Additional information required/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Continuar configuração de pagamentos|Continue payment setup/ })).toBeVisible();
});

test("approved Stripe recipient displays payout-ready confirmation", async ({ page }) => {
  await setup(page);
  await page.route("http://127.0.0.1:8123/graphql/**", (route) => {
    const body = route.request().postDataJSON() as { query: string };
    if (body.query.includes("query SellerVerificationOverview")) return respond(route, { data: { sellerVerificationOverview: { paymentIdentityVerified: true } } });
    if (body.query.includes("query MySellerPayoutSetupOptions")) return respond(route, { data: { mySellerPayoutSetupOptions: { provider: "stripe", payoutMethods: ["bank_account"], onboardingType: "provider_hosted", requiresProviderVerification: true } } });
    if (body.query.includes("query SellerPaymentAccount")) return respond(route, { data: { mySellerPaymentAccount: { provider: "stripe", recipientId: "acct_test_approved", status: "active", setupState: "approved", payoutsEnabled: true, payoutDestinationMasked: "Stripe Connect" } } });
    if (body.query.includes("query SellerWallet")) return respond(route, { data: { mySellerWallet: { pendingCents: 0, availableCents: 0, payoutRequestedCents: 0, paidOutCents: 0, currency: "BRL" } } });
    return route.fallback();
  });
  await page.goto("/selling/payments?stripe=return");
  await expect(page.getByText(/Configuração de pagamentos aprovada|Payment setup approved/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Continuar configuração de pagamentos|Continue payment setup/ })).toHaveCount(0);
});

test("explicit provider rejection cannot be displayed as under review or approved", async ({ page }) => {
  await setup(page);
  await page.route("http://127.0.0.1:8123/graphql/**", (route) => {
    const body = route.request().postDataJSON() as { query: string };
    if (body.query.includes("query SellerVerificationOverview")) return respond(route, { data: { sellerVerificationOverview: { paymentIdentityVerified: true } } });
    if (body.query.includes("query MySellerPayoutSetupOptions")) return respond(route, { data: { mySellerPayoutSetupOptions: { provider: "stripe", payoutMethods: ["bank_account"], onboardingType: "provider_hosted", requiresProviderVerification: true } } });
    if (body.query.includes("query SellerPaymentAccount")) return respond(route, { data: { mySellerPaymentAccount: { provider: "stripe", recipientId: "acct_test_rejected", status: "rejected", setupState: "rejected", payoutsEnabled: false } } });
    if (body.query.includes("query SellerWallet")) return respond(route, { data: { mySellerWallet: { pendingCents: 0, availableCents: 0, payoutRequestedCents: 0, paidOutCents: 0, currency: "BRL" } } });
    return route.fallback();
  });
  await page.goto("/selling/payments?stripe=return");
  await expect(page.getByRole("heading", { name: /Configuração não aprovada|Payment setup not approved/ })).toBeVisible();
  await expect(page.getByText(/Payment setup under review|Configuração em análise/)).toHaveCount(0);
  await expect(page.getByText(/Payment setup approved|Configuração de pagamentos aprovada/)).toHaveCount(0);
});
