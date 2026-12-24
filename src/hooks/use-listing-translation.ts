"use client";

import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Locale } from "@/i18n/config";
import type { Listing } from "@/types";
import {
  fetchListingTranslation,
  isTranslationId,
  isTranslationRevision,
  revisionForFullSource,
  type TranslationMode,
} from "@/lib/listing-translation";

const subscribeHydration = () => () => {};
const clientHydrated = () => true;
const serverHydrated = () => false;

export function useListingTranslation(
  listing: Listing | null | undefined,
  locale: Locale,
  market: string,
  mode: TranslationMode,
  publicSurface: boolean,
  showDescription = true,
  visibilityRef?: RefObject<HTMLElement | null>,
) {
  const hydrated = useSyncExternalStore(subscribeHydration, clientHydrated, serverHydrated);
  const [visible, setVisible] = useState(false);
  const [originalKey, setOriginalKey] = useState<string | null>(null);
  const id = listing?.id ?? "";
  const title = listing?.title ?? "";
  const description = listing?.description ?? "";
  const serverRevision = listing?.translationRevision;
  const fullSource = listing?.translationSourceComplete !== false;
  const eligible = hydrated && publicSurface && listing?.translationPublic === true &&
    isTranslationId(id) && title.length <= 1_000 && description.length <= 24_000 &&
    (isTranslationRevision(serverRevision) || fullSource);

  useEffect(() => {
    if (!eligible || mode === "detail") return;
    const node = visibilityRef?.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(Boolean(entry?.isIntersecting));
    });
    observer.observe(node);
    return () => observer.disconnect();
    // Observe the actual mounted card, not entire page inventory.
  }, [eligible, id, mode, visibilityRef]);

  const query = useQuery({
    queryKey: eligible
      ? ["public-listing-translation", market, locale, mode, id, serverRevision ?? "", title, description]
      : ["public-listing-translation", "inactive"],
    enabled: eligible && (mode === "detail" || visible),
    queryFn: async () => {
      const revision = isTranslationRevision(serverRevision)
        ? serverRevision
        : await revisionForFullSource(title, description);
      return revision ? fetchListingTranslation(market, locale, mode, id, revision) : null;
    },
    staleTime: (query) => query.state.data && !query.state.data.pending ? 5 * 60_000 : 60_000,
    // The backend may queue work on first lookup. Poll only explicitly pending
    // current entries, at most three additional visible reads. TanStack stops
    // intervals when query is disabled/unmounted or the tab loses focus.
    refetchInterval: (query) => eligible && (mode === "detail" || visible) &&
      query.state.data?.pending === true && query.state.dataUpdateCount < 4 ? 4_000 : false,
    refetchIntervalInBackground: false,
    gcTime: 5 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    throwOnError: false,
  });

  const entry = eligible ? query.data : null;
  const translatedTitle = entry?.title ?? title;
  const translatedDescription = entry?.description ?? description;
  const available = Boolean(entry && (translatedTitle !== title ||
    (showDescription && translatedDescription !== description)));
  const key = JSON.stringify([market, locale, id, entry?.sourceRevision, title, description]);
  const original = originalKey === key;
  return {
    title: available && !original ? translatedTitle : title,
    description: available && !original ? translatedDescription : description,
    available,
    original,
    toggle: () => setOriginalKey(original ? null : key),
  };
}
