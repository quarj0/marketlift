// Lightweight, per-browser interest history for homepage discovery.
// Keeps only search terms, category slugs and viewed listing IDs; no locations,
// payment data, or activity from outside Marketlift.
export type BrowsingInterest = {
  kind: "query" | "category";
  value: string;
  hits: number;
  seenAt: number;
};

export type BrowsingHistory = {
  interests: BrowsingInterest[];
  viewed: { id: string; at: number }[];
};

const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const STORAGE_PREFIX = "marketlift:browsing-interests:v1";
const emptyHistory = (): BrowsingHistory => ({ interests: [], viewed: [] });

function storageKey(countryCode: string, userId?: string | null) {
  return `${STORAGE_PREFIX}:${countryCode.toUpperCase()}:${userId || "guest"}`;
}

function normalizedQuery(query: string) {
  const value = query.trim().replace(/\s+/g, " ").slice(0, 80);
  return value.length >= 2 ? value : "";
}

function normalizedCategory(category: string) {
  const value = category.trim().toLowerCase();
  return /^[a-z0-9_-]{1,80}$/.test(value) ? value : "";
}

export function readBrowsingHistory(countryCode: string, userId?: string | null): BrowsingHistory {
  if (typeof window === "undefined") return emptyHistory();
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey(countryCode, userId)) || "null");
    if (!parsed || typeof parsed !== "object") return emptyHistory();
    const data = parsed as Partial<BrowsingHistory>;
    const cutoff = Date.now() - RETENTION_MS;
    const interests = Array.isArray(data.interests)
      ? data.interests.filter((item): item is BrowsingInterest =>
          item && (item.kind === "query" || item.kind === "category") &&
          typeof item.value === "string" && item.value.length <= 80 &&
          Number.isFinite(item.hits) && item.hits > 0 &&
          Number.isFinite(item.seenAt) && item.seenAt >= cutoff
        ).slice(0, 20)
      : [];
    const viewed = Array.isArray(data.viewed)
      ? data.viewed.filter((item): item is { id: string; at: number } =>
          item && typeof item.id === "string" && item.id.length <= 80 &&
          Number.isFinite(item.at) && item.at >= cutoff
        ).slice(0, 24)
      : [];
    return { interests, viewed };
  } catch {
    // Browsing recommendations are optional when storage is unavailable.
    return emptyHistory();
  }
}

function persist(countryCode: string, userId: string | null | undefined, history: BrowsingHistory) {
  try {
    localStorage.setItem(storageKey(countryCode, userId), JSON.stringify(history));
  } catch {
    // Storage is not required for the marketplace to function.
  }
}

function addInterest(history: BrowsingHistory, kind: BrowsingInterest["kind"], value: string) {
  const now = Date.now();
  const matching = history.interests.find((item) => item.kind === kind && item.value === value);
  const next: BrowsingInterest = {
    kind,
    value,
    hits: Math.min((matching?.hits || 0) + 1, 30),
    seenAt: now,
  };
  return [next, ...history.interests.filter((item) => !(item.kind === kind && item.value === value))].slice(0, 20);
}

export function rememberSearchInterest(input: {
  countryCode: string;
  userId?: string | null;
  query?: string;
  category?: string;
}) {
  const query = normalizedQuery(input.query || "");
  const category = normalizedCategory(input.category || "");
  if (!query && !category) return;
  const history = readBrowsingHistory(input.countryCode, input.userId);
  if (query) history.interests = addInterest(history, "query", query);
  if (category) history.interests = addInterest(history, "category", category);
  persist(input.countryCode, input.userId, history);
}

export function rememberListingView(input: {
  countryCode: string;
  userId?: string | null;
  listingId: string;
  category: string;
}) {
  const category = normalizedCategory(input.category);
  if (!category || !input.listingId || input.listingId.length > 80) return;
  const history = readBrowsingHistory(input.countryCode, input.userId);
  const lastView = history.viewed.find((item) => item.id === input.listingId);
  if (lastView && Date.now() - lastView.at < 24 * 60 * 60 * 1000) return;
  history.interests = addInterest(history, "category", category);
  history.viewed = [
    { id: input.listingId, at: Date.now() },
    ...history.viewed.filter((item) => item.id !== input.listingId),
  ].slice(0, 24);
  persist(input.countryCode, input.userId, history);
}
