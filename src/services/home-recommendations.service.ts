import { accountService } from "@/services/account.service";
import { listingService } from "@/services/listing.service";
import { savedSearchService } from "@/services/saved-search.service";
import { readBrowsingHistory, type BrowsingInterest } from "@/lib/browsing-interests";
import type { Listing } from "@/types";

type Interest = Pick<BrowsingInterest, "kind" | "value"> & { score: number };
const MAX_QUERIES = 4;
const MAX_LISTINGS = 8;

function belongsToMarket(listing: Listing, countryCode: string) {
  return !listing.location.countryCode ||
    listing.location.countryCode.toUpperCase() === countryCode.toUpperCase();
}

/**
 * Suggest only public listings matching the viewer's existing Marketlift activity.
 * Saved searches / viewed listings are account-scoped; recent unsaved searches and
 * anonymous views are device-scoped, limited and expire after 30 days.
 * Never show a generic feed as a "personalized" result.
 */
export async function getHomeRecommendations(
  countryCode: string,
  userId?: string | null,
  sellerId?: string | null,
): Promise<Listing[]> {
  const browsing = readBrowsingHistory(countryCode, userId);
  const exclusions = new Set(browsing.viewed.map(({ id }) => id));
  const scored = new Map<string, Interest>();
  const add = (kind: Interest["kind"], rawValue: string, points: number) => {
    const value = rawValue.trim();
    if (!value || value.length > 80 || (kind === "query" && value.length < 2)) return;
    const key = `${kind}:${value.toLowerCase()}`;
    const old = scored.get(key);
    scored.set(key, { kind, value, score: (old?.score ?? 0) + points });
  };

  for (const item of browsing.interests) {
    add(item.kind, item.value, Math.min(12, 2 + item.hits * 2));
  }

  if (userId) {
    const [overviewResult, searchesResult] = await Promise.allSettled([
      accountService.getOverview(),
      savedSearchService.getAll(),
    ]);
    if (overviewResult.status === "fulfilled") {
      const overview = overviewResult.value;
      for (const listing of overview.recentlyViewed) {
        if (!belongsToMarket(listing, countryCode)) continue;
        exclusions.add(listing.id);
        add("category", listing.category, 4);
      }
      for (const listing of overview.savedListings) {
        if (!belongsToMarket(listing, countryCode)) continue;
        exclusions.add(listing.id);
        add("category", listing.category, 3);
      }
    }
    if (searchesResult.status === "fulfilled") {
      for (const search of searchesResult.value.slice(0, 8)) {
        const criteria = search.criteria || {};
        const code = criteria.countryCode ?? criteria.country_code;
        if (typeof code === "string" && code.toUpperCase() !== countryCode.toUpperCase()) continue;
        if (typeof criteria.q === "string") add("query", criteria.q, 6);
        if (typeof criteria.category === "string") add("category", criteria.category, 5);
      }
    }
  }

  const interests = [...scored.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_QUERIES);
  if (!interests.length) return [];

  const searches = await Promise.allSettled(
    interests.map((interest) =>
      listingService.getRecommendationCandidates({
        countryCode,
        ...(interest.kind === "query"
          ? { q: interest.value }
          : { category: interest.value, sort: "newest" as const }),
      }, 8),
    ),
  );
  const groups = searches.map((result) =>
    result.status === "fulfilled"
      ? result.value.filter((listing) =>
          belongsToMarket(listing, countryCode) &&
          listing.sellerId !== sellerId &&
          !exclusions.has(listing.id),
        )
      : [],
  );

  // Interleave matching interests to avoid one repeat query dominating the feed.
  const selected: Listing[] = [];
  const added = new Set<string>();
  for (let position = 0; position < 8 && selected.length < MAX_LISTINGS; position++) {
    for (const group of groups) {
      const listing = group[position];
      if (listing && !added.has(listing.id)) {
        added.add(listing.id);
        selected.push(listing);
        if (selected.length === MAX_LISTINGS) break;
      }
    }
  }
  return selected;
}
