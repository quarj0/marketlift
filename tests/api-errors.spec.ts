import { expect, test } from "@playwright/test";
import { apiRequest, graphqlRequest, MarketliftApiError } from "../src/lib/api-client";
import {
  apiResponseErrorMessage,
  requestFailureMessage,
  userFacingError,
} from "../src/lib/api-error-messages";

test("DRF list-style vacation error is shown instead of HTTP 400", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    JSON.stringify(["This seller is currently in vacation mode."]),
    { status: 400, headers: { "content-type": "application/json" } },
  );
  try {
    await expect(apiRequest("/api/v1/messaging/conversations/")).rejects.toThrow(
      "This seller is currently in vacation mode.",
    );
  } finally {
    globalThis.fetch = original;
  }
});

test("validation details explain which fields need correction", () => {
  expect(apiResponseErrorMessage({ price: ["Must be greater than zero."], title: ["This field is required."] }, 400))
    .toContain("price: Must be greater than zero.");
  expect(apiResponseErrorMessage({ non_field_errors: ["You cannot message yourself."] }, 400))
    .toBe("You cannot message yourself.");
  expect(apiResponseErrorMessage({ detail: "Seller is unavailable." }, 403))
    .toBe("Seller is unavailable.");
  expect(apiResponseErrorMessage(["The item is out of stock."], 409))
    .toBe("The item is out of stock.");
  expect(apiResponseErrorMessage({ errors: [{ message: "Cannot make an offer." }] }, 422))
    .toBe("Cannot make an offer.");
});

test("unknown and server errors are actionable without leaking internals", () => {
  expect(apiResponseErrorMessage("<html><h1>Traceback</h1></html>", 500))
    .toBe("Something went wrong on our server. Please try again shortly.");
  expect(apiResponseErrorMessage({ detail: "postgresql://secret@db" }, 503))
    .toBe("The service is temporarily unavailable. Please try again shortly.");
  expect(apiResponseErrorMessage(null, 401)).toMatch(/Sign in/);
  expect(apiResponseErrorMessage({}, 429)).toMatch(/Wait a moment/);
  expect(apiResponseErrorMessage({ title: ["Required"] }, 422, "pt-BR"))
    .toContain("title: Required");
});

test("network and timeout failures provide next steps", () => {
  expect(requestFailureMessage(new TypeError("Failed to fetch"))).toContain("Check your internet");
  expect(requestFailureMessage(new DOMException("Timeout", "TimeoutError"))).toContain("timed out");
  expect(userFacingError(new MarketliftApiError("Cannot connect", { code: "NETWORK_ERROR" }), "pt-BR"))
    .toContain("Verifique sua internet");
  expect(userFacingError(new MarketliftApiError("Internal SQL error", { status: 500 })))
    .toContain("our server");
});

test("the vacation-mode explanation is understandable in English and Portuguese", () => {
  const error = new MarketliftApiError("This seller is currently in vacation mode.", { status: 400 });
  expect(userFacingError(error, "en")).toContain("isn't accepting new messages or offers");
  expect(userFacingError(error, "pt-BR")).toContain("não aceita novas mensagens ou ofertas");
});

test("GraphQL HTTP failures use meaningful validation details", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response(
    JSON.stringify({ errors: [{ message: "Your account must be verified." }] }),
    { status: 403, headers: { "content-type": "application/json" } },
  );
  try {
    await expect(graphqlRequest("query { health }")).rejects.toThrow(
      "Your account must be verified.",
    );
  } finally {
    globalThis.fetch = original;
  }
});
