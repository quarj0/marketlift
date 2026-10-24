"use client";

import { useLocale } from "@/providers/locale-provider";
import type { Listing } from "@/types";

export function ListingPromotionBadges({ listing, className = "" }: {
  listing: Pick<Listing, "featured" | "topSearch" | "urgent" | "homepage">;
  className?: string;
}) {
  const { locale } = useLocale();
  const pt = locale === "pt-BR";
  const badges = [
    { active: listing.featured, label: pt ? "Destaque" : "Featured", color: "bg-amber-100 text-amber-900" },
    { active: listing.topSearch, label: pt ? "Topo da busca" : "Top of Search", color: "bg-blue-100 text-blue-900" },
    { active: listing.urgent, label: pt ? "Urgente" : "Urgent", color: "bg-rose-100 text-rose-900" },
    { active: listing.homepage, label: pt ? "Destaque na página inicial" : "Homepage Featured", color: "bg-violet-100 text-violet-900" },
  ].filter((badge) => badge.active);
  if (!badges.length) return null;
  return <div className={`flex flex-wrap gap-1 ${className}`}>
    {badges.map((badge) => <span key={badge.label} className={`min-w-0 max-w-full rounded-md px-2 py-1 [overflow-wrap:anywhere] text-[10px] font-bold leading-tight shadow-sm ${badge.color}`}>{badge.label}</span>)}
  </div>;
}
