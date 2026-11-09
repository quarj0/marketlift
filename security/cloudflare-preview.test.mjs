import assert from "node:assert/strict";
import test from "node:test";
import config from "../cloudflare.config.ts";

// Exercise the same config conversion used by the pinned cf CLI, without
// deploying or requiring account credentials. Resolve cf's own dependency.
const { convertToWranglerConfig } = await import(
  new URL("../../@cloudflare/config/dist/index.mjs", import.meta.resolve("cf"))
);

async function uploadConfig(isPreview) {
  return convertToWranglerConfig({
    ...(await config({ isPreview })),
    containers: [],
  });
}

test("preview cache metadata belongs to the preview, not the production script", async () => {
  const preview = await uploadConfig(true);
  const bindings = [
    ...(preview.durable_objects?.bindings ?? []),
    ...(preview.unsafe?.bindings ?? []),
  ];
  const metadata = bindings.filter((binding) => binding.name === "CACHE_METADATA");
  assert.equal(metadata.length, 1);
  assert.equal(metadata[0].class_name, "CacheMetadata");
  assert.equal(metadata[0].type, "durable_object_namespace");
  assert.equal(Object.hasOwn(metadata[0], "script_name"), false);
  assert.equal(preview.exports.CacheMetadata.storage, "sqlite");
  assert.equal(preview.exports.ResponseStoreBinding.cache.enabled, true);
  assert.equal(preview.r2_buckets[0].bucket_name, "marketlift-response-store-preview-cache-bodies");
});

test("production retains its existing cache namespace and response bodies", async () => {
  const production = await uploadConfig(false);
  assert.deepEqual(production.durable_objects.bindings, [{
    name: "CACHE_METADATA",
    class_name: "CacheMetadata",
    script_name: "marketlift",
  }]);
  assert.equal(production.r2_buckets[0].bucket_name, "marketlift-response-store-cache-bodies");
  assert.equal(production.exports.CacheMetadata.storage, "sqlite");
});
