"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eye,
  Heart,
  MapPin,
  MessageCircle,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Star,
  Store,
  X,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { listingService } from "@/services/listing.service";
import { sellerService } from "@/services/seller.service";
import { messagingService } from "@/services/messaging.service";
import { socialService } from "@/services/social.service";
import { formatReadableDate, formatRelativeDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { ListingCard } from "./listing-card";
import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { ReportDialog } from "@/components/feedback/report-dialog";
import { ListingAvailabilityReport } from "./listing-availability-report";
import { SellerReviewPreview } from "./seller-review-preview";
import { EmptyState, InlineError } from "@/components/feedback/async-states";
import { useAuth } from "@/providers/auth-provider";
import { useLocale } from "@/providers/locale-provider";
import { useMarket } from "@/providers/market-provider";

export function ListingDetailsClient({ slug, initialListing }: { slug: string; initialListing?: Awaited<ReturnType<typeof listingService.getListing>> }) {
  const { isAuthenticated, hydrated, user } = useAuth();
  const { t, locale, tr, categoryName } = useLocale();
  const { formatMoney, market, enabledMarkets } = useMarket();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [active, setActive] = useState(0);
  const [gallery, setGallery] = useState(false);
  const [phoneVisible, setPhoneVisible] = useState(false);
  const [authAction, setAuthAction] = useState<string | null>(null);
  const [customOffer, setCustomOffer] = useState("");
  const [customOfferError, setCustomOfferError] = useState("");
  const [viewCountOverride, setViewCountOverride] = useState<number | null>(null);

  const listingQuery = useQuery({
    queryKey: ["listing", slug],
    queryFn: () => listingService.getListing(slug),
    initialData: initialListing,
  });
  const listing = listingQuery.data;
  const shownViews = viewCountOverride ?? listing?.views ?? 0;
  const sellerQuery = useQuery({
    queryKey: ["seller", listing?.sellerId],
    queryFn: () => sellerService.getSeller(listing!.sellerId),
    enabled: Boolean(listing?.sellerId),
  });
  const similarQuery = useQuery({
    queryKey: ["similar", listing?.id],
    queryFn: () => listingService.getSimilar(listing!.id),
    enabled: Boolean(listing),
  });
  const savedQuery = useQuery({
    queryKey: ["saved-listing-ids"],
    queryFn: socialService.getSavedIds,
    enabled: isAuthenticated,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!listing?.id) return;

    const key = `__v:${listing.id}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "pending");
    } catch {
      // sessionStorage may be unavailable; the backend still deduplicates signed-in viewers.
    }

    let cancelled = false;
    void listingService
      .recordView(listing.id)
      .then((views) => {
        if (!cancelled) setViewCountOverride(views);
        try {
          window.sessionStorage.setItem(key, "recorded");
        } catch {}
      })
      .catch(() => {
        try {
          window.sessionStorage.removeItem(key);
        } catch {}
      });

    return () => {
      cancelled = true;
    };
  }, [listing?.id]);
  const openConversation = async (conversation: Awaited<ReturnType<typeof messagingService.startConversation>>) => {
    queryClient.setQueryData(["conversation", conversation.id], conversation);
    await queryClient.invalidateQueries({ queryKey: ["conversations"] });
    router.push(`/messages/${conversation.id}`);
  };

  const messageMutation = useMutation({
    mutationFn: () => messagingService.startConversation(listing!.id),
    onSuccess: openConversation,
  });
  const offerMutation = useMutation({
    mutationFn: async (amount: number) => {
      const conversation = await messagingService.startConversation(listing!.id);
      const amountText = formatMoney(amount, listingMarket.currency);
      const text = locale === "pt-BR"
        ? `Gostaria de fazer uma oferta de ${amountText}.`
        : `I would like to make an offer of ${amountText}.`;
      await messagingService.sendMessage(conversation.id, { text });
      return conversation;
    },
    onSuccess: openConversation,
  });
  const saveMutation = useMutation({
    mutationFn: () => {
      if (!listing || (user?.sellerProfile?.sellerId && listing.sellerId === user.sellerProfile.sellerId)) {
        throw new Error("You cannot save your own listing.");
      }
      return socialService.toggleSaved(listing.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["saved-listing-ids"] });
      queryClient.invalidateQueries({ queryKey: ["saved-listings"] });
    },
  });

  if (listingQuery.isLoading)
    return (
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid animate-pulse gap-6 lg:grid-cols-[1fr_360px]">
          <div className="space-y-4">
            <div className="aspect-4/3 rounded-3xl bg-slate-200" />
            <div className="h-64 rounded-3xl bg-white" />
          </div>
          <div className="h-96 rounded-3xl bg-white" />
        </div>
      </main>
    );
  if (listingQuery.isError)
    return (
      <main className="mx-auto max-w-3xl px-4 py-12">
        <InlineError
          title={t("listing.loadError")}
          description={t("listing.loadErrorBody")}
          onRetry={() => listingQuery.refetch()}
        />
      </main>
    );
  if (!listing)
    return (
      <main className="mx-auto max-w-3xl px-4 py-12">
        <EmptyState
          title={t("listing.unavailable")}
          description={t("listing.unavailableBody")}
          href="/search"
          action={t("listing.browse")}
        />
      </main>
    );

  const seller = sellerQuery.data;
  const image = listing.images[active] || listing.images[0];
  const isOwnListing = Boolean(user?.sellerProfile?.sellerId && user.sellerProfile.sellerId === listing.sellerId);
  const saved = savedQuery.data?.includes(listing.id) ?? false;
  const listingMarket =
    enabledMarkets.find((item) => item.countryCode === listing.location.countryCode) ||
    market;
  const offerFractionDigits = listingMarket.currency === "XOF" ? 0 : 2;
  const offerUnit = 10 ** -offerFractionDigits;
  const normalizeOffer = (value: number) =>
    Math.round(value / offerUnit) * offerUnit;
  const offerRoundingStep = listing.price >= 10_000
    ? 100
    : listing.price >= 1_000
      ? 50
      : listing.price >= 100
        ? 10
        : listing.price >= 10
          ? 1
          : offerUnit;
  const suggestedOffers = Array.from(
    new Set(
      [0.95, 0.9, 0.85]
        .map((factor) =>
          Math.floor((listing.price * factor) / offerRoundingStep) * offerRoundingStep,
        )
        .map(normalizeOffer)
        .filter((amount) => amount > 0 && amount < listing.price),
    ),
  );

  const submitOffer = (amount: number) => {
    setCustomOfferError("");
    const normalizedAmount = normalizeOffer(amount);
    if (!Number.isFinite(normalizedAmount) || normalizedAmount < offerUnit) {
      setCustomOfferError(
        locale === "pt-BR" ? "Digite um valor válido." : "Enter a valid amount.",
      );
      return;
    }
    if (normalizedAmount >= listing.price) {
      setCustomOfferError(
        locale === "pt-BR"
          ? "A oferta deve ser menor que o preço anunciado."
          : "Your offer must be below the asking price.",
      );
      return;
    }
    requireAuth("make an offer", () => offerMutation.mutate(normalizedAmount));
  };

  function requireAuth(action: string, callback?: () => void) {
    if (!isAuthenticated) {
      setAuthAction(action);
      return;
    }
    callback?.();
  }

  return (
    <>
      <main className="mx-auto max-w-7xl px-4 py-4 pb-28 sm:px-6 sm:py-6 lg:px-8 lg:pb-8">
        <nav
          aria-label={t("listing.breadcrumbLabel")}
          className="mb-3 flex min-w-0 items-center gap-1.5 overflow-hidden text-xs text-slate-500"
        >
          <Link
            href="/"
            className="shrink-0 font-medium transition hover:text-brand-700 hover:underline"
          >
            {t("listing.breadcrumbHome")}
          </Link>

          <ChevronRight
            className="size-3.5 shrink-0 text-slate-300"
            aria-hidden="true"
          />

          <Link
            href={`/category/${listing.category}`}
            className="shrink-0 font-medium transition hover:text-brand-700 hover:underline"
          >
            {categoryName(listing.category)}
          </Link>

          <ChevronRight
            className="size-3.5 shrink-0 text-slate-300"
            aria-hidden="true"
          />

          <span
            aria-current="page"
            className="min-w-0 truncate font-medium text-slate-700"
            title={listing.title}
          >
            {listing.title}
          </span>
        </nav>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_330px]">
          <section className="min-w-0">
            <div className="overflow-hidden rounded-2xl border bg-white shadow-sm sm:rounded-3xl">
              <div className="relative aspect-4/3 w-full overflow-hidden bg-slate-100 sm:aspect-16/10">
                <Image
                  src={image}
                  alt={`${listing.title}, image ${active + 1}`}
                  fill
                  loading="eager"
                  fetchPriority="high"
                  className="object-cover"
                  sizes="(min-width:1024px) 70vw, 100vw"
                />

                <button
                  type="button"
                  onClick={() => setGallery(true)}
                  className="absolute inset-0 z-1 rounded-[inherit] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-brand-400"
                  aria-label={t("listing.galleryOpen")}
                >
                  <span className="sr-only">{t("listing.galleryOpen")}</span>
                </button>

                {listing.images.length > 1 && (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        setActive(
                          (active - 1 + listing.images.length) %
                            listing.images.length,
                        )
                      }
                      className="absolute left-3 top-1/2 z-20 -translate-y-1/2 rounded-full border border-slate-200/80 bg-white/95 text-slate-800 shadow-lg backdrop-blur hover:bg-white hover:text-slate-950"
                      aria-label={t("listing.previousImage")}
                    >
                      <ChevronLeft className="size-5" aria-hidden="true" />
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        setActive((active + 1) % listing.images.length)
                      }
                      className="absolute right-3 top-1/2 z-20 -translate-y-1/2 rounded-full border border-slate-200/80 bg-white/95 text-slate-800 shadow-lg backdrop-blur hover:bg-white hover:text-slate-950"
                      aria-label={t("listing.nextImage")}
                    >
                      <ChevronRight className="size-5" aria-hidden="true" />
                    </Button>
                  </>
                )}

                <span className="pointer-events-none absolute bottom-3 right-3 z-20 rounded-full bg-slate-950/75 px-3 py-1.5 text-xs font-bold text-white backdrop-blur">
                  {active + 1} / {listing.images.length}
                </span>
              </div>
              {listing.images.length > 1 && (
                <div className="marketlift-scrollbar flex gap-2 overflow-x-auto p-3 sm:p-4">
                  {listing.images.map((src, index) => (
                    <button
                      type="button"
                      key={src}
                      onClick={() => setActive(index)}
                      aria-label={t("listing.showImage", { number: index + 1 })}
                      aria-pressed={active === index}
                      className={`relative size-16 shrink-0 overflow-hidden rounded-xl border-2 sm:size-20 ${active === index ? "border-brand-600" : "border-transparent"}`}
                    >
                      <Image
                        src={src}
                        alt=""
                        fill
                        className="object-cover"
                        sizes="80px"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {listing.videoUrl && (
              <div className="mt-5 overflow-hidden rounded-2xl border bg-black shadow-sm sm:rounded-3xl">
                <video
                  src={listing.videoUrl}
                  controls
                  preload="metadata"
                  playsInline
                  className="max-h-[70vh] w-full"
                />
              </div>
            )}

            <article className="mt-4 rounded-xl border bg-white p-4 sm:p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap gap-2">
                    {listing.featured && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-black text-amber-800">
                        {t("listing.featured")}
                      </span>
                    )}
                    {listing.urgent && (
                      <span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-black text-rose-700">
                        {t("listing.urgent")}
                      </span>
                    )}
                  </div>
                  <h1 className="mt-2 text-xl font-black leading-tight text-slate-950 sm:text-2xl">
                    {listing.title}
                  </h1>
                  <p className="mt-2 text-2xl font-black text-brand-700">
                    {formatMoney(listing.price)}
                  </p>
                </div>
                {hydrated && !isOwnListing && <Button
                  variant="outline"
                  aria-pressed={saved}
                  loading={saveMutation.isPending}
                  loadingText={t("listing.saving")}
                  onClick={() =>
                    requireAuth("save this listing", () =>
                      saveMutation.mutate(),
                    )
                  }
                >
                  <Heart
                    className={`size-4 ${saved ? "fill-rose-500 text-rose-500" : ""}`}
                  />
                  {saved ? t("listing.saved") : t("common.save")}
                </Button>}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-y py-3 text-xs text-slate-500">
                <span className="flex items-center gap-1">
                  <MapPin className="size-4" />
                  {listing.location.city}, {listing.location.stateCode}
                  {listing.location.district
                    ? ` · ${listing.location.district}`
                    : ""}
                </span>
                <div className="ml-auto flex items-center gap-3">
                  <span>{formatRelativeDate(listing.createdAt, locale)}</span>
                  <span className="flex items-center gap-1">
                    <Eye className="size-4" />
                    {t("listing.views", {
                      count: shownViews.toLocaleString(
                        locale === "pt-BR" ? "pt-BR" : "en-US",
                      ),
                    })}
                  </span>
                </div>
              </div>
              <div className="mt-5">
                <h2 className="text-lg font-black">
                  {t("listing.description")}
                </h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">
                  {listing.description}
                </p>
              </div>
              {listing.specifications && (
                <div className="mt-5">
                  <h2 className="text-base font-bold text-slate-900">
                    {t("listing.specifications")}
                  </h2>
                  <dl className="mt-2 grid gap-x-8 sm:grid-cols-2">
                    {Object.entries(listing.specifications).map(
                      ([key, value]) => (
                        <div
                          key={key}
                          className="border-b border-slate-200 py-2"
                        >
                          <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                            {tr(key)}
                          </dt>
                          <dd className="mt-0.5 text-[13px] font-medium leading-5 text-slate-800">
                            {tr(String(value))}
                          </dd>
                        </div>
                      ),
                    )}
                  </dl>
                </div>
              )}
              <div className="mt-7 flex justify-end border-t pt-5 text-xs text-slate-400">
                <ReportDialog
                  targetType="listing"
                  targetId={listing.id}
                  triggerLabel={t("listing.report")}
                />
              </div>
            </article>

            {seller && <SellerReviewPreview seller={seller} />}
          </section>

          <aside className="self-start lg:sticky lg:top-32">
            {sellerQuery.isLoading ? (
              <div className="h-80 animate-pulse rounded-2xl bg-slate-100" />
            ) : sellerQuery.isError ? (
              <InlineError
                title={t("listing.sellerUnavailable")}
                description={t("listing.sellerUnavailableBody")}
                onRetry={() => sellerQuery.refetch()}
              />
            ) : seller ? (
              <div className="rounded-2xl border bg-white p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <Image
                    src={seller.avatar}
                    alt={seller.name}
                    width={58}
                    height={58}
                    className="size-14.5 rounded-full object-cover"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-black">
                      <span className="truncate">{seller.name}</span>
                      {seller.verified && (
                        <ShieldCheck className="size-4 shrink-0 text-emerald-600" />
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-1 text-sm">
                      <Star className="size-4 fill-amber-400 text-amber-400" />
                      {seller.rating}
                      <span className="text-slate-400">({seller.reviews})</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {seller.location.city}, {seller.location.stateCode}
                    </p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-2.5 text-center text-[11px]">
                  <div>
                    <strong className="block text-sm text-slate-900">
                      {seller.responseRate}%
                    </strong>
                    {t("listing.responseRate")}
                  </div>
                  <div>
                    <strong className="block text-sm text-slate-900">
                      {formatReadableDate(seller.memberSince, locale)}
                    </strong>
                    {t("listing.memberSinceLabel")}
                  </div>
                </div>
                {seller.type === "business" &&
                  (seller.storeAddress || (seller.opensAt && seller.closesAt)) && (
                    <div className="mt-3 space-y-2 border-t pt-3 text-xs text-slate-600">
                      {seller.storeAddress && (
                        <div className="flex items-start gap-2">
                          <Store className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="font-bold text-slate-800">{t("seller.storeAddress")}</p>
                            <p className="mt-0.5 break-words">{seller.storeAddress}</p>
                          </div>
                        </div>
                      )}
                      {seller.opensAt && seller.closesAt && (
                        <div className="flex items-start gap-2">
                          <Clock3 className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden="true" />
                          <div>
                            <p className="font-bold text-slate-800">{t("seller.workingHours")}</p>
                            <p className="mt-0.5">{seller.opensAt}–{seller.closesAt}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                <div className="mt-4 space-y-2">
                  <Button
                    loading={messageMutation.isPending}
                    loadingText={locale === "pt-BR" ? "Abrindo..." : "Opening..."}
                    onClick={() =>
                      requireAuth("message the seller", () => messageMutation.mutate())
                    }
                  >
                    <MessageCircle className="size-4" />
                    {t("listing.messageSeller")}
                  </Button>
                  {messageMutation.isError && (
                    <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700" role="alert">
                      {messageMutation.error instanceof Error
                        ? messageMutation.error.message
                        : locale === "pt-BR"
                          ? "Não foi possível abrir a conversa."
                          : "Unable to open the conversation."}
                    </p>
                  )}
                  {seller.phone && (
                    <div className="space-y-2">
                      {!phoneVisible ? (
                        <Button variant="outline" className="w-full" onClick={() => setPhoneVisible(true)}>
                          <Phone className="size-4" />
                          {t("listing.showContact")}
                        </Button>
                      ) : (
                        <a
                          href={`tel:${String(seller.phone || "").replace(/[^+\d]/g, "")}`}
                          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-brand-700 hover:border-brand-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                          aria-label={locale === "pt-BR" ? `Ligar para ${seller.phone}` : `Call ${seller.phone}`}
                        >
                          <Phone className="size-4" />
                          {seller.phone}
                        </a>
                      )}
                      {phoneVisible && (
                        <button
                          type="button"
                          className="block w-full text-center text-xs font-semibold text-brand-700 underline underline-offset-2"
                          onClick={() => {
                            const escaped = (value: string) => value.replace(/\\/g, "\\\\").replace(/\n/g, " ").replace(/,/g, "\\,").replace(/;/g, "\\;");
                            const vcard = [
                              "BEGIN:VCARD",
                              "VERSION:3.0",
                              `FN:${escaped(seller.name || "Marketlift seller")}`,
                              `TEL;TYPE=CELL:${String(seller.phone || "").replace(/[^+\d]/g, "")}`,
                              "END:VCARD",
                              "",
                            ].join("\r\n");
                            const url = URL.createObjectURL(new Blob([vcard], { type: "text/vcard;charset=utf-8" }));
                            const link = document.createElement("a");
                            link.href = url;
                            link.download = "marketlift-seller.vcf";
                            document.body.appendChild(link);
                            link.click();
                            link.remove();
                            window.setTimeout(() => URL.revokeObjectURL(url), 2000);
                          }}
                        >
                          {locale === "pt-BR" ? "Salvar contato" : "Save contact"}
                        </button>
                      )}
                    </div>
                  )}
                  {hydrated && !isOwnListing && <Button
                    variant="ghost"
                    className="w-full"
                    aria-pressed={saved}
                    loading={saveMutation.isPending}
                    loadingText={t("listing.saving")}
                    onClick={() =>
                      requireAuth("save this listing", () =>
                        saveMutation.mutate(),
                      )
                    }
                  >
                    <Heart
                      className={`size-4 ${saved ? "fill-rose-500 text-rose-500" : ""}`}
                    />
                    {saved ? t("listing.saved") : t("listing.saveListing")}
                  </Button>}
                </div>

                {listing.negotiable && (
                  <div className="mt-4 rounded-xl border bg-slate-50 p-3">
                    <p className="text-sm font-bold">
                      {locale === "pt-BR" ? "Fazer uma oferta" : "Make an offer"}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {suggestedOffers.map((amount) => (
                        <Button
                          key={amount}
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={offerMutation.isPending}
                          onClick={() => submitOffer(amount)}
                        >
                          {formatMoney(amount, listingMarket.currency)}
                        </Button>
                      ))}
                    </div>
                    <form
                      className="mt-3 flex gap-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        submitOffer(Number(customOffer));
                      }}
                    >
                      <Input
                        type="number"
                        min={offerUnit}
                        max={Math.max(offerUnit, listing.price - offerUnit)}
                        step={offerUnit}
                        inputMode="decimal"
                        value={customOffer}
                        onChange={(event) => {
                          setCustomOffer(event.target.value);
                          setCustomOfferError("");
                        }}
                        placeholder={locale === "pt-BR" ? "Seu valor" : "Your price"}
                        aria-label={locale === "pt-BR" ? "Valor da sua oferta" : "Your offer amount"}
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={offerMutation.isPending || !customOffer.trim()}
                      >
                        {locale === "pt-BR" ? "Enviar" : "Send"}
                      </Button>
                    </form>
                    {customOfferError && (
                      <p className="mt-2 text-xs font-semibold text-rose-700">
                        {customOfferError}
                      </p>
                    )}
                    {offerMutation.isError && (
                      <p role="alert" className="mt-2 text-xs font-semibold text-rose-700">
                        {offerMutation.error instanceof Error &&
                        /vacation mode/i.test(offerMutation.error.message)
                          ? (locale === "pt-BR"
                            ? "Este vendedor está em modo de férias e não aceita novas conversas ou ofertas no momento."
                            : "This seller is in vacation mode and cannot accept new conversations or offers right now.")
                          : offerMutation.error instanceof Error
                            ? offerMutation.error.message
                            : locale === "pt-BR"
                              ? "Não foi possível enviar a oferta. Tente novamente."
                              : "Unable to send the offer. Please try again."}
                      </p>
                    )}
                  </div>
                )}
                <Button variant="outline" className="mt-2 w-full" asChild>
                  <Link href={`/seller/${seller.id}`}>
                    {t("listing.viewSeller")}
                  </Link>
                </Button>
              </div>
            ) : null}

            <ListingAvailabilityReport listingId={listing.id} />

            <div className="mt-3 text-xs leading-5 text-slate-600">
              <div className="flex gap-2">
                <ShieldAlert className="mt-0.5 size-5 shrink-0" />
                <p>
                  <strong>{t("listing.safetyTitle")}</strong>{" "}
                  {t("listing.safetyBody")}
                </p>
              </div>
            </div>
          </aside>
        </div>

        <section className="mt-9">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-brand-700">
                {t("listing.keepBrowsing")}
              </p>
              <h2 className="text-xl font-black">{t("listing.similar")}</h2>
            </div>
            <Link
              href={`/category/${listing.category}`}
              className="text-sm font-bold text-brand-700 hover:underline"
            >
              {t("listing.viewMore")}
            </Link>
          </div>
          {similarQuery.isLoading ? (
            <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
              {[1, 2, 3, 4].map((item) => (
                <div
                  key={item}
                  className="h-72 animate-pulse rounded-2xl bg-slate-100"
                />
              ))}
            </div>
          ) : similarQuery.isError ? (
            <div className="mt-5">
              <InlineError
                title={t("listing.similarUnavailable")}
                description={t("listing.similarUnavailableBody")}
                onRetry={() => similarQuery.refetch()}
              />
            </div>
          ) : similarQuery.data?.length ? (
            <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
              {similarQuery.data.map((item) => (
                <ListingCard key={item.id} listing={item} />
              ))}
            </div>
          ) : (
            <div className="mt-5">
              <EmptyState
                title={t("listing.noSimilar")}
                description={t("listing.noSimilarBody")}
                href={`/category/${listing.category}`}
                action={t("listing.browseCategory")}
              />
            </div>
          )}
        </section>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-[1fr_1.4fr] gap-2 border-t bg-white/98 p-3 pb-[max(.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_30px_rgba(15,23,42,.08)] backdrop-blur lg:hidden">
        {seller.phone && phoneVisible ? (
          <Button asChild variant="outline">
            <a href={`tel:${String(seller.phone || "").replace(/[^+\d]/g, "")}`} aria-label={locale === "pt-BR" ? `Ligar para ${seller.phone}` : `Call ${seller.phone}`}>
              <Phone className="size-4" />
              {t("listing.callSeller")}
            </a>
          </Button>
        ) : (
          <Button variant="outline" disabled={!seller.phone} onClick={() => setPhoneVisible(true)}>
            <Phone className="size-4" />
            {t("listing.contact")}
          </Button>
        )}
        <Button
          loading={messageMutation.isPending}
          loadingText={locale === "pt-BR" ? "Abrindo..." : "Opening..."}
          onClick={() =>
            requireAuth("message the seller", () => messageMutation.mutate())
          }
        >
          <MessageCircle className="size-4" />
          {t("listing.messageSeller")}
        </Button>
      </div>

      <Dialog open={gallery} onOpenChange={setGallery}>
        <DialogContent
          showCloseButton={false}
          className="w-[min(94vw,1120px)] max-w-[94vw] gap-0 rounded-2xl bg-white p-2 shadow-2xl ring-1 ring-white/30 sm:max-w-5xl sm:rounded-3xl"
        >
          <DialogTitle className="sr-only">{t("listing.gallery")}</DialogTitle>
          <DialogDescription className="sr-only">
            {listing.title}
          </DialogDescription>

          <div className="relative h-[min(78dvh,760px)] w-full overflow-hidden rounded-xl bg-black sm:rounded-2xl">
            <Image
              src={image}
              alt={`${listing.title}, image ${active + 1}`}
              fill
              className="object-contain"
              sizes="(min-width: 1024px) 1024px, 94vw"
            />

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setGallery(false)}
              className="absolute right-3 top-3 z-20 bg-white/95 text-slate-950 shadow-lg hover:bg-white hover:text-slate-950"
              aria-label={t("listing.closeGallery")}
            >
              <X aria-hidden="true" />
            </Button>

            <span className="absolute bottom-3 right-3 z-10 rounded-full bg-slate-950/75 px-3 py-1.5 text-xs font-bold text-white backdrop-blur">
              {active + 1} / {listing.images.length}
            </span>

            {listing.images.length > 1 && (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() =>
                    setActive(
                      (active - 1 + listing.images.length) %
                        listing.images.length,
                    )
                  }
                  className="absolute left-3 top-1/2 z-10 -translate-y-1/2 bg-white/95 text-slate-950 shadow-lg hover:bg-white hover:text-slate-950"
                  aria-label={t("listing.previousImage")}
                >
                  <ChevronLeft aria-hidden="true" />
                </Button>

                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() =>
                    setActive((active + 1) % listing.images.length)
                  }
                  className="absolute right-3 top-1/2 z-10 -translate-y-1/2 bg-white/95 text-slate-950 shadow-lg hover:bg-white hover:text-slate-950"
                  aria-label={t("listing.nextImage")}
                >
                  <ChevronRight aria-hidden="true" />
                </Button>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
      <AuthRequiredDialog
        open={Boolean(authAction)}
        onClose={() => setAuthAction(null)}
        action={authAction || "continue"}
      />
    </>
  );
}
