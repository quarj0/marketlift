import { expect, test } from "@playwright/test";
import { mockApi, respond } from "./fixtures";

test("expired Stripe checkout does not offer a dead link and refreshes provider status", async ({ page }) => {
  await mockApi(page, true);
  let currentStatus = "pending_payment";
  let paymentStatus = "pending";
  const order = () => ({
    id: "22222222-2222-2222-2222-222222222222",
    reference: "ML-TEST-EXPIRED",
    buyerId: "11111111-1111-1111-1111-111111111111",
    sellerId: "seller", listingId: "listing",
    status: currentStatus,
    fulfillmentMethod: "pickup", quantity: 1,
    unitPriceCents: 10000, subtotalCents: 10000,
    shippingAmountCents: 0, marketplaceFeeCents: 500,
    sellerProceedsCents: 9500, totalCents: 10000,
    currency: "BRL", shippingAddress: {},
    listingSnapshot: { title: "Sample item", images: [] },
    payment: {
      id: "33333333-3333-3333-3333-333333333333",
      method: "card", status: paymentStatus, provider: "stripe",
      amountCents: 10000, checkoutData: {
        checkout_url: "https://checkout.stripe.com/c/pay/old",
        expires_at: "1700000000",
      },
    },
    shipment: { status: "pending" },
    settlement: { status: "pending" },
    createdAt: "2026-01-01T00:00:00Z",
  });
  await page.route("http://127.0.0.1:8123/graphql/**", async (route) => {
    if (route.request().method() === "OPTIONS") return respond(route, {});
    const body = route.request().postDataJSON() as { query: string };
    if (body.query.includes("query MyOrders")) {
      return respond(route, { data: { myOrders: [order()] } });
    }
    if (body.query.includes("mutation RefreshMyOrderPayment")) {
      currentStatus = "cancelled";
      paymentStatus = "cancelled";
      return respond(route, { data: { refreshMyOrderPayment: order() } });
    }
    return route.fallback();
  });
  await page.goto("/account/orders");
  await expect(page.getByText(/checkout window has ended|o prazo deste checkout terminou/i)).toBeVisible();
  await expect(page.getByRole("link", { name: /Continue secure payment|Continuar pagamento seguro/i })).toHaveCount(0);
  await page.getByRole("button", { name: /Check payment status|Verificar status do pagamento/i }).click();
  await expect(page.getByText(/order cancelled|pedido cancelado/i)).toBeVisible();
  await expect(page.getByText(/Not started|Não iniciado/i).first()).toBeVisible();
});
