"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { useQuery } from "@tanstack/react-query";
import {
  marketService,
  type MarketCapabilities,
  type MarketProfile,
  type ListingMediaPolicy,
} from "@/services/market.service";

const STORAGE_KEY = "__m";
const MARKET_CHANGE_EVENT = "marketlift:market-change";
let inMemoryMarketCode = "";

function subscribeMarket(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(MARKET_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(MARKET_CHANGE_EVENT, callback);
  };
}

function serverMarketCode() {
  // Same snapshot for SSR and first hydration render, including on Samsung Browser.
  return "";
}

const DEFAULT_LISTING_MEDIA: ListingMediaPolicy = { minListingImages: 3, maxListingImages: 6 };

const FALLBACK_MARKET: MarketProfile = {
  code: "BR",
  countryCode: "BR",
  countryName: "Brazil",
  dialCode: "+55",
  locale: "pt-BR",
  languageCode: "pt-br",
  currency: "BRL",
  currencySymbol: "R$",
  paymentProvider: "disabled",
  paymentMethods: [],
  identityLabel: "CPF",
  identityKey: "cpf",
  locationMode: "catalog",
  paymentsEnabled: false,
  commerceEnabled: false,
  identityVerificationEnabled: false,
};

type MarketContextValue = {
  market: MarketProfile;
  defaultMarket: MarketProfile;
  enabledMarkets: MarketProfile[];
  capabilities: MarketCapabilities | null;
  listingMediaPolicy: ListingMediaPolicy;
  paymentsEnabled: boolean;
  commerceEnabled: boolean;
  commerceEnabledForMarket: (code?: string | null) => boolean;
  identityVerificationEnabled: boolean;
  paymentsEnabledForMarket: (code?: string | null) => boolean;
  identityVerificationEnabledForMarket: (code?: string | null) => boolean;
  loading: boolean;
  setMarket: (code: string) => void;
  formatMoney: (value: number, currency?: string) => string;
};

const MarketContext = createContext<MarketContextValue | null>(null);

// Country-domain redirects can use /?market=GH on the canonical host.
// Only known country codes are accepted; the enabled-market API still gates
// whether a market can be selected, and no hostname owns user/session data.
const PUBLIC_MARKET_CODES = new Set(["BR", "GH", "NG", "KE", "ZA", "CI"]);
function linkedMarketCode() {
  if (typeof window === "undefined") return "";
  const code = new URLSearchParams(window.location.search)
    .get("market")?.trim().toUpperCase() || "";
  return PUBLIC_MARKET_CODES.has(code) ? code : "";
}

function readStoredMarketCode() {
  if (typeof window === "undefined") return "";
  const linked = linkedMarketCode();
  if (linked) return linked;
  try {
    return window.localStorage.getItem(STORAGE_KEY)?.trim().toUpperCase() || inMemoryMarketCode;
  } catch {
    return inMemoryMarketCode;
  }
}

export function MarketProvider({ children }: { children: ReactNode }) {
  const query = useQuery({
    queryKey: ["market-capabilities"],
    queryFn: marketService.getCapabilities,
    // Capabilities change rarely. Avoid waking every open mobile tab every minute.
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
  });
  // Never read localStorage in a useState initializer: that yields BR on the
  // server and GH on the first client render, causing hydration/reflow jitter.
  const selectedCode = useSyncExternalStore(subscribeMarket, readStoredMarketCode, serverMarketCode);

  const enabledMarkets = useMemo(
    () =>
      query.data?.enabledMarkets?.length
        ? query.data.enabledMarkets
        : [query.data?.active || FALLBACK_MARKET],
    [query.data],
  );
  const defaultMarket =
    query.data?.active || enabledMarkets[0] || FALLBACK_MARKET;
  const market =
    enabledMarkets.find((item) => item.code === selectedCode) || defaultMarket;

  useEffect(() => {
    if (!market?.code || typeof document === "undefined") return;
    document.documentElement.dataset.market = market.code;
    document.documentElement.dataset.currency = market.currency;
  }, [market.code, market.currency]);

  useEffect(() => {
    // Persist an explicitly linked country so normal in-app navigation keeps
    // the selected market after the entrypoint query parameter disappears.
    // A disabled country is never persisted.
    if (!query.data || typeof window === "undefined") return;
    const code = linkedMarketCode();
    if (!code || !enabledMarkets.some((item) => item.code === code)) return;
    inMemoryMarketCode = code;
    try {
      window.localStorage.setItem(STORAGE_KEY, code);
    } catch {
      // Memory-only market selection still works without storage access.
    }
    window.dispatchEvent(new Event(MARKET_CHANGE_EVENT));
  }, [enabledMarkets, query.data]);

  const setMarket = useCallback((code: string) => {
    const normalized = code.trim().toUpperCase();
    if (!enabledMarkets.some((item) => item.code === normalized)) return;
    // An explicit user selection overrides the country-domain entry link.
    // Remove only the entrypoint parameter; retain other query parameters.
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("market")) {
        url.searchParams.delete("market");
        window.history.replaceState(
          window.history.state, "",
          url.pathname + url.search + url.hash,
        );
      }
    }
    if (readStoredMarketCode() === normalized) return;
    inMemoryMarketCode = normalized;
    try {
      window.localStorage.setItem(STORAGE_KEY, normalized);
    } catch {
      // In-memory selection still works when storage is unavailable.
    }
    window.dispatchEvent(new Event(MARKET_CHANGE_EVENT));
  }, [enabledMarkets]);

  const formatMoney = useCallback(
    (value: number, currency = market.currency) => {
      try {
        return new Intl.NumberFormat(market.locale || "en", {
          style: "currency",
          currency,
          maximumFractionDigits: currency === "XOF" ? 0 : 2,
        }).format(value);
      } catch {
        return `${market.currencySymbol}${Number(value).toLocaleString()}`;
      }
    },
    [market.currency, market.currencySymbol, market.locale],
  );

  const paymentsEnabledForMarket = useCallback(
    (code?: string | null) => {
      const target =
        enabledMarkets.find(
          (item) => item.code === code?.trim().toUpperCase(),
        ) || market;
      return Boolean(target.paymentsEnabled);
    },
    [enabledMarkets, market],
  );

  const commerceEnabledForMarket = useCallback(
    (code?: string | null) => {
      const target = enabledMarkets.find((item) => item.code === code?.trim().toUpperCase()) || market;
      return Boolean(target.commerceEnabled);
    },
    [enabledMarkets, market],
  );

  const identityVerificationEnabledForMarket = useCallback(
    (code?: string | null) => {
      const target =
        enabledMarkets.find(
          (item) => item.code === code?.trim().toUpperCase(),
        ) || market;
      return Boolean(target.identityVerificationEnabled);
    },
    [enabledMarkets, market],
  );

  const value = useMemo<MarketContextValue>(
    () => ({
      market,
      defaultMarket,
      enabledMarkets,
      capabilities: query.data || null,
      listingMediaPolicy: query.data?.listingMedia || DEFAULT_LISTING_MEDIA,
      paymentsEnabled: Boolean(market.paymentsEnabled),
      commerceEnabled: Boolean(market.commerceEnabled),
      identityVerificationEnabled: Boolean(market.identityVerificationEnabled),
      paymentsEnabledForMarket,
      commerceEnabledForMarket,
      identityVerificationEnabledForMarket,
      loading: query.isLoading,
      setMarket,
      formatMoney,
    }),
    [
      market,
      defaultMarket,
      enabledMarkets,
      query.data,
      query.isLoading,
      setMarket,
      formatMoney,
      paymentsEnabledForMarket,
      commerceEnabledForMarket,
      identityVerificationEnabledForMarket,
    ],
  );

  return (
    <MarketContext.Provider value={value}>{children}</MarketContext.Provider>
  );
}

export function useMarket() {
  const value = useContext(MarketContext);
  if (!value) throw new Error("useMarket must be used inside MarketProvider.");
  return value;
}
