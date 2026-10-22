import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import vm from "node:vm";

test("iOS-compatible manifest has stable identity, Home Screen mode and icons", async ({ request }) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.ok()).toBeTruthy();
  const manifest = await response.json();
  expect(manifest.id).toBe("/");
  expect(manifest.start_url).toBe("/");
  expect(manifest.scope).toBe("/");
  expect(manifest.display).toBe("standalone");
  expect(manifest.lang).toBe("pt-BR");
  expect(manifest.icons).toEqual(expect.arrayContaining([
    expect.objectContaining({ sizes: "192x192" }),
    expect.objectContaining({ sizes: "512x512" }),
  ]));
  for (const icon of manifest.icons) {
    const iconResponse = await request.get(icon.src);
    expect(iconResponse.ok()).toBeTruthy();
    expect(iconResponse.headers()["content-type"]).toContain("image/png");
  }
});

test("service worker installation survives a temporary offline precache failure", async () => {
  const listeners: Record<string, (event: unknown) => void> = {};
  const entries: string[] = [];
  let waiting: Promise<unknown> | undefined;
  let skipWaiting = false;
  const scope = {
    self: {
      addEventListener(name: string, handler: (event: unknown) => void) {
        listeners[name] = handler;
      },
      skipWaiting: async () => { skipWaiting = true; },
    },
    caches: {
      open: async () => ({
        put: async (url: string) => { entries.push(url); },
      }),
    },
    Request: class {
      url: string;
      constructor(path: string) {
        this.url = new URL(path, "https://marketlift.test").href;
      }
    },
    fetch: async (request: Request) => {
      if (new URL(request.url, "https://marketlift.test").pathname === "/offline") {
        throw new Error("temporary outage");
      }
      return new Response("manifest", { status: 200 });
    },
    Response,
    URL,
  };
  vm.runInNewContext(readFileSync("public/sw.js", "utf8"), scope);
  listeners.install({ waitUntil(promise: Promise<unknown>) { waiting = promise; } });
  expect(waiting).toBeDefined();
  await expect(waiting).resolves.toBeUndefined();
  expect(skipWaiting).toBe(true);
  expect(entries).toEqual(["/manifest.webmanifest"]);
});
