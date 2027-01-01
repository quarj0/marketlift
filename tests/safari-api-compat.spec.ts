import { expect, test } from "@playwright/test";
import { apiRequest } from "../src/lib/api-client";

test("API requests work when iOS Safari has no AbortSignal.any or timeout", async () => {
  const originalAny = AbortSignal.any;
  const originalTimeout = AbortSignal.timeout;
  const originalFetch = globalThis.fetch;
  let requests = 0;

  try {
    Object.defineProperty(AbortSignal, "any", { value: undefined, configurable: true });
    Object.defineProperty(AbortSignal, "timeout", { value: undefined, configurable: true });
    globalThis.fetch = async (_input, init) => {
      requests += 1;
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };
    const signal = new AbortController().signal;
    expect(await apiRequest<{ ok: boolean }>("/test/safari/", { signal })).toEqual({ ok: true });
    expect(requests).toBe(1);
  } finally {
    globalThis.fetch = originalFetch;
    Object.defineProperty(AbortSignal, "any", { value: originalAny, configurable: true });
    Object.defineProperty(AbortSignal, "timeout", { value: originalTimeout, configurable: true });
  }
});
