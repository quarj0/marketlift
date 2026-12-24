import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";

const readJson = path => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const catalog = readJson("./category-photo-catalog.json");
const registry = readJson("../src/components/categories/category-photos.json");
const sources = readJson("../docs/category-photo-sources.json");

test("every known active and legacy category has its own photo, not an inherited alias", () => {
  assert.deepEqual(Object.keys(registry).sort(), catalog);
  assert.deepEqual(Object.keys(sources).sort(), catalog);
  assert.equal(new Set(Object.values(registry).map(photo => photo.src)).size, catalog.length);
  assert.equal(new Set(Object.values(sources).map(photo => photo.sha256)).size, catalog.length);
  const expectedLocal = [];
  const sourceIds = new Set();
  for (const slug of catalog) {
    const { src } = registry[slug];
    if (src.startsWith("/images/categories/")) {
      assert.equal(src, `/images/categories/${slug}.webp`);
      const bytes = readFileSync(new URL(`../public${src}`, import.meta.url));
      assert.equal(bytes.subarray(0, 4).toString(), "RIFF");
      assert.equal(bytes.subarray(8, 12).toString(), "WEBP");
      assert.ok(bytes.length > 1000 && bytes.length < 200_000);
      assert.equal(createHash("sha256").update(bytes).digest("hex"), sources[slug].sha256);
      assert.match(sources[slug].sourcePage, /^https:\/\/www\.pexels\.com\/photo\//);
      assert.equal(sources[slug].licenseUrl, "https://www.pexels.com/license/");
      assert.ok(!sourceIds.has(sources[slug].photoId));
      sourceIds.add(sources[slug].photoId);
      expectedLocal.push(`${slug}.webp`);
    } else {
      assert.equal(src, `https://assets.marketlift.com.br/categories/photographic/v1/${slug}.webp`);
      assert.equal(sources[slug].sourcePage, src);
    }
  }
  assert.deepEqual(readdirSync(new URL("../public/images/categories/", import.meta.url)).sort(), expectedLocal.sort());
});

test("category visual components do not import or render icon fallback artwork", () => {
  const component = readFileSync(new URL("../src/components/categories/category-visual.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(component, /lucide-react|<svg|<Icon|PackageSearch|category\.imageUrl/);
  assert.match(component, /if \(!photo\) return null/);
  assert.match(component, /onError=\{\(\) => setFailed\(true\)\}/);
});
