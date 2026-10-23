import { expect, test } from "@playwright/test";
import { mockApi, respond } from "./fixtures";

test("buyer checkout is blocked when a listing has no enabled server-side commerce", async ({ page }) => {
  await mockApi(page, true);
  // Stub only the backend response: no gateway call or real payment is created.
  await page.route("http://127.0.0.1:8123/graphql/**", async (route) => {
    const body = route.request().postDataJSON() as { query?: string };
    const query = body?.query || "";
    if (query.includes("query ListingCommerce(")) {
      return respond(route, {
        data: {
          listingCommerce: {
            mode: "disabled",
            checkoutEnabled: false,
            inspectionAllowed: true,
            stockQuantity: 0,
            fulfillmentMethods: [],
            reasons: ["commerce_not_enabled"],
            requiresVerifiedSeller: true,
          },
        },
      });
    }
    if (query.includes("query Listing(")) {
      return respond(route, { data: { listing: null } });
    }
    return respond(route, { data: {} });
  });
  await page.goto("/checkout/disabled-listing");
  await expect(page.getByRole("heading", { name: /Compra online indisponível|Online purchase unavailable/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Pagar|^Pay / })).toHaveCount(0);
});
