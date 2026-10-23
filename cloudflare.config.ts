import { bindings, defineConfig, defineWorker } from "cf/config";
import { createWorkersResponseStoreSelfContainedConfig } from "@vinext/cloudflare/cache/config";

// A Worker Preview has its own Durable Object namespace, but R2 bindings are
// account-level resources: separate their response bodies from production.
export default defineConfig(async ({ isPreview }) => {
  const cache = await createWorkersResponseStoreSelfContainedConfig({
    worker: "marketlift",
    bucket: isPreview
      ? "marketlift-response-store-preview-cache-bodies"
      : "marketlift-response-store-cache-bodies",
  });

  return {
    worker: defineWorker({
      ...cache,
      name: "marketlift",
      entrypoint: "vinext/server/fetch-handler",
      compatibilityDate: "2026-10-23",
      compatibilityFlags: ["nodejs_compat"],
      assets: {
        htmlHandling: "none",
        notFoundHandling: "none",
        runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
      },
      env: {
        ...cache.env,
        ASSETS: bindings.assets(),
        IMAGES: bindings.images(),
      },
    }),
  };
});
