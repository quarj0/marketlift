"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ListingCard } from "@/components/listings/listing-card";
import { useLocale } from "@/providers/locale-provider";
import { SELLER_LISTING_PAGE_SIZE, socialService, type SellerListingPage } from "@/services/social.service";
import type { Seller } from "@/types";

/** One bounded public listing page at a time, even for large stores. */
export function SellerListings({ seller, initialPage }: {
  seller: Seller;
  initialPage: SellerListingPage | null;
}) {
  const { t } = useLocale();
  const [offset, setOffset] = useState(0);
  const query = useQuery({
    queryKey: ["seller-public-listings", seller.id, offset],
    queryFn: () => socialService.getSellerListingPage(seller.id, offset),
    initialData: offset === 0 ? initialPage ?? undefined : undefined,
  });
  const listings = query.data?.items ?? [];

  return (
    <section aria-labelledby="seller-listings-heading">
      <h2 id="seller-listings-heading" className="text-lg font-bold">
        {t("seller.activeListings")}
      </h2>
      {query.isPending ? (
        <p role="status" className="mt-4 text-sm text-slate-500">{t("common.loading")}</p>
      ) : query.isError ? (
        <div role="alert" className="mt-4 rounded-xl border bg-white p-4 text-sm">
          <p>{t("seller.listingsUnavailable")}</p>
          <Button type="button" variant="outline" className="mt-3" onClick={() => void query.refetch()}>
            {t("common.tryAgain")}
          </Button>
        </div>
      ) : listings.length ? (
        <div className="mt-3 grid grid-cols-2 gap-3 xl:grid-cols-3">
          {listings.map((listing) => (
            <ListingCard publicTranslation key={listing.id} listing={listing} seller={seller} />
          ))}
        </div>
      ) : (
        <div className="mt-4 rounded-2xl border border-dashed bg-white p-10 text-center text-sm text-slate-500">
          {t("seller.noListings")}
        </div>
      )}
      {(offset > 0 || query.data?.nextOffset != null) && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <Button type="button" variant="outline" disabled={offset === 0 || query.isFetching}
            onClick={() => setOffset((current) => Math.max(0, current - SELLER_LISTING_PAGE_SIZE))}>
            {t("seller.listingsPrevious")}
          </Button>
          <span role="status" className="text-sm text-slate-600">
            {t("seller.listingsPage", { page: offset / SELLER_LISTING_PAGE_SIZE + 1 })}
          </span>
          <Button type="button" variant="outline" disabled={query.data?.nextOffset == null || query.isFetching}
            onClick={() => { if (query.data?.nextOffset != null) setOffset(query.data.nextOffset); }}>
            {t("seller.listingsNext")}
          </Button>
        </div>
      )}
    </section>
  );
}
