import { expect, test } from "@playwright/test";
import { safeStripeCheckoutUrl } from "../src/lib/stripe-checkout-url";

test("Stripe checkout redirects accept only hosted HTTPS payment pages", () => {
  expect(safeStripeCheckoutUrl("https://checkout.stripe.com/c/pay/cs_test_example"))
    .toBe("https://checkout.stripe.com/c/pay/cs_test_example");
  for (const input of [
    "javascript:alert(document.cookie)",
    "http://checkout.stripe.com/c/pay/cs_test",
    "https://checkout.stripe.com.evil.example/c/pay/cs_test",
    "https://checkout.stripe.com@evil.example",
    "//checkout.stripe.com/c/pay/test",
    "https://pay.evil.example/",
    "",
    null,
  ]) {
    expect(safeStripeCheckoutUrl(input)).toBeNull();
  }
});
