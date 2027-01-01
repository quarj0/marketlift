"use client";

import Image from "next/image";
import { ListingPromotionBadges } from "@/components/listings/listing-promotion-badges";
import Link from "next/link";
import { useRef, useState } from "react";
import { Heart, MapPin, ShieldCheck } from "lucide-react";
import { useListingTranslation } from "@/hooks/use-listing-translation";
import { ListingTranslationToggle } from "./listing-translation-toggle";
import { useSavedListingAction } from "@/hooks/use-saved-listing-action";
import { userFacingError } from "@/lib/api-error-messages";

import { AuthRequiredDialog } from "@/components/auth/auth-required-dialog";
import { formatRelativeDate } from "@/lib/utils";
import { useAuth } from "@/providers/auth-provider";
import { useLocale } from "@/providers/locale-provider";
import { useMarket } from "@/providers/market-provider";
import type { Listing, Seller } from "@/types";

export function ListingCard({
  listing,
  seller,
  variant = "grid",
  publicTranslation = false,
}: {
  listing: Listing;
  seller?: Seller | null;
  variant?: "grid" | "list";
  publicTranslation?: boolean;
}) {
  const list = variant === "list";
  const { isAuthenticated, hydrated, user } = useAuth();
  const { t, locale } = useLocale();
  const { formatMoney, market } = useMarket();
  const cardRef = useRef<HTMLElement>(null);
  const translation = useListingTranslation(listing, locale, market.code, "summary", publicTranslation, list, cardRef);
  const [authOpen, setAuthOpen] = useState(false);
  const saveAction = useSavedListingAction(listing.id);

  const isOwnListing = Boolean(user?.sellerProfile?.sellerId && user.sellerProfile.sellerId === listing.sellerId);
  const saved = saveAction.saved;
  const sellerVerified = seller?.verified ?? Boolean(listing.sellerVerified);

  function toggleSaved() {
    if (isOwnListing) return;
    if (!isAuthenticated) {
      setAuthOpen(true);
      return;
    }
    saveAction.toggle();
  }

  return (
    <>
      <article ref={cardRef}
        className={`group overflow-hidden rounded-xl border bg-white shadow-sm transition hover:border-slate-300 hover:shadow-md ${list ? "sm:grid sm:grid-cols-[240px_1fr]" : ""}`}
      >
        <div
          className={`relative overflow-hidden bg-slate-100 ${list ? "aspect-16/10 sm:aspect-auto sm:min-h-40" : "aspect-16/10"}`}
        >
          <Link
            href={`/listing/${listing.slug}`}
            className="relative block h-full"
            aria-label={t("listing.view", { title: translation.title })}
          >
            {listing.images[0] ? (
              <Image
                src={listing.images[0]}
                alt={translation.title}
                fill
                loading="lazy"
                decoding="async"
                className="object-cover transition duration-300 group-hover:scale-[1.02]"
                sizes={
                  list
                    ? "(min-width:640px) 240px, 100vw"
                    : "(max-width:640px) 50vw, (max-width:1280px) 33vw, 25vw"
                }
              />
            ) : (
              <div className="grid h-full w-full place-items-center bg-slate-50 px-3 text-center text-xs text-slate-500">
                {locale === "pt-BR" ? "Anúncio sem foto" : "Listing without a photo"}
              </div>
            )}
          </Link>

          {hydrated && !isOwnListing && <button
            type="button"
            onClick={toggleSaved}
            disabled={saveAction.isPending || saveAction.isLoading}
            aria-label={
              saved
                ? t("listing.unsave", { title: translation.title })
                : t("listing.save", { title: translation.title })
            }
            aria-pressed={saved}
            translate="no"
            className="absolute right-2.5 top-2.5 grid size-11 place-items-center rounded-full bg-white/95 text-slate-700 shadow-md transition hover:bg-white focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-60"
          >
            <Heart
              className={`size-5 transition-colors ${saved ? "fill-rose-500 text-rose-500" : ""}`}
            />
          </button>}

          {saveAction.error && (
            <span role="alert" className="absolute bottom-2 left-2 right-2 rounded-lg bg-white/95 px-2 py-1.5 text-xs font-medium text-rose-700 shadow-sm">
              {userFacingError(saveAction.error, locale, locale === "pt-BR" ? "Não foi possível atualizar os salvos." : "Couldn't update saved listings.")}
            </span>
          )}
        </div>

        <div className={`min-w-0 p-2.5 ${list ? "sm:p-4" : "sm:p-3"}`}>
          <div className="flex items-start justify-between gap-2">
            <p className="shrink-0 text-base font-black tracking-tight text-slate-950 sm:text-lg">
              {formatMoney(listing.price)}
            </p>
            <ListingPromotionBadges listing={listing} className="min-w-0 justify-end text-right" />
          </div>
          <Link
            href={`/listing/${listing.slug}`}
            className={`mt-1 line-clamp-2 block font-semibold leading-5 text-slate-800 hover:text-brand-700 ${list ? "text-base" : "min-h-9 text-xs sm:min-h-10 sm:text-sm"}`}
          >
            {translation.title}
          </Link>

          {list && (
            <p className="mt-2 line-clamp-2 text-sm text-slate-500">
              {translation.description}
            </p>
          )}

          {translation.available && <ListingTranslationToggle locale={locale} original={translation.original} onToggle={translation.toggle} compact />}

          <div className="mt-2.5 flex flex-wrap items-center gap-1 text-[10px] text-slate-500 sm:text-[11px]">
            <MapPin className="size-3.5 shrink-0" />
            {listing.location.city}, {listing.location.stateCode}
            <span aria-hidden="true">·</span>
            {formatRelativeDate(listing.createdAt, locale)}
          </div>

          {sellerVerified && (
            <div className="mt-1.5 flex items-center gap-1 text-[10px] font-bold text-emerald-700 sm:text-[11px]">
              <ShieldCheck className="size-4" />
              {t("listing.verifiedSeller")}
            </div>
          )}
        </div>
      </article>

      <AuthRequiredDialog
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        action="save this listing"
      />
    </>
  );
}
