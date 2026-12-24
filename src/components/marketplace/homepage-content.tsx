"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import {
  BadgeCheck,
  ChevronRight,
  Flag,
  MapPin,
  MessageCircle,
  ShieldCheck,
  ShoppingBag,
  UserCheck,
  Zap,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";

import { CategoryArtwork } from "@/components/categories/category-visual";
import { ListingCard } from "@/components/listings/listing-card";
import { SearchBar } from "@/components/search/search-bar";
import { SellerCard } from "@/components/seller/seller-card";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/providers/locale-provider";
import { useMarketplaceLocation } from "@/providers/marketplace-location-provider";
import { useMarket } from "@/providers/market-provider";
import { listingService } from "@/services/listing.service";
import { getHomeRecommendations } from "@/services/home-recommendations.service";
import { useAuth } from "@/providers/auth-provider";
import { marketplaceService } from "@/services/marketplace.service";
import type { Category, Listing } from "@/types";

function SectionHeading({
  eyebrow,
  title,
  description,
  href,
  action,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  href?: string;
  action: string;
}) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-widest text-lift-600">
          {eyebrow}
        </p>

        <h2 className="mt-1 text-balance font-display text-2xl font-extrabold tracking-tight text-ink-950 sm:text-[1.75rem]">
          {title}
        </h2>

        {description && (
          <p className="mt-1 max-w-2xl text-pretty text-sm leading-6 text-slate-600">
            {description}
          </p>
        )}
      </div>

      {href && (
        <Link
          href={href}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border bg-card px-4 py-2 text-sm font-bold text-ink-950 transition hover:border-brand-300 hover:text-brand-700"
        >
          {action}
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

function ListingSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
      <div className="aspect-4/3 animate-pulse bg-slate-200" />
      <div className="space-y-3 p-4">
        <div className="h-6 w-2/5 animate-pulse rounded bg-slate-200" />
        <div className="h-4 w-5/6 animate-pulse rounded bg-slate-200" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-slate-100" />
      </div>
    </div>
  );
}

function SellerSkeleton() {
  return (
    <div className="h-44 animate-pulse rounded-2xl border bg-white p-5 shadow-sm">
      <div className="flex gap-4">
        <div className="size-14 rounded-full bg-slate-200" />
        <div className="flex-1 space-y-2 pt-1">
          <div className="h-4 w-1/2 rounded bg-slate-200" />
          <div className="h-4 w-1/3 rounded bg-slate-100" />
        </div>
      </div>
      <div className="mt-6 h-10 rounded-xl bg-slate-100" />
    </div>
  );
}

function ListingSection({
  listings,
  loading,
  emptyMessage,
}: {
  listings?: Listing[];
  loading: boolean;
  emptyMessage: string;
}) {
  if (loading) {
    return (
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <ListingSkeleton key={index} />
        ))}
      </div>
    );
  }

  if (!listings?.length) {
    return (
      <div className="rounded-2xl border border-dashed bg-white px-6 py-8 text-center text-sm text-slate-500">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
      {listings.map((listing) => (
        <ListingCard publicTranslation key={listing.id} listing={listing} />
      ))}
    </div>
  );
}

function ErrorCard({ onRetry }: { onRetry: () => void }) {
  const { t } = useLocale();

  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-6">
      <p className="font-bold text-rose-900">{t("home.sectionError")}</p>

      <p className="mt-1 text-sm text-rose-700">{t("home.sectionErrorBody")}</p>

      <Button
        type="button"
        variant="outline"
        className="mt-4"
        onClick={onRetry}
      >
        {t("common.tryAgain")}
      </Button>
    </div>
  );
}

function PromoTile({
  href,
  image,
  eyebrow,
  title,
  cta,
  tone,
}: {
  href: string;
  image: string;
  eyebrow: string;
  title: string;
  cta: string;
  tone: "light" | "dark";
}) {
  const dark = tone === "dark";

  return (
    <Link
      href={href}
      className={`group relative isolate flex min-h-52 flex-col justify-between overflow-hidden rounded-3xl p-6 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${dark ? "bg-ink-900 text-white" : "bg-brand-50 text-ink-950"}`}
    >
      <Image
        src={image}
        alt=""
        fill
        sizes="(max-width: 1024px) 50vw, 420px"
        className="-z-20 object-cover transition duration-500 group-hover:scale-105"
      />
      <div
        className={`absolute inset-0 -z-10 bg-gradient-to-r ${dark ? "from-ink-950/90 via-ink-950/50 to-transparent" : "from-white/95 via-white/70 to-transparent"}`}
        aria-hidden="true"
      />
      <div className="max-w-[60%]">
        <p className={`text-xs font-bold uppercase tracking-widest ${dark ? "text-lift-300" : "text-brand-700"}`}>
          {eyebrow}
        </p>
        <h2 className="mt-2 text-balance font-display text-xl font-extrabold leading-tight sm:text-2xl">
          {title}
        </h2>
      </div>
      <span className={`inline-flex w-fit items-center gap-1 rounded-full px-4 py-2 text-sm font-bold transition ${dark ? "bg-lift-500 text-ink-950 group-hover:bg-lift-400" : "bg-ink-950 text-white group-hover:bg-ink-900"}`}>
        {cta}
        <ChevronRight className="size-4" aria-hidden="true" />
      </span>
    </Link>
  );
}

function TrustStrip() {
  const { locale } = useLocale();
  const pt = locale === "pt-BR";
  const items = [
    {
      Icon: BadgeCheck,
      title: pt ? "Vendedores verificados" : "Verified sellers",
      body: pt ? "Selo de identidade confirmada" : "Identity-checked badges",
    },
    {
      Icon: MessageCircle,
      title: pt ? "Chat seguro" : "Secure chat",
      body: pt ? "Converse sem expor seu número" : "Talk without sharing your number",
    },
    {
      Icon: MapPin,
      title: pt ? "Ofertas perto de você" : "Deals near you",
      body: pt ? "Filtre por cidade e bairro" : "Filter by city and district",
    },
    {
      Icon: Flag,
      title: pt ? "Moderação ativa" : "Active moderation",
      body: pt ? "Denuncie em um clique" : "Report in one tap",
    },
  ];

  return (
    <div className="mx-auto mt-4 max-w-7xl px-4 sm:px-6 lg:px-8">
      <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border lg:grid-cols-4">
        {items.map(({ Icon, title, body }) => (
          <li key={title} className="flex items-center gap-3 bg-card p-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-ink-950">{title}</p>
              <p className="truncate text-xs text-slate-500">{body}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CategoryGrid({
  categories,
  loading,
}: {
  categories?: Category[];
  loading: boolean;
}) {
  const { categoryName, locale } = useLocale();
  const [expanded, setExpanded] = useState(false);

  if (loading) {
    return (
      <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
        {Array.from({ length: 8 }).map((_, index) => (
          <div key={index} className="flex flex-col items-center gap-2">
            <div className="aspect-square w-full max-w-28 animate-pulse rounded-full bg-slate-200" />
            <div className="h-3 w-16 animate-pulse rounded bg-slate-200" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
      {categories?.map((category, index) => {
        return (
          <Link
            key={category.id}
            href={`/category/${category.id}`}
            className={`group flex min-w-0 flex-col items-center gap-2 rounded-2xl p-1 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${!expanded && index >= 9 ? "hidden sm:flex" : ""}`}
          >
            <div className="aspect-square w-full max-w-28 overflow-hidden rounded-full border bg-card shadow-sm ring-brand-200 transition duration-200 group-hover:-translate-y-0.5 group-hover:shadow-md group-hover:ring-4">
              <CategoryArtwork category={category} iconClassName="size-9 sm:size-10" />
            </div>

            <span className="line-clamp-2 text-xs font-semibold leading-4 text-ink-950 sm:text-sm sm:leading-5">
              {categoryName(category.id, category.name)}
            </span>
          </Link>
        );
      })}
      {(categories?.length ?? 0) > 9 && <Button className="col-span-3 sm:hidden" variant="outline" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? (locale === "pt-BR" ? "Mostrar menos" : "Show fewer") : (locale === "pt-BR" ? "Todas as categorias" : "All categories")}</Button>}
    </div>
  );
}

export function HomepageContent({
  initialCategories = [],
  initialFeed,
}: {
  initialCategories?: Category[];
  initialFeed?: Awaited<ReturnType<typeof marketplaceService.getHomeFeed>>;
}) {
  const { t, locale } = useLocale();
  const { market } = useMarket();
  const { user, hydrated } = useAuth();
  const { location } = useMarketplaceLocation();

  const categoriesQuery = useQuery({
    // Same key as CategoryNav so React Query shares/deduplicates this request.
    queryKey: ["categories"],
    queryFn: marketplaceService.getCategories,
    initialData: initialCategories.length ? initialCategories : undefined,
    staleTime: 5 * 60_000,
  });

  const homeFeedQuery = useQuery({
    queryKey: ["marketplace", "home-feed", market.code],
    queryFn: () => marketplaceService.getHomeFeed(market.code),
    staleTime: 60_000,
    initialData: market.code === "BR" ? initialFeed : undefined,
    // The server-rendered feed is cached. Verify it against the live API on
    // every visit so removed listings don't survive a browser/PWA refresh.
    initialDataUpdatedAt: 0,
    refetchOnMount: "always",
  });

  const recommendationsQuery = useQuery({
    queryKey: ["marketplace", "recommendations", market.code, user?.id ?? "guest"],
    queryFn: () => getHomeRecommendations(
      market.code,
      user?.id,
      user?.sellerProfile?.sellerId,
    ),
    enabled: hydrated,
    staleTime: 3 * 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const nearbyQuery = useQuery({
    queryKey: [
      "listings",
      "nearby",
      market.code,
      location.stateCode,
      location.city,
      location.district ?? "",
      location.latitude ?? null,
      location.longitude ?? null,
    ],
    queryFn: () => listingService.getNearby(location, 4),
    staleTime: 2 * 60_000,
    // Reopening a background mobile tab should not repeat a location search.
    refetchOnWindowFocus: false,
  });

  const sectionError =
    nearbyQuery.isError ||
    homeFeedQuery.isError ||
    categoriesQuery.isError;

  return (
    <main className="flex flex-col overflow-hidden">
      <section className="bg-background pt-4 sm:pt-6">
        <div className="mx-auto grid max-w-7xl gap-4 px-4 sm:px-6 lg:grid-cols-[1.65fr_1fr] lg:px-8">
          <div className="relative isolate flex min-h-[420px] flex-col justify-end overflow-hidden rounded-3xl bg-ink-950 p-5 text-white sm:p-8 lg:min-h-[460px] lg:p-10">
            <Image
              src="/images/home/hero-marketplace.png"
              alt=""
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 760px"
              className="-z-20 object-cover"
            />
            <div
              className="absolute inset-0 -z-10 bg-gradient-to-t from-ink-950 via-ink-950/75 to-ink-950/10"
              aria-hidden="true"
            />

            <span className="inline-flex w-fit items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold backdrop-blur">
              <ShoppingBag className="size-3.5" aria-hidden="true" />
              {t("home.localBadge")}
            </span>

            <h1 className="mt-4 max-w-2xl text-balance font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
              {t("home.heroTitle")}
            </h1>

            <p className="mt-3 max-w-xl text-pretty text-sm leading-6 text-slate-200 sm:text-base">
              {market.code === "BR"
                ? t("home.heroDescription")
                : `Explore cars, phones, homes, electronics and everyday items across ${market.countryName}—without unnecessary friction.`}
            </p>

            <div className="mt-6 max-w-3xl">
              <SearchBar />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-300">
                {t("home.popular")}
              </span>
              {[
                ["iPhone 15", "/search?q=iPhone+15"],
                ["Honda Civic", "/search?q=Honda+Civic"],
                [t("category.properties"), "/category/property"],
                ["Samsung S24", "/search?q=Samsung+S24"],
              ].map(([label, href]) => (
                <Link
                  key={href}
                  href={href}
                  className="rounded-full border border-white/20 bg-white/10 px-3 py-1.5 font-semibold text-white backdrop-blur transition hover:bg-white/20"
                >
                  {label}
                </Link>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <PromoTile
              href="/category/electronics"
              image="/images/home/promo-electronics.png"
              eyebrow={locale === "pt-BR" ? "Tecnologia" : "Tech"}
              title={locale === "pt-BR" ? "Celulares, notebooks e mais" : "Phones, laptops and more"}
              cta={locale === "pt-BR" ? "Explorar eletrônicos" : "Shop electronics"}
              tone="light"
            />
            <PromoTile
              href="/category/vehicles"
              image="/images/home/promo-vehicles.png"
              eyebrow={locale === "pt-BR" ? "Veículos" : "Vehicles"}
              title={locale === "pt-BR" ? "Encontre seu próximo carro" : "Find your next car"}
              cta={locale === "pt-BR" ? "Ver veículos" : "Browse vehicles"}
              tone="dark"
            />
          </div>
        </div>

        <TrustStrip />
      </section>

      {Boolean(recommendationsQuery.data?.length) && (
        <section className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 lg:px-8 lg:py-8">
          <SectionHeading
            eyebrow={locale === "pt-BR" ? "Para você" : "For you"}
            title={locale === "pt-BR" ? "Recomendados para você" : "Recommended for you"}
            description={locale === "pt-BR"
              ? "Com base nos seus anúncios visualizados e buscas recentes."
              : "Based on your recent searches and viewed listings."}
            href="/search"
            action={t("common.viewAll")}
          />
          <ListingSection
            listings={recommendationsQuery.data}
            loading={false}
            emptyMessage=""
          />
        </section>
      )}

      <section className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 lg:px-8 lg:py-8">
        <SectionHeading
          eyebrow={t("home.explore")}
          title={t("home.browseCategories")}
          description={t("home.browseCategoriesBody")}
          href="/search"
          action={t("common.viewAll")}
        />

        {categoriesQuery.isError ? (
          <ErrorCard onRetry={() => categoriesQuery.refetch()} />
        ) : (
          <CategoryGrid
            categories={categoriesQuery.data}
            loading={categoriesQuery.isLoading}
          />
        )}
      </section>

      {(nearbyQuery.isError || Boolean(nearbyQuery.data?.length)) && <section className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <SectionHeading
          eyebrow={`${location.city}, ${location.stateCode}`}
          title={t("home.nearbyTitle")}
          description={t("home.nearbyBody")}
          href={`/search?${new URLSearchParams({
            state: location.stateCode,
            city: location.city,
            ...(location.district ? { district: location.district } : {}),
            ...(Number.isFinite(location.latitude) &&
            Number.isFinite(location.longitude)
              ? {
                  latitude: String(location.latitude),
                  longitude: String(location.longitude),
                  radiusKm: "25",
                  sort: "distance",
                }
              : {}),
          }).toString()}`}
          action={t("common.viewAll")}
        />

        {nearbyQuery.isError ? (
          <ErrorCard onRetry={() => nearbyQuery.refetch()} />
        ) : (
          <ListingSection
            listings={nearbyQuery.data}
            loading={nearbyQuery.isLoading}
            emptyMessage={t("home.noNearby")}
          />
        )}
      </section>}

      {Boolean(homeFeedQuery.data?.featuredListings.length) && <section className="bg-white py-8 lg:py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeading
            eyebrow={t("home.premium")}
            title={t("home.featured")}
            description={t("home.featuredBody")}
            href="/search"
            action={t("home.seeFeatured")}
          />

          {homeFeedQuery.isError ? (
            <ErrorCard onRetry={() => homeFeedQuery.refetch()} />
          ) : (
            <ListingSection
              listings={homeFeedQuery.data?.featuredListings}
              loading={homeFeedQuery.isLoading}
              emptyMessage={t("home.noFeatured")}
            />
          )}
        </div>
      </section>}

      <section className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <SectionHeading
          eyebrow={t("home.justIn")}
          title={t("home.recent")}
          description={t("home.recentBody")}
          href="/search?sort=newest"
          action={t("home.browseNewest")}
        />

        {homeFeedQuery.isError ? (
          <ErrorCard onRetry={() => homeFeedQuery.refetch()} />
        ) : (
          <ListingSection
            listings={homeFeedQuery.data?.recentListings}
            loading={homeFeedQuery.isLoading}
            emptyMessage={locale === "pt-BR" ? "Ainda não há anúncios aqui. Publique o primeiro ou salve uma busca para receber novidades." : "No listings here yet. Post the first or save a search to hear about new arrivals."}
          />
        )}
        {homeFeedQuery.isSuccess && !homeFeedQuery.data.recentListings.length && <div className="mt-4 flex flex-wrap justify-center gap-3">
          <Button asChild><Link href="/selling/listings/new">{locale === "pt-BR" ? "Publicar anúncio" : "Post a listing"}</Link></Button>
          <Button asChild variant="outline"><Link href="/search">{locale === "pt-BR" ? "Criar uma busca" : "Create a search"}</Link></Button>
        </div>}
      </section>

      {(homeFeedQuery.data?.verifiedSellers.length ?? 0) > 0 && (
        <section className="border-y bg-slate-100/70 py-8 lg:py-10">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <SectionHeading
              eyebrow={t("home.trusted")}
              title={t("home.verifiedSellers")}
              description={t("home.verifiedSellersBody")}
              href="/search?verifiedOnly=true"
              action={t("home.viewListings")}
            />

            {homeFeedQuery.isError ? (
              <ErrorCard onRetry={() => homeFeedQuery.refetch()} />
            ) : homeFeedQuery.isLoading ? (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 3 }).map((_, index) => (
                  <SellerSkeleton key={index} />
                ))}
              </div>
            ) : homeFeedQuery.data?.verifiedSellers.length ? (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {homeFeedQuery.data.verifiedSellers.map((seller) => (
                  <SellerCard key={seller.id} seller={seller} />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed bg-white p-10 text-center text-sm text-slate-500">
                {t("home.noVerified")}
              </div>
            )}
          </div>
        </section>
      )}

      <section className="bg-ink-950 py-12 text-white lg:py-16">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-[.9fr_1.1fr] lg:px-8">
          <div className="self-center">
            <p className="text-xs font-bold uppercase tracking-widest text-lift-300">
              {t("home.tradeConfidence")}
            </p>

            <h2 className="mt-3 max-w-xl text-balance font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
              {t("home.safetyTitle")}
            </h2>

            <p className="mt-4 max-w-xl leading-7 text-slate-300">
              {t("home.safetyBody")}
            </p>

            <Button
              variant="outline"
              className="mt-6 border-white/20 bg-white/5 text-white hover:bg-white/10 hover:text-white"
              asChild
            >
              <Link href="/safety">{t("home.safetyGuide")}</Link>
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {[
              [
                UserCheck,
                t("home.safetyVerified"),
                t("home.safetyVerifiedBody"),
              ],
              [
                ShieldCheck,
                t("home.safetyProfiles"),
                t("home.safetyProfilesBody"),
              ],
              [Flag, t("home.safetyReporting"), t("home.safetyReportingBody")],
              [
                BadgeCheck,
                t("home.safetyModeration"),
                t("home.safetyModerationBody"),
              ],
            ].map(([Icon, title, body]) => {
              const SafetyIcon = Icon as typeof ShieldCheck;

              return (
                <div
                  key={String(title)}
                  className="rounded-2xl border border-white/10 bg-white/5 p-5"
                >
                  <span className="grid size-10 place-items-center rounded-xl bg-brand-400/10 text-brand-300">
                    <SafetyIcon className="size-5" />
                  </span>

                  <h3 className="mt-4 font-bold">{String(title)}</h3>

                  <p className="mt-2 text-sm leading-6 text-slate-400">
                    {String(body)}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <div className="grid overflow-hidden rounded-3xl bg-lift-50 lg:grid-cols-2">
          <div className="relative min-h-64 lg:order-2 lg:min-h-full">
            <Image
              src="/images/home/seller-photo.png"
              alt={locale === "pt-BR" ? "Vendedora fotografando um produto para anunciar" : "Seller photographing a product for a listing"}
              fill
              sizes="(max-width: 1024px) 100vw, 640px"
              className="object-cover"
            />
          </div>

          <div className="grid items-center gap-8 p-6 sm:p-10">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-2 rounded-full bg-lift-500 px-3 py-1 text-xs font-bold uppercase tracking-wider text-ink-950">
                <Zap className="size-3.5" aria-hidden="true" />
                {t("home.startSelling")}
              </span>

              <h2 className="mt-4 text-balance font-display text-3xl font-extrabold tracking-tight text-ink-950 sm:text-4xl">
                {t("home.sellTitle")}
              </h2>

              <p className="mt-4 text-base leading-7 text-slate-600">
                {t("home.sellBody")}
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <Button
                  size="lg"
                  className="bg-lift-500 font-extrabold text-ink-950 hover:bg-lift-400"
                  asChild
                >
                  <Link href="/selling/listings/new">
                    {t("home.postListing")}
                  </Link>
                </Button>

                <Button size="lg" variant="outline" className="bg-card" asChild>
                  <Link href="/selling/start">{t("home.exploreSelling")}</Link>
                </Button>
              </div>

              <ol className="mt-8 flex flex-col gap-3 text-sm text-slate-700">
                {[
                  ["1", t("home.journey1")],
                  ["2", t("home.journey2")],
                  ["3", t("home.journey3")],
                ].map(([number, text]) => (
                  <li key={number} className="flex items-center gap-3">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-ink-950 text-xs font-bold text-white">
                      {number}
                    </span>
                    {text}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      {sectionError && (
        <div className="sr-only" role="status">
          {t("home.sectionError")}
        </div>
      )}
    </main>
  );
}
