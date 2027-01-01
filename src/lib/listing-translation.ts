import { resolveApiUrl } from "@/lib/api-client";
import type { Locale } from "@/i18n/config";

export type TranslationMode = "summary" | "detail";
export type TranslationEntry = {
  listingId: string;
  sourceRevision: string;
  targetLocale: Locale;
  title?: string;
  description?: string;
  /** Exact source and locale have queued/processing work, not a generic failure. */
  pending?: boolean;
};
type Pending = {
  id: string;
  revision: string;
  resolve: (entry: TranslationEntry | null) => void;
};
type Batch = {
  mode: TranslationMode;
  locale: Locale;
  items: Pending[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const REVISION = /^[a-f0-9]{64}$/;

export function isTranslationId(id: string) {
  return UUID.test(id);
}

export function isTranslationRevision(value: unknown): value is string {
  return typeof value === "string" && REVISION.test(value);
}

// GraphQL returns full original content; REST search summaries are truncated
// and must carry the authoritative backend revision instead.
export async function revisionForFullSource(title: string, description: string) {
  try {
    const bytes = new TextEncoder().encode(JSON.stringify([title, description]));
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  } catch {
    return null;
  }
}

// The queue batches visible cards within one render/scroll, deduplicates IDs
// and limits the total pending work. Original content remains available while
// a request is queued, unavailable or rate limited. No account credentials or
// raw seller text are submitted to this public endpoint.
const batches = new Map<string, Batch>();
const ready: Batch[] = [];
let running = 0;
let queued = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const MAX_PENDING = 120;
const MAX_RUNNING = 2;

function optionalText(value: unknown, limit: number) {
  return typeof value === "string" && value.trim() && value.length <= limit ? value : undefined;
}

async function requestBatch(batch: Batch) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(resolveApiUrl("/api/v1/listing-translations/"), {
      method: "POST",
      credentials: "omit",
      cache: "no-store",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        listingIds: [...new Set(batch.items.map((item) => item.id))],
        targetLocale: batch.locale,
        mode: batch.mode,
      }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error("Translation unavailable");
    const payload: unknown = await response.json();
    const entries = payload && typeof payload === "object" && "translations" in payload
      ? payload.translations : undefined;
    if (!Array.isArray(entries) || entries.length > 20) throw new Error("Invalid translation response");
    for (const item of batch.items) {
      // Never apply a mismatched, duplicate, or stale edit response.
      const matching = entries.filter((entry) => entry && typeof entry === "object" &&
        entry.listingId === item.id && entry.sourceRevision === item.revision && entry.targetLocale === batch.locale);
      if (matching.length !== 1) {
        item.resolve(null);
        continue;
      }
      const entry = matching[0] as Record<string, unknown>;
      const title = optionalText(entry.title, 1_000);
      const description = optionalText(entry.description, batch.mode === "summary" ? 500 : 24_000);
      const pending = entry.pending === true;
      item.resolve(title || description || pending ? {
        listingId: item.id, sourceRevision: item.revision, targetLocale: batch.locale,
        title, description, pending,
      } : null);
    }
  } catch {
    for (const item of batch.items) item.resolve(null);
  } finally {
    clearTimeout(timeout);
  }
}

function pump() {
  while (running < MAX_RUNNING && ready.length) {
    const batch = ready.shift()!;
    running++;
    void requestBatch(batch).finally(() => {
      queued -= batch.items.length;
      running--;
      pump();
    });
  }
}

function flush() {
  timer = undefined;
  for (const batch of batches.values()) ready.push(batch);
  batches.clear();
  pump();
}

export function fetchListingTranslation(
  market: string, locale: Locale, mode: TranslationMode, id: string, revision: string,
): Promise<TranslationEntry | null> {
  if (!isTranslationId(id) || !isTranslationRevision(revision) || queued >= MAX_PENDING) return Promise.resolve(null);
  return new Promise((resolve) => {
    const key = JSON.stringify([market, locale, mode]);
    const max = mode === "summary" ? 20 : 1;
    let batch = batches.get(key);
    if (batch && batch.items.length >= max) {
      ready.push(batch);
      batches.delete(key);
      batch = undefined;
    }
    if (!batch) {
      batch = { mode, locale, items: [] };
      batches.set(key, batch);
    }
    batch.items.push({ id, revision, resolve });
    queued++;
    if (!timer) timer = setTimeout(flush, 50);
  });
}
