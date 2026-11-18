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

test("persistent dev Worker uses a separate script, durable object and R2 cache", async () => {
  const original = process.env.MARKETLIFT_CF_WORKER_NAME;
  try {
    process.env.MARKETLIFT_CF_WORKER_NAME = "marketlift-dev";
    const development = await uploadConfig(false);
    assert.deepEqual(development.durable_objects.bindings, [{
      name: "CACHE_METADATA",
      class_name: "CacheMetadata",
      script_name: "marketlift-dev",
    }]);
    assert.equal(
      development.r2_buckets[0].bucket_name,
      "marketlift-dev-response-store-cache-bodies",
    );
    assert.equal(development.exports.CacheMetadata.storage, "sqlite");
  } finally {
    if (original === undefined) {
      delete process.env.MARKETLIFT_CF_WORKER_NAME;
    } else {
      process.env.MARKETLIFT_CF_WORKER_NAME = original;
    }
  }
});

test("only production enables persisted Workers Logs with query redaction", async () => {
  const production = await uploadConfig(false);
  assert.equal(production.observability?.enabled, true);
  assert.equal(production.observability?.redact_query_string, true);
  assert.equal(production.observability?.logs?.enabled, true);
  assert.equal(production.observability?.logs?.head_sampling_rate, 1);
  assert.equal(production.observability?.logs?.invocation_logs, true);
  assert.equal(production.observability?.logs?.persist, true);

  const preview = await uploadConfig(true);
  assert.notEqual(preview.observability?.logs?.enabled, true);

  const original = process.env.MARKETLIFT_CF_WORKER_NAME;
  try {
    process.env.MARKETLIFT_CF_WORKER_NAME = "marketlift-dev";
    const development = await uploadConfig(false);
    assert.notEqual(development.observability?.logs?.enabled, true);
  } finally {
    if (original === undefined) {
      delete process.env.MARKETLIFT_CF_WORKER_NAME;
    } else {
      process.env.MARKETLIFT_CF_WORKER_NAME = original;
    }
  }
});
