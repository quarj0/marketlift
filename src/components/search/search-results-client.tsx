"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  AlertTriangle,
  ChevronRight,
  Grid2X2,
  List,
  RotateCcw,
  SearchX,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ActiveFilters,
  type ActiveChip,
  type QuickFilter,
} from "@/components/search/active-filters";
import {
  ChoicePills,
  FIELD_LABEL_CLASS,
  FilterGroup,
  SELECT_CLASS,
  SwitchRow,
} from "@/components/search/filter-controls";
import { ResultsSkeleton } from "@/components/search/results-skeleton";
import {
  SaveSearchButton,
  SaveSearchCard,
} from "@/components/search/save-search-alert";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { listingService } from "@/services/listing.service";
import { rememberSearchInterest } from "@/lib/browsing-interests";
import { savedSearchService } from "@/services/saved-search.service";
import { brazilLocations, brazilRegions } from "@/data/brazil-locations";
import { locationService } from "@/services/location.service";
import { categoryService } from "@/services/category.service";
import { findCategoryPath, flattenCategories } from "@/lib/category-tree";
import { ListingCard } from "@/components/listings/listing-card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useLocale } from "@/providers/locale-provider";
import { useAuth } from "@/providers/auth-provider";
import { useMarket } from "@/providers/market-provider";
import type {
  CategoryFieldDefinition,
  ListingCondition,
  SearchFilters,
  SellerType,
} from "@/types";

const toNum = (value: string | null) =>
  value && !Number.isNaN(Number(value)) ? Number(value) : undefined;

function alertCriteria(filters: SearchFilters) {
  const criteria: Record<string, unknown> = {
    q: filters.q,
    category: filters.category,
    countryCode: filters.countryCode,
    state: filters.state,
    city: filters.city,
    district: filters.district,
    latitude: filters.latitude,
    longitude: filters.longitude,
    radiusKm: filters.radiusKm,
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
    condition: filters.condition,
    sellerType: filters.sellerType,
    verifiedOnly: filters.verifiedOnly || undefined,
    dateListed: filters.dateListed,
  };
  return Object.fromEntries(
    Object.entries(criteria).filter(
      ([, value]) =>
        value !== undefined &&
        value !== null &&
        value !== "" &&
        value !== false,
    ),
  );
}

function hasAlertableCriteria(filters: SearchFilters) {
  return Object.keys(alertCriteria(filters)).some(
    (key) => key !== "countryCode",
  );
}

function attributeFilters(
  params: URLSearchParams,
): SearchFilters["attributes"] {
  const attributes: NonNullable<SearchFilters["attributes"]> = {};

  params.forEach((value, key) => {
    const match = key.match(/^attr\.([a-z0-9_]+)(?:\.(min|max))?$/);
    if (!match || !value) return;
    const [, field, bound] = match;
    if (bound) {
      const current = attributes[field];
      const range =
        typeof current === "object" && current !== null ? current : {};
      range[bound as "min" | "max"] = Number(value);
      attributes[field] = range;
      return;
    }
    attributes[field] =
      value === "true" ? true : value === "false" ? false : value;
  });

  return attributes;
}

const PRIMARY_CATEGORY_FILTERS = new Set([
  "product_type",
  "make",
  "brand",
  "model",
  "year",
]);
const INLINE_CATEGORY_FILTER_LIMIT = 5;

function dependentFieldIds(
  fields: CategoryFieldDefinition[],
  parentId: string,
): string[] {
  const direct = fields.filter((field) => field.dependsOn === parentId);
  return direct.flatMap((field) => [
    field.id,
    ...dependentFieldIds(fields, field.id),
  ]);
}

function useFilters(categorySlug?: string): SearchFilters {
  const params = useSearchParams();
  const { market } = useMarket();
  const legacyLocation = params.get("location") || "";
  const legacyMatch = legacyLocation.match(
    /^(.*?)(?:,|\s)\s*([A-Za-z]{2})\s*$/,
  );
  const legacyState =
    legacyMatch && market.code === "BR"
      ? brazilLocations.find(
          (state) => state.code === legacyMatch[2].toUpperCase(),
        )
      : undefined;
  const state = params.get("state") || legacyState?.code || "";
  const city =
    params.get("city") || (legacyState ? legacyMatch?.[1].trim() || "" : "");
  const stateRow =
    market.code === "BR"
      ? brazilLocations.find((item) => item.code === state)
      : undefined;

  return {
    countryCode: market.code,
    q: params.get("q") || "",
    category: params.get("category") || categorySlug || "",
    region: params.get("region") || stateRow?.regionCode || "",
    state,
    city,
    district: params.get("district") || "",
    latitude: toNum(params.get("latitude") || params.get("lat")),
    longitude: toNum(params.get("longitude") || params.get("lng")),
    radiusKm: toNum(params.get("radiusKm") || params.get("radius_km")),
    minPrice: toNum(params.get("minPrice")),
    maxPrice: toNum(params.get("maxPrice")),
    attributes: attributeFilters(params),
    condition: (params.get("condition") || "") as ListingCondition | "",
    sellerType: (params.get("sellerType") || "") as SellerType | "",
    verifiedOnly: params.get("verified") === "1",
    dateListed: (params.get("date") || "") as SearchFilters["dateListed"],
    sort: (params.get("sort") || "relevant") as SearchFilters["sort"],
  };
}

function DynamicCategoryFilter({
  categoryId,
  field,
  attributes,
  dependentIds,
  dependentLabel,
  update,
}: {
  categoryId: string;
  field: CategoryFieldDefinition;
  attributes: NonNullable<SearchFilters["attributes"]>;
  dependentIds: string[];
  dependentLabel?: string;
  update: (patch: Record<string, string | undefined>) => void;
}) {
  const { t, tr } = useLocale();
  const current = attributes[field.id];
  const parentValue = field.dependsOn
    ? String(attributes[field.dependsOn] ?? "")
    : "";
  const needsRemoteOptions =
    field.type === "select" && (field.lazyOptions || Boolean(field.dependsOn));
  const optionsQuery = useQuery({
    queryKey: ["category-field-options", categoryId, field.id, parentValue],
    queryFn: () =>
      categoryService.getFieldOptions(
        categoryId,
        field.id,
        parentValue || undefined,
      ),
    enabled: needsRemoteOptions && (!field.dependsOn || Boolean(parentValue)),
    staleTime: 5 * 60_000,
  });
  const options = needsRemoteOptions
    ? (optionsQuery.data ?? [])
    : (field.options ?? []);
  const label = tr(field.label);

  if (field.type === "number") {
    const range =
      typeof current === "object" && current !== null ? current : {};
    return (
      <fieldset>
        <legend className="mb-2 block text-sm font-semibold">{label}</legend>
        <div className="grid grid-cols-2 gap-2">
          <Input
            aria-label={`${label} ${t("search.min")}`}
            type="number"
            defaultValue={range.min}
            key={`${field.id}-min-${range.min ?? ""}`}
            min={field.min}
            max={field.max}
            step={field.step}
            placeholder={t("search.min")}
            onBlur={(event) =>
              update({
                [`attr.${field.id}.min`]: event.target.value || undefined,
              })
            }
          />
          <Input
            aria-label={`${label} ${t("search.max")}`}
            type="number"
            defaultValue={range.max}
            key={`${field.id}-max-${range.max ?? ""}`}
            min={field.min}
            max={field.max}
            step={field.step}
            placeholder={t("search.max")}
            onBlur={(event) =>
              update({
                [`attr.${field.id}.max`]: event.target.value || undefined,
              })
            }
          />
        </div>
      </fieldset>
    );
  }

  if (field.type === "boolean") {
    return (
      <div>
        <label
          className="mb-2 block text-sm font-semibold"
          htmlFor={`attr-${field.id}`}
        >
          {label}
        </label>
        <select
          id={`attr-${field.id}`}
          value={typeof current === "boolean" ? String(current) : ""}
          onChange={(event) =>
            update({ [`attr.${field.id}`]: event.target.value || undefined })
          }
          className="h-11 w-full rounded-xl border bg-white px-3 text-sm"
        >
          <option value="">{t("search.all")}</option>
          <option value="true">{t("common.yes")}</option>
          <option value="false">{t("common.no")}</option>
        </select>
      </div>
    );
  }

  if (field.type === "select" || field.type === "multiselect") {
    return (
      <div>
        <label
          className="mb-2 block text-sm font-semibold"
          htmlFor={`attr-${field.id}`}
        >
          {label}
        </label>
        <select
          id={`attr-${field.id}`}
          value={typeof current === "string" ? current : ""}
          disabled={Boolean(field.dependsOn) && !parentValue}
          onChange={(event) => {
            const patch: Record<string, string | undefined> = {
              [`attr.${field.id}`]: event.target.value || undefined,
            };
            dependentIds.forEach((id) => {
              patch[`attr.${id}`] = undefined;
            });
            update(patch);
          }}
          className="h-11 w-full rounded-xl border bg-white px-3 text-sm disabled:bg-slate-100"
        >
          <option value="">
            {optionsQuery.isLoading
              ? t("search.loadingOptions")
              : t("search.all")}
          </option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {tr(option.label)}
            </option>
          ))}
        </select>
        {dependentLabel && !current ? (
          <p className="mt-1.5 text-xs leading-5 text-slate-500">
            {t("search.selectToRefine", { field: dependentLabel })}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div>
      <label
        className="mb-2 block text-sm font-semibold"
        htmlFor={`attr-${field.id}`}
      >
        {label}
      </label>
      <Input
        id={`attr-${field.id}`}
        defaultValue={typeof current === "string" ? current : ""}
        key={`${field.id}-${String(current ?? "")}`}
        placeholder={field.placeholder ? tr(field.placeholder) : label}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            update({
              [`attr.${field.id}`]: event.currentTarget.value || undefined,
            });
          }
        }}
        onBlur={(event) =>
          update({ [`attr.${field.id}`]: event.target.value || undefined })
        }
      />
    </div>
  );
}

export function SearchResultsClient({
  categorySlug,
}: { categorySlug?: string } = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const filters = useFilters(categorySlug);
  const { t, tr, categoryName, locale } = useLocale();
  const { user } = useAuth();
  const { market } = useMarket();
  const isBrazil = market.code === "BR";
  const [mobileFilters, setMobileFilters] = useState(false);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [showAllCategoryFilters, setShowAllCategoryFilters] = useState(false);
  const [categoryFilterModal, setCategoryFilterModal] = useState(false);
  const restoreMobileFiltersAfterCategoryModal = useRef(false);
  const searchParamsString = searchParams.toString();
  const latestSearchParams = useRef(searchParamsString);
  useEffect(() => {
    latestSearchParams.current = searchParamsString;
  }, [searchParamsString]);
  const cityFilterKey = `${filters.state}:${filters.city}`;
  const districtFilterKey = `${filters.state}:${filters.city}:${filters.district}`;
  const [cityDraftState, setCityDraftState] = useState<{
    key: string;
    value: string;
  } | null>(null);
  const [districtDraftState, setDistrictDraftState] = useState<{
    key: string;
    value: string;
  } | null>(null);
  const cityDraft =
    cityDraftState?.key === cityFilterKey
      ? cityDraftState.value
      : filters.city || "";
  const districtDraft =
    districtDraftState?.key === districtFilterKey
      ? districtDraftState.value
      : filters.district || "";
  const setCityDraft = (value: string) =>
    setCityDraftState({ key: cityFilterKey, value });
  const setDistrictDraft = (value: string) =>
    setDistrictDraftState({ key: districtFilterKey, value });
  const debouncedCityDraft = useDebouncedValue(cityDraft, 250);
  const debouncedDistrictDraft = useDebouncedValue(districtDraft, 250);

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: categoryService.getCategories,
    staleTime: 5 * 60_000,
  });
  const categories = categoriesQuery.data ?? [];
  const categoryEntries = flattenCategories(categories);
  const categoryPath = filters.category
    ? findCategoryPath(categories, filters.category)
    : undefined;
  const categoryConfigQuery = useQuery({
    queryKey: ["category-configuration", filters.category],
    queryFn: () => categoryService.getConfiguration(filters.category || ""),
    enabled: Boolean(filters.category),
    staleTime: 5 * 60_000,
  });

  const results = useInfiniteQuery({
    queryKey: ["listing-pages", market.code, filters],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      listingService.searchPage(filters, pageParam, signal),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const { isLoading, refetch } = results;
  const isError = results.isError && !results.data;
  const seen = new Set<string>();
  const sections = (results.data?.pages ?? []).map((page, index, pages) => ({
    ...page,
    showBoundary:
      page.geography?.expanded &&
      page.geography.key !== pages[index - 1]?.geography?.key,
    items: page.items.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    }),
  }));
  const data = sections.flatMap((page) => page.items);
  const searchHasResults = data.length > 0;
  useEffect(() => {
    if (!results.isSuccess || !searchHasResults) return;
    rememberSearchInterest({
      countryCode: market.code,
      userId: user?.id,
      query: filters.q,
      category: filters.category,
    });
    void queryClient.invalidateQueries({ queryKey: ["marketplace", "recommendations"] });
  }, [results.isSuccess, searchHasResults, market.code, user?.id, filters.q, filters.category, queryClient]);

  const sentinel = useRef<HTMLDivElement>(null);
  const {
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    isFetchNextPageError,
  } = results;
  useEffect(() => {
    const element = sentinel.current;
    if (
      !element ||
      !hasNextPage ||
      isFetchingNextPage ||
      isFetchNextPageError ||
      !("IntersectionObserver" in window)
    )
      return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void fetchNextPage();
      },
      { rootMargin: "200px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, isFetchNextPageError]);

  const saveAlert = useMutation({
    mutationFn: () =>
      savedSearchService.create({
        name:
          filters.q?.trim() ||
          `Search in ${filters.city || market.countryName}`,
        criteria: alertCriteria(filters),
        alertsEnabled: true,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["saved-searches"] });
    },
  });

  const selectedState = isBrazil
    ? brazilLocations.find((state) => state.code === filters.state)
    : undefined;
  const selectedRegionCode = filters.region || selectedState?.regionCode || "";
  const selectedRegion = isBrazil
    ? brazilRegions.find((region) => region.code === selectedRegionCode)
    : undefined;
  const states = isBrazil
    ? selectedRegionCode
      ? brazilLocations.filter(
          (state) => state.regionCode === selectedRegionCode,
        )
      : brazilLocations
    : [];
  const citiesQuery = useQuery({
    queryKey: [
      "location-cities",
      market.code,
      filters.state,
      debouncedCityDraft,
    ],
    queryFn: () =>
      locationService.getCities(
        market.code,
        filters.state || "",
        debouncedCityDraft,
        40,
      ),
    enabled: isBrazil
      ? Boolean(filters.state)
      : debouncedCityDraft.trim().length >= 2,
    staleTime: 24 * 60 * 60_000,
  });
  const neighborhoodsQuery = useQuery({
    queryKey: [
      "location-neighborhoods",
      market.code,
      filters.state,
      filters.city,
      debouncedDistrictDraft,
    ],
    queryFn: () =>
      locationService.getNeighborhoods(
        market.code,
        filters.state || "",
        filters.city || "",
        debouncedDistrictDraft,
      ),
    enabled: Boolean(filters.city),
    staleTime: 5 * 60_000,
  });
  const cities = citiesQuery.data?.length
    ? citiesQuery.data
    : isBrazil
      ? [...(selectedState?.cities ?? [])].filter((city) =>
          city
            .toLocaleLowerCase("pt-BR")
            .includes(cityDraft.toLocaleLowerCase("pt-BR")),
        )
      : [];
  const neighborhoods = neighborhoodsQuery.data ?? [];

  function replaceSearchParams(next: URLSearchParams) {
    const query = next.toString();
    latestSearchParams.current = query;
    window.history.replaceState(
      null,
      "",
      query ? `${pathname}?${query}` : pathname,
    );
  }

  function update(patch: Record<string, string | undefined>) {
    const next = new URLSearchParams(latestSearchParams.current);
    const changesManualLocation = [
      "region",
      "state",
      "city",
      "district",
      "location",
    ].some((key) => Object.prototype.hasOwnProperty.call(patch, key));

    if (changesManualLocation) {
      next.delete("latitude");
      next.delete("longitude");
      next.delete("lat");
      next.delete("lng");
      next.delete("radiusKm");
      next.delete("radius_km");
      if (next.get("sort") === "distance") next.set("sort", "relevant");
    }

    Object.entries(patch).forEach(([key, value]) => {
      if (value) next.set(key, value);
      else next.delete(key);
    });
    replaceSearchParams(next);
  }

  function clear() {
    setCityDraftState(null);
    setDistrictDraftState(null);
    setShowAllCategoryFilters(false);
    restoreMobileFiltersAfterCategoryModal.current = false;
    setCategoryFilterModal(false);
    replaceSearchParams(new URLSearchParams());
  }

  function closeCategoryFilterModal() {
    const restoreMobileFilters = restoreMobileFiltersAfterCategoryModal.current;
    restoreMobileFiltersAfterCategoryModal.current = false;
    setCategoryFilterModal(false);
    if (restoreMobileFilters) {
      window.requestAnimationFrame(() => setMobileFilters(true));
    }
  }

  const categoryFields = (categoryConfigQuery.data?.fields ?? []).filter(
    (field) => field.filterable,
  );
  const availableCategoryFields = categoryFields.filter(
    (field) =>
      !field.dependsOn || Boolean(filters.attributes?.[field.dependsOn]),
  );
  const primaryCategoryFields = availableCategoryFields.filter((field) =>
    PRIMARY_CATEGORY_FILTERS.has(field.id),
  );
  const fallbackCategoryFields = primaryCategoryFields.length
    ? []
    : availableCategoryFields.slice(0, 3);
  const baseCategoryFieldIds = new Set([
    ...primaryCategoryFields.map((field) => field.id),
    ...fallbackCategoryFields.map((field) => field.id),
  ]);
  const secondaryCategoryFields = availableCategoryFields.filter(
    (field) => !baseCategoryFieldIds.has(field.id),
  );
  const categoryFiltersUseModal =
    secondaryCategoryFields.length > INLINE_CATEGORY_FILTER_LIMIT;
  const alwaysVisibleCategoryIds = new Set([
    ...baseCategoryFieldIds,
    ...availableCategoryFields
      .filter((field) => filters.attributes?.[field.id] !== undefined)
      .map((field) => field.id),
  ]);
  const extraCategoryFields = availableCategoryFields.filter(
    (field) => !alwaysVisibleCategoryIds.has(field.id),
  );
  const visibleCategoryFields = categoryFiltersUseModal
    ? availableCategoryFields.filter((field) =>
        baseCategoryFieldIds.has(field.id),
      )
    : showAllCategoryFilters
      ? availableCategoryFields
      : availableCategoryFields.filter((field) =>
          alwaysVisibleCategoryIds.has(field.id),
        );
  const hasCoordinates =
    Number.isFinite(filters.latitude) && Number.isFinite(filters.longitude);
  const locationLabel =
    filters.city ||
    selectedState?.name ||
    selectedRegion?.name ||
    market.countryName;
  const count = data.length.toLocaleString(
    locale === "pt-BR" ? "pt-BR" : "en-US",
  );
  const countText = sections.some((page) => page.geography?.expanded)
    ? locale === "pt-BR"
      ? `${count} resultados carregados nesta busca`
      : `${count} results loaded for this search`
    : t(data.length === 1 ? "search.countOne" : "search.count", {
        count,
        location: locationLabel,
      });

  const currentSearchHref = `${pathname}${
    searchParams.toString() ? `?${searchParams.toString()}` : ""
  }`;
  const alertable = hasAlertableCriteria(filters);
  const portuguese = locale === "pt-BR";
  const L = (pt: string, en: string) => (portuguese ? pt : en);

  function changeCategory(value: string) {
    setShowAllCategoryFilters(false);
    restoreMobileFiltersAfterCategoryModal.current = false;
    setCategoryFilterModal(false);
    if (categorySlug) {
      router.replace(value ? `/category/${value}` : "/search");
      return;
    }
    const next = new URLSearchParams(latestSearchParams.current);
    [...next.keys()].forEach((key) => {
      if (key.startsWith("attr.")) next.delete(key);
    });
    if (value) next.set("category", value);
    else next.delete("category");
    replaceSearchParams(next);
  }

  function clearCoordinates() {
    update({
      latitude: undefined,
      longitude: undefined,
      lat: undefined,
      lng: undefined,
      radiusKm: undefined,
      radius_km: undefined,
      ...(filters.sort === "distance" ? { sort: "relevant" } : {}),
    });
  }

  function removeAttribute(id: string) {
    const patch: Record<string, string | undefined> = {
      [`attr.${id}`]: undefined,
      [`attr.${id}.min`]: undefined,
      [`attr.${id}.max`]: undefined,
    };
    dependentFieldIds(categoryFields, id).forEach((dependentId) => {
      patch[`attr.${dependentId}`] = undefined;
    });
    update(patch);
  }

  const numberLocale = portuguese ? "pt-BR" : "en-US";
  const conditionLabels: Record<string, string> = {
    "Brand New": t("search.condition.new"),
    Refurbished: t("search.condition.likeNew"),
    Used: t("search.condition.used"),
  };
  const dateLabels: Record<string, string> = {
    today: t("search.today"),
    week: t("search.last7"),
    month: t("search.last30"),
  };
  const removeLabel = (label: string) =>
    L(`Remover filtro ${label}`, `Remove filter ${label}`);

  const quickFilters: QuickFilter[] = [
    {
      key: "verified",
      label: t("search.verifiedOnly"),
      active: Boolean(filters.verifiedOnly),
      onToggle: () =>
        update({ verified: filters.verifiedOnly ? undefined : "1" }),
    },
    {
      key: "new",
      label: t("search.condition.new"),
      active: filters.condition === "Brand New",
      onToggle: () =>
        update({
          condition: filters.condition === "Brand New" ? undefined : "Brand New",
        }),
    },
    {
      key: "today",
      label: L("Publicados hoje", "Posted today"),
      active: filters.dateListed === "today",
      onToggle: () =>
        update({ date: filters.dateListed === "today" ? undefined : "today" }),
    },
    {
      key: "business",
      label: L("Vendedores empresa", "Business sellers"),
      active: filters.sellerType === "business",
      onToggle: () =>
        update({
          sellerType: filters.sellerType === "business" ? undefined : "business",
        }),
    },
  ];

  const chips: ActiveChip[] = [];
  const addChip = (key: string, label: string) =>
    chips.push({ key, label, removeLabel: removeLabel(label) });

  function removeChip(key: string) {
    if (key.startsWith("attr-")) {
      removeAttribute(key.slice(5));
      return;
    }
    switch (key) {
      case "q":
        update({ q: undefined });
        break;
      case "category":
        changeCategory("");
        break;
      case "region":
        update({
          region: undefined,
          state: undefined,
          city: undefined,
          district: undefined,
        });
        break;
      case "state":
        setCityDraft("");
        setDistrictDraft("");
        update({
          state: undefined,
          city: undefined,
          district: undefined,
          location: undefined,
        });
        break;
      case "city":
        setCityDraft("");
        setDistrictDraft("");
        update({ city: undefined, district: undefined, location: undefined });
        break;
      case "district":
        setDistrictDraft("");
        update({ district: undefined });
        break;
      case "radius":
        clearCoordinates();
        break;
      case "price":
        update({ minPrice: undefined, maxPrice: undefined });
        break;
      case "condition":
        update({ condition: undefined });
        break;
      case "sellerType":
        update({ sellerType: undefined });
        break;
      case "date":
        update({ date: undefined });
        break;
    }
  }

  if (filters.q) addChip("q", `“${filters.q}”`);
  if (filters.category && categoryPath?.length) {
    const last = categoryPath.at(-1);
    addChip("category", categoryName(last?.id || "", last?.name));
  }
  if (selectedRegion && !filters.state) addChip("region", selectedRegion.name);
  if (filters.state) addChip("state", selectedState?.name || filters.state);
  if (filters.city) addChip("city", filters.city);
  if (filters.district) addChip("district", filters.district);
  if (hasCoordinates) {
    addChip(
      "radius",
      filters.radiusKm
        ? L(`Raio de ${filters.radiusKm} km`, `Within ${filters.radiusKm} km`)
        : L("Perto de você", "Near you"),
    );
  }
  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    const min = filters.minPrice?.toLocaleString(numberLocale);
    const max = filters.maxPrice?.toLocaleString(numberLocale);
    const priceLabel =
      min !== undefined && max !== undefined
        ? `${min} – ${max}`
        : min !== undefined
          ? `${t("search.min")} ${min}`
          : `${t("search.max")} ${max}`;
    addChip("price", priceLabel);
  }
  if (filters.condition && filters.condition !== "Brand New") {
    addChip("condition", conditionLabels[filters.condition] ?? filters.condition);
  }
  if (filters.sellerType && filters.sellerType !== "business") {
    addChip(
      "sellerType",
      filters.sellerType === "individual"
        ? t("search.individual")
        : t("search.business"),
    );
  }
  if (filters.dateListed && filters.dateListed !== "today") {
    addChip("date", dateLabels[filters.dateListed] ?? filters.dateListed);
  }
  Object.entries(filters.attributes ?? {}).forEach(([id, value]) => {
    const field = categoryFields.find((candidate) => candidate.id === id);
    const fieldLabel = field ? tr(field.label) : id.replace(/_/g, " ");
    let valueLabel: string;
    if (typeof value === "boolean") {
      valueLabel = value ? t("common.yes") : t("common.no");
    } else if (typeof value === "object" && value !== null) {
      valueLabel = `${value.min ?? ""}–${value.max ?? ""}`;
    } else {
      const option = field?.options?.find(
        (candidate) => candidate.value === value,
      );
      valueLabel = option ? tr(option.label) : String(value);
    }
    addChip(`attr-${id}`, `${fieldLabel}: ${valueLabel}`);
  });

  const activeFilterCount =
    chips.length +
    [
      filters.verifiedOnly,
      filters.condition === "Brand New",
      filters.dateListed === "today",
      filters.sellerType === "business",
    ].filter(Boolean).length;
  const attributeCount = Object.keys(filters.attributes ?? {}).length;
  const locationCount =
    [filters.state || filters.region, filters.city, filters.district].filter(
      Boolean,
    ).length + (hasCoordinates ? 1 : 0);
  const priceCount =
    (filters.minPrice !== undefined ? 1 : 0) +
    (filters.maxPrice !== undefined ? 1 : 0);
  const sellerCount = (filters.sellerType ? 1 : 0) + (filters.verifiedOnly ? 1 : 0);

  const shortcutParent = filters.category
    ? categoryEntries.find(({ category }) => category.id === filters.category)
        ?.category
    : undefined;
  const categoryShortcuts = (
    shortcutParent ? (shortcutParent.subcategories ?? []) : categories
  ).filter((category) => category.active !== false);

  function renderPanel(p: string) {
    return (
      <div>
        <div className="pb-5">
          <label htmlFor={`${p}-keyword`} className={FIELD_LABEL_CLASS}>
            {t("search.keyword")}
          </label>
          <Input
            id={`${p}-keyword`}
            defaultValue={filters.q}
            key={`q-${filters.q}`}
            placeholder={t("search.what")}
            enterKeyHint="search"
            onKeyDown={(event) => {
              if (event.key === "Enter") update({ q: event.currentTarget.value });
            }}
          />
        </div>

        <FilterGroup
          title={t("search.category")}
          activeCount={filters.category ? 1 : 0}
        >
          <div>
            <label htmlFor={`${p}-category`} className="sr-only">
              {t("search.category")}
            </label>
            <select
              id={`${p}-category`}
              value={filters.category}
              onChange={(event) => changeCategory(event.target.value)}
              className={SELECT_CLASS}
            >
              <option value="">{t("search.allCategories")}</option>
              {categoryEntries.map(({ category, depth }) => (
                <option key={category.id} value={category.id}>
                  {`${"\u00A0\u00A0".repeat(depth)}${categoryName(category.id, category.name)}`}
                </option>
              ))}
            </select>
            {categoryPath?.length ? (
              <p className="mt-2 text-xs leading-5 text-slate-500">
                {categoryPath
                  .map((category) => categoryName(category.id, category.name))
                  .join(" › ")}
              </p>
            ) : null}
          </div>
        </FilterGroup>

        {categoryFields.length > 0 && (
          <FilterGroup
            title={t("search.categoryFilters")}
            activeCount={attributeCount}
          >
            {visibleCategoryFields.map((field) => {
              const child = categoryFields.find(
                (candidate) => candidate.dependsOn === field.id,
              );
              return (
                <DynamicCategoryFilter
                  key={field.id}
                  categoryId={filters.category || ""}
                  field={field}
                  attributes={filters.attributes ?? {}}
                  dependentIds={dependentFieldIds(categoryFields, field.id)}
                  dependentLabel={child ? tr(child.label) : undefined}
                  update={update}
                />
              );
            })}
            {categoryFiltersUseModal ? (
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => {
                  restoreMobileFiltersAfterCategoryModal.current = mobileFilters;
                  setMobileFilters(false);
                  setCategoryFilterModal(true);
                }}
                className="flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-200 px-3 text-sm font-semibold text-brand-700 transition hover:bg-slate-50"
              >
                {t("search.showMoreFilters", {
                  count: secondaryCategoryFields.length,
                })}
              </button>
            ) : extraCategoryFields.length > 0 || showAllCategoryFilters ? (
              <button
                type="button"
                aria-expanded={showAllCategoryFilters}
                onClick={() => setShowAllCategoryFilters((current) => !current)}
                className="flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-200 px-3 text-sm font-semibold text-brand-700 transition hover:bg-slate-50"
              >
                {showAllCategoryFilters
                  ? t("search.showFewerFilters")
                  : t("search.showMoreFilters", {
                      count: extraCategoryFields.length,
                    })}
              </button>
            ) : null}
          </FilterGroup>
        )}

        <FilterGroup title={t("search.location")} activeCount={locationCount}>
          {isBrazil ? (
            <>
              <div>
                <label htmlFor={`${p}-region`} className={FIELD_LABEL_CLASS}>
                  {t("search.region")}
                </label>
                <select
                  id={`${p}-region`}
                  value={selectedRegionCode}
                  onChange={(event) => {
                    setCityDraft("");
                    setDistrictDraft("");
                    update({
                      region: event.target.value,
                      state: undefined,
                      city: undefined,
                      district: undefined,
                      location: undefined,
                    });
                  }}
                  className={SELECT_CLASS}
                >
                  <option value="">{t("search.all")}</option>
                  {brazilRegions.map((region) => (
                    <option key={region.code} value={region.code}>
                      {region.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`${p}-state`} className={FIELD_LABEL_CLASS}>
                  {t("search.state")}
                </label>
                <select
                  id={`${p}-state`}
                  value={filters.state}
                  onChange={(event) => {
                    const state = brazilLocations.find(
                      (item) => item.code === event.target.value,
                    );
                    setCityDraft("");
                    setDistrictDraft("");
                    update({
                      state: event.target.value,
                      region: state?.regionCode || filters.region || undefined,
                      city: undefined,
                      district: undefined,
                      location: undefined,
                    });
                  }}
                  className={SELECT_CLASS}
                >
                  <option value="">{t("search.all")}</option>
                  {states.map((state) => (
                    <option key={state.code} value={state.code}>
                      {state.name} ({state.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`${p}-city`} className={FIELD_LABEL_CLASS}>
                  {t("search.city")}
                </label>
                <Input
                  id={`${p}-city`}
                  disabled={!filters.state}
                  value={cityDraft}
                  list={`${p}-city-suggestions`}
                  placeholder={
                    filters.state ? t("search.allCities") : t("search.state")
                  }
                  onChange={(event) => setCityDraft(event.target.value)}
                  onBlur={() => {
                    setDistrictDraft("");
                    update({
                      city: cityDraft.trim() || undefined,
                      district: undefined,
                      location: undefined,
                    });
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      setDistrictDraft("");
                      update({
                        city: cityDraft.trim() || undefined,
                        district: undefined,
                        location: undefined,
                      });
                    }
                  }}
                />
                <datalist id={`${p}-city-suggestions`}>
                  {cities.map((city) => (
                    <option key={city} value={city} />
                  ))}
                </datalist>
              </div>
            </>
          ) : (
            <>
              <div>
                <label htmlFor={`${p}-state`} className={FIELD_LABEL_CLASS}>
                  State / region
                </label>
                <Input
                  id={`${p}-state`}
                  value={filters.state}
                  placeholder="State or region"
                  onChange={(event) =>
                    update({ state: event.target.value || undefined })
                  }
                />
              </div>
              <div>
                <label htmlFor={`${p}-city`} className={FIELD_LABEL_CLASS}>
                  {t("search.city")}
                </label>
                <Input
                  id={`${p}-city`}
                  value={cityDraft}
                  list={`${p}-city-suggestions`}
                  placeholder={`City in ${market.countryName}`}
                  onChange={(event) => setCityDraft(event.target.value)}
                  onBlur={() => {
                    setDistrictDraft("");
                    update({
                      city: cityDraft.trim() || undefined,
                      district: undefined,
                    });
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      update({ city: cityDraft.trim() || undefined });
                    }
                  }}
                />
                <datalist id={`${p}-city-suggestions`}>
                  {cities.map((city) => (
                    <option key={city} value={city} />
                  ))}
                </datalist>
              </div>
            </>
          )}
          <div>
            <label htmlFor={`${p}-neighborhood`} className={FIELD_LABEL_CLASS}>
              {t("search.neighborhood")}
            </label>
            <Input
              id={`${p}-neighborhood`}
              disabled={!filters.city}
              value={districtDraft}
              list={`${p}-neighborhood-suggestions`}
              placeholder={t("selling.new.districtPlaceholder")}
              onChange={(event) => setDistrictDraft(event.target.value)}
              onBlur={() =>
                update({ district: districtDraft.trim() || undefined })
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  update({ district: districtDraft.trim() || undefined });
                }
              }}
            />
            <datalist id={`${p}-neighborhood-suggestions`}>
              {neighborhoods.map((district) => (
                <option key={district} value={district} />
              ))}
            </datalist>
          </div>
        </FilterGroup>

        <FilterGroup title={t("search.priceRange")} activeCount={priceCount}>
          <div className="grid grid-cols-2 gap-2">
            <Input
              aria-label={t("search.min")}
              inputMode="numeric"
              enterKeyHint="done"
              defaultValue={filters.minPrice}
              key={`min-${filters.minPrice}`}
              placeholder={t("search.min")}
              onBlur={(event) => update({ minPrice: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === "Enter")
                  update({ minPrice: event.currentTarget.value });
              }}
            />
            <Input
              aria-label={t("search.max")}
              inputMode="numeric"
              enterKeyHint="done"
              defaultValue={filters.maxPrice}
              key={`max-${filters.maxPrice}`}
              placeholder={t("search.max")}
              onBlur={(event) => update({ maxPrice: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === "Enter")
                  update({ maxPrice: event.currentTarget.value });
              }}
            />
          </div>
        </FilterGroup>

        <FilterGroup
          title={t("search.condition")}
          activeCount={filters.condition ? 1 : 0}
        >
          <ChoicePills
            label={t("search.condition")}
            value={filters.condition || ""}
            onChange={(value) => update({ condition: value || undefined })}
            options={[
              { value: "", label: t("search.all") },
              { value: "Brand New", label: t("search.condition.new") },
              { value: "Refurbished", label: t("search.condition.likeNew") },
              { value: "Used", label: t("search.condition.used") },
            ]}
          />
        </FilterGroup>

        <FilterGroup title={t("search.sellerType")} activeCount={sellerCount}>
          <ChoicePills
            label={t("search.sellerType")}
            value={filters.sellerType || ""}
            onChange={(value) => update({ sellerType: value || undefined })}
            options={[
              { value: "", label: t("search.all") },
              { value: "individual", label: t("search.individual") },
              { value: "business", label: t("search.business") },
            ]}
          />
          <SwitchRow
            label={t("search.verifiedOnly")}
            description={L(
              "Somente anunciantes com identidade confirmada.",
              "Only sellers with a confirmed identity.",
            )}
            checked={Boolean(filters.verifiedOnly)}
            onChange={(checked) =>
              update({ verified: checked ? "1" : undefined })
            }
          />
        </FilterGroup>

        <FilterGroup
          title={t("search.dateListed")}
          activeCount={filters.dateListed ? 1 : 0}
        >
          <ChoicePills
            label={t("search.dateListed")}
            value={filters.dateListed || ""}
            onChange={(value) => update({ date: value || undefined })}
            options={[
              { value: "", label: t("search.anyTime") },
              { value: "today", label: t("search.today") },
              { value: "week", label: t("search.last7") },
              { value: "month", label: t("search.last30") },
            ]}
          />
        </FilterGroup>
      </div>
    );
  }

  const viewButtonClass = (active: boolean) =>
    cn(
      "grid size-10 place-items-center rounded-lg outline-none transition focus-visible:ring-2 focus-visible:ring-brand-500",
      active
        ? "bg-brand-50 text-brand-700"
        : "text-slate-500 hover:bg-slate-50",
    );

  return (
    <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
      <header className="mb-4 sm:mb-6">
        {categoryPath?.length ? (
          <nav
            aria-label={t("search.categoryPath")}
            className="mb-2 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-sm text-slate-500"
          >
            <Link
              href="/search"
              className="rounded font-medium hover:text-brand-700"
            >
              {t("search.allCategories")}
            </Link>
            {categoryPath.map((category, index) => (
              <span key={category.id} className="flex items-center gap-1">
                <ChevronRight className="size-3.5" aria-hidden="true" />
                <Link
                  href={`/category/${category.id}`}
                  aria-current={
                    index === categoryPath.length - 1 ? "page" : undefined
                  }
                  className={cn(
                    "rounded hover:text-brand-700",
                    index === categoryPath.length - 1
                      ? "font-semibold text-slate-900"
                      : "font-medium",
                  )}
                >
                  {categoryName(category.id, category.name)}
                </Link>
              </span>
            ))}
          </nav>
        ) : null}
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
          {categoryPath?.length
            ? t("search.categoryResultsTitle", {
                category: categoryName(
                  categoryPath.at(-1)?.id || "",
                  categoryPath.at(-1)?.name,
                ),
              })
            : filters.q
              ? L(`Resultados para “${filters.q}”`, `Results for “${filters.q}”`)
              : t("search.resultsTitle")}
        </h1>
        <p
          className="mt-1 text-sm text-slate-600"
          role="status"
          aria-live="polite"
        >
          {isLoading ? t("search.searching") : countText}
        </p>
      </header>

      {categoryShortcuts.length > 0 && (
        <nav
          aria-label={
            shortcutParent
              ? L("Subcategorias", "Subcategories")
              : L("Categorias", "Categories")
          }
          className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {categoryShortcuts.slice(0, 14).map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => changeCategory(category.id)}
              className="min-h-10 shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-xs outline-none transition hover:border-brand-300 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              {categoryName(category.id, category.name)}
            </button>
          ))}
        </nav>
      )}

      <div className="grid gap-6 lg:grid-cols-[288px_minmax(0,1fr)] xl:gap-8">
        <aside
          aria-label={t("search.filters")}
          className="hidden self-start overflow-y-auto rounded-2xl border bg-white shadow-xs lg:sticky lg:top-28 lg:block lg:max-h-[calc(100dvh-8rem)]"
        >
          <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white/95 px-5 py-3 backdrop-blur">
            <h2 className="flex items-center gap-2 font-bold text-slate-900">
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              {t("search.filters")}
              {activeFilterCount > 0 && (
                <span className="grid min-w-5 place-items-center rounded-full bg-brand-600 px-1.5 text-[11px] font-bold leading-5 text-white">
                  {activeFilterCount}
                </span>
              )}
            </h2>
            <button
              type="button"
              onClick={clear}
              disabled={activeFilterCount === 0}
              className="inline-flex min-h-10 items-center rounded px-1 text-sm font-semibold text-brand-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand-500 disabled:pointer-events-none disabled:text-slate-400"
            >
              {t("search.clear")}
            </button>
          </div>
          <div className="px-5 py-5">{renderPanel("desktop")}</div>
        </aside>

        <section className="min-w-0" aria-label={t("search.listings")}>
          <div className="sticky top-0 z-30 -mx-4 border-b bg-slate-50/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                className="shrink-0 lg:hidden"
                onClick={() => setMobileFilters(true)}
                aria-haspopup="dialog"
              >
                <SlidersHorizontal className="size-4" aria-hidden="true" />
                {t("search.filters")}
                {activeFilterCount > 0 && (
                  <span className="grid min-w-5 place-items-center rounded-full bg-brand-600 px-1.5 text-[11px] font-bold leading-5 text-white">
                    {activeFilterCount}
                  </span>
                )}
              </Button>

              <p className="hidden min-w-0 flex-1 truncate text-sm text-slate-600 sm:block">
                {isLoading ? t("common.loading") : t("search.showing", { count })}
              </p>

              <div className="ml-auto flex min-w-0 items-center gap-2 sm:ml-0">
                {alertable && (
                  <SaveSearchButton
                    signedIn={Boolean(user)}
                    pending={saveAlert.isPending}
                    saved={saveAlert.isSuccess}
                    failed={saveAlert.isError}
                    portuguese={portuguese}
                    returnTo={currentSearchHref}
                    onSave={() => saveAlert.mutate()}
                  />
                )}
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="hidden text-sm text-slate-500 xl:inline"
                    aria-hidden="true"
                  >
                    {L("Ordenar", "Sort")}
                  </span>
                  <select
                    aria-label={t("search.sortLabel")}
                    value={filters.sort}
                    onChange={(event) => update({ sort: event.target.value })}
                    className={cn(
                      SELECT_CLASS,
                      "w-auto min-w-0 max-w-40 sm:max-w-none",
                    )}
                  >
                    <option value="relevant">{t("search.sort.relevant")}</option>
                    {hasCoordinates && (
                      <option value="distance">{t("search.sort.distance")}</option>
                    )}
                    <option value="newest">{t("search.sort.newest")}</option>
                    <option value="price_asc">{t("search.sort.lowest")}</option>
                    <option value="price_desc">{t("search.sort.highest")}</option>
                  </select>
                </div>
                <div
                  className="hidden rounded-xl border bg-white p-0.5 sm:flex"
                  role="group"
                  aria-label={L("Modo de exibição", "Display mode")}
                >
                  <button
                    type="button"
                    aria-pressed={view === "grid"}
                    onClick={() => setView("grid")}
                    className={viewButtonClass(view === "grid")}
                    aria-label={t("search.grid")}
                  >
                    <Grid2X2 className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-pressed={view === "list"}
                    onClick={() => setView("list")}
                    className={viewButtonClass(view === "list")}
                    aria-label={t("search.list")}
                  >
                    <List className="size-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="mb-5 mt-3">
            <ActiveFilters
              ariaLabel={L("Filtros rápidos e ativos", "Quick and active filters")}
              quickFilters={quickFilters}
              chips={chips}
              clearLabel={t("search.clearFilters")}
              onClear={clear}
              onRemoveChip={removeChip}
            />
          </div>

          {isLoading ? (
            <ResultsSkeleton view={view} />
          ) : isError ? (
            <div className="rounded-2xl border bg-white p-8 text-center sm:p-12">
              <span className="mx-auto grid size-12 place-items-center rounded-full bg-rose-50 text-rose-600">
                <AlertTriangle className="size-6" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-xl font-bold text-slate-900">
                {t("search.loadError")}
              </h2>
              <p className="mt-2 text-slate-600">{t("search.loadErrorBody")}</p>
              <Button className="mt-5" onClick={() => refetch()}>
                <RotateCcw className="size-4" aria-hidden="true" />
                {t("common.retry")}
              </Button>
            </div>
          ) : data.length ? (
            <div className="space-y-6">
              {sections.map((page, index) => (
                <div key={`${page.geography?.key}-${index}`}>
                  {page.showBoundary && (
                    <div
                      className="mb-4 rounded-xl border border-brand-100 bg-brand-50/60 px-4 py-3"
                      role="status"
                    >
                      <h2 className="text-sm font-semibold text-slate-900">
                        {portuguese
                          ? `Você viu todos os anúncios em ${index ? sections[index - 1].geography?.label : page.geography?.origin}.`
                          : `That’s all in ${index ? sections[index - 1].geography?.label : page.geography?.origin}.`}
                      </h2>
                      <p className="mt-0.5 text-sm text-slate-600">
                        {page.geography?.level === "unlocated"
                          ? portuguese
                            ? "Mais anúncios no país, sem distância disponível."
                            : "More listings in this country, without distance information."
                          : portuguese
                            ? `Continuando em ${page.geography?.label}, com os mesmos filtros de produto.`
                            : `Continuing in ${page.geography?.label}, with the same product filters.`}
                      </p>
                    </div>
                  )}
                  <div
                    className={
                      view === "grid"
                        ? "grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4"
                        : "grid gap-3 sm:gap-4"
                    }
                  >
                    {page.items.map((listing) => (
                      <ListingCard publicTranslation
                        key={listing.id}
                        listing={listing}
                        variant={view}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border bg-white p-6 text-center sm:p-12">
              <span className="mx-auto grid size-14 place-items-center rounded-full bg-slate-100 text-slate-500">
                <SearchX className="size-7" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-xl font-bold text-slate-900">
                {t("search.noResults")}
              </h2>
              <p className="mx-auto mt-2 max-w-md text-slate-600">
                {t("search.noResultsBody")}
              </p>

              <ul className="mx-auto mt-5 max-w-sm list-disc space-y-1.5 pl-5 text-left text-sm text-slate-600">
                <li>
                  {L(
                    "Verifique a ortografia ou use termos mais gerais.",
                    "Check the spelling or try more general terms.",
                  )}
                </li>
                <li>
                  {L(
                    "Remova alguns filtros para ampliar a busca.",
                    "Remove a few filters to widen the search.",
                  )}
                </li>
                <li>
                  {L(
                    "Tente uma localização ou faixa de preço maior.",
                    "Try a broader location or price range.",
                  )}
                </li>
              </ul>

              <Button variant="outline" className="mt-6" onClick={clear}>
                <RotateCcw className="size-4" aria-hidden="true" />
                {t("search.clearFilters")}
              </Button>

              {alertable && (
                <SaveSearchCard
                  signedIn={Boolean(user)}
                  pending={saveAlert.isPending}
                  saved={saveAlert.isSuccess}
                  failed={saveAlert.isError}
                  portuguese={portuguese}
                  returnTo={currentSearchHref}
                  onSave={() => saveAlert.mutate()}
                />
              )}
            </div>
          )}

          <div ref={sentinel} className="mt-8 text-center" aria-live="polite">
            {isFetchNextPageError && (
              <p role="alert" className="mb-3 text-sm text-rose-700">
                {L(
                  "Não foi possível carregar mais anúncios. Tente novamente.",
                  "Couldn’t load more listings. Please retry.",
                )}
              </p>
            )}
            {hasNextPage && (
              <Button
                variant="outline"
                size="lg"
                disabled={isFetchingNextPage}
                onClick={() => void fetchNextPage()}
              >
                {isFetchingNextPage
                  ? L("Carregando…", "Loading…")
                  : L("Carregar mais anúncios", "Load more listings")}
              </Button>
            )}
            {!hasNextPage && data.length > 0 && (
              <p className="text-sm text-slate-600">
                {sections.at(-1)?.geography?.windowLimited
                  ? L(
                      "Refine os filtros para ver mais resultados nesta área.",
                      "Refine your filters to see more results in this area.",
                    )
                  : L(
                      "Você viu todos os anúncios disponíveis para esta busca.",
                      "You’ve seen all available listings for this search.",
                    )}
              </p>
            )}
          </div>
        </section>
      </div>

      <Dialog open={mobileFilters} onOpenChange={setMobileFilters}>
        <DialogContent
          showCloseButton={false}
          className="top-auto bottom-0 left-0 flex max-h-[92dvh] w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-b-none rounded-t-3xl p-0 data-open:zoom-in-100 data-open:slide-in-from-bottom-10 data-closed:zoom-out-100 sm:top-0 sm:right-0 sm:bottom-0 sm:left-auto sm:h-dvh sm:max-h-none sm:max-w-md sm:rounded-none sm:data-open:slide-in-from-bottom-0 sm:data-open:slide-in-from-right-10 lg:hidden"
        >
          <div className="flex items-start justify-between gap-4 border-b px-5 py-4">
            <div>
              <DialogTitle className="text-lg font-bold">
                {t("search.filters")}
              </DialogTitle>
              <DialogDescription className="mt-1 text-xs text-slate-500">
                {t("search.refine")}
              </DialogDescription>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMobileFilters(false)}
              aria-label={t("search.closeFilters")}
              className="-mr-2 -mt-1"
            >
              <X className="size-5" aria-hidden="true" />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
            {renderPanel("mobile")}
          </div>
          <div className="grid grid-cols-[auto_1fr] gap-3 border-t bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            <Button
              variant="outline"
              onClick={clear}
              disabled={activeFilterCount === 0}
            >
              {t("search.clear")}
            </Button>
            <Button onClick={() => setMobileFilters(false)}>
              {t("search.showResults", { count })}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={categoryFilterModal}
        onOpenChange={(open) => {
          if (open) setCategoryFilterModal(true);
          else closeCategoryFilterModal();
        }}
      >
        <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-2xl">
          <div>
            <DialogTitle>{t("search.moreFiltersTitle")}</DialogTitle>
            <DialogDescription>
              {t("search.moreFiltersDescription")}
            </DialogDescription>
          </div>
          <div className="grid gap-5 py-2 sm:grid-cols-2">
            {secondaryCategoryFields.map((field) => {
              const child = categoryFields.find(
                (candidate) => candidate.dependsOn === field.id,
              );
              return (
                <DynamicCategoryFilter
                  key={field.id}
                  categoryId={filters.category || ""}
                  field={field}
                  attributes={filters.attributes ?? {}}
                  dependentIds={dependentFieldIds(categoryFields, field.id)}
                  dependentLabel={child ? tr(child.label) : undefined}
                  update={update}
                />
              );
            })}
          </div>
          <Button type="button" onClick={closeCategoryFilterModal}>
            {t("common.done")}
          </Button>
        </DialogContent>
      </Dialog>
    </main>
  );
}
