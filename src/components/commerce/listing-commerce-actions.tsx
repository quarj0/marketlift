"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ShoppingBag } from "lucide-react";

import { Button } from "@/components/ui/button";
import { commerceService } from "@/services/commerce.service";
import { useAuth } from "@/providers/auth-provider";
import { useMarket } from "@/providers/market-provider";
import { useLocale } from "@/providers/locale-provider";

export function ListingCommerceActions({
  listingId,
  price,
}: {
  listingId: string;
  price: number;
}) {
  const { isAuthenticated } = useAuth();
  const { formatMoney } = useMarket();
  const { locale } = useLocale();
  const query = useQuery({
    queryKey: ["listing-commerce", listingId],
    queryFn: () => commerceService.getListingCommerce(listingId),
    staleTime: 30_000,
  });

  // For buyers, the purchase action is either available or absent.
  // Internal category modes and seller settings remain outside the listing UI.
  if (!query.data?.checkoutEnabled) return null;

  const checkoutHref = isAuthenticated
    ? `/checkout/${listingId}`
    : `/login?returnTo=${encodeURIComponent(`/checkout/${listingId}`)}`;

  return (
    <div className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-72">
      <Button asChild className="w-full shadow-lg">
        <Link href={checkoutHref}>
          <ShoppingBag className="size-4" aria-hidden="true" />
          {locale === "pt-BR" ? "Comprar agora" : "Buy now"} · {formatMoney(price)}
        </Link>
      </Button>
    </div>
  );
}
