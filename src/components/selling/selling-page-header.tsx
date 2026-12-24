"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/providers/auth-provider";
import { useLocale } from "@/providers/locale-provider";

export function SellingPageHeader() {
  const { user } = useAuth();
  const { t } = useLocale();
  const firstName = user?.name?.trim().split(/\s+/)[0];

  return (
    <header className="mb-5 flex flex-col gap-4 sm:mb-7 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="text-xs font-black uppercase tracking-[.14em] text-brand-700">
          {t("selling.eyebrow")}
        </p>
        <h1 className="mt-1 text-balance text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
          {firstName
            ? t("selling.dashboard.hello", { name: firstName })
            : t("selling.dashboard.helloGeneric")}
        </h1>
        <p className="mt-1 max-w-2xl text-pretty text-sm leading-6 text-slate-500 sm:text-base">
          {t("selling.dashboard.body")}
        </p>
      </div>
      <Button asChild size="lg" className="w-full sm:w-auto">
        <Link href="/selling/listings/new">
          <Plus className="size-4" aria-hidden="true" />
          {t("selling.addListing")}
        </Link>
      </Button>
    </header>
  );
}
