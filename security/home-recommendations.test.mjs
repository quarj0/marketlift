import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const home = readFileSync("src/components/marketplace/homepage-content.tsx", "utf8");
const interest = readFileSync("src/lib/browsing-interests.ts", "utf8");
const recommendations = readFileSync("src/services/home-recommendations.service.ts", "utf8");
const results = readFileSync("src/components/search/search-results-client.tsx", "utf8");
const details = readFileSync("src/components/listings/listing-details-client.tsx", "utf8");
const savedHook = readFileSync("src/hooks/use-saved-listing-action.ts", "utf8");
const sellerListings = readFileSync("src/app/selling/listings/page.tsx", "utf8");

test("homepage removes the feature strip and displays suggestions only before categories", () => {
  assert.doesNotMatch(home, /home\.signalVerified|home\.signalLocation|home\.signalReporting|home\.signalCommerce/);
  const personalized = home.indexOf("Boolean(recommendationsQuery.data?.length)");
  const categories = home.indexOf('title={t("home.browseCategories")}');
  assert.ok(personalized > 0 && categories > personalized, "Recommendations must precede categories");
  assert.match(home, /<CategoryGrid\s+categories=\{categoriesQuery\.data\}/);
  assert.match(home, /enabled: hydrated/);
  assert.match(home, /retry: false/);
});

test("only searches with results and actual listing views record interest", () => {
  assert.match(results, /results\.isSuccess \|\| !searchHasResults/);
  assert.match(results, /rememberSearchInterest\(/);
  assert.match(details, /if \(!hydrated \|\| !listing\?\.id \|\| !listing\.category\) return/);
  assert.match(details, /rememberListingView\(/);
});

test("browser history is scoped, limited and expires", () => {
  assert.match(interest, /RETENTION_MS = 30 \* 24 \* 60 \* 60 \* 1000/);
  assert.match(interest, /userId \|\| "guest"/);
  assert.match(interest, /countryCode\.toUpperCase\(\)/);
  assert.match(interest, /\.slice\(0, 20\)/);
  assert.match(interest, /\.slice\(0, 24\)/);
});

test("recommendations are market-scoped and fail back to categories", () => {
  assert.match(recommendations, /readBrowsingHistory\(countryCode, userId\)/);
  assert.match(recommendations, /accountService\.getOverview\(\)/);
  assert.match(recommendations, /savedSearchService\.getAll\(\)/);
  assert.match(recommendations, /countryCode,/);
  assert.match(recommendations, /belongsToMarket\(listing, countryCode\)/);
  assert.match(recommendations, /if \(!interests\.length\) return \[\]/);
  assert.match(recommendations, /Promise\.allSettled\(/);
  assert.match(recommendations, /!exclusions\.has\(listing\.id\)/);
});

test("new searches, views and saved items refresh the homepage recommendations", () => {
  for (const source of [results, details, savedHook]) {
    assert.match(source, /invalidateQueries\(\{ queryKey: \["marketplace", "recommendations"\] \}\)/);
  }
});

test("deleted listings are refreshed in the public home feed and other public listing views", () => {
  // Server-cached initial feed data must be treated as stale immediately.
  assert.match(home, /initialDataUpdatedAt: 0/);
  assert.match(home, /refetchOnMount: "always"/);
  const successfulDelete = sellerListings.split("const deleteMutation = useMutation({")[1]?.split("onSettled: async () => {")[0] ?? "";
  for (const key of [
    '["marketplace", "home-feed"]',
    '["marketplace", "recommendations"]',
    '["listings", "nearby"]',
    '["listing-pages"]',
    '["listing"]',
  ]) {
    assert.ok(successfulDelete.includes(key), `Missing public cache invalidation for ${key}`);
  }
});
