"use client";

import Image from "next/image";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Eye,
  FileText,
  MessageCircle,
  Pencil,
  Plus,
  RotateCw,
  Settings,
  ShieldAlert,
  Star,
  Store,
  TrendingUp,
} from "lucide-react";
import { sellingService } from "@/services/selling.service";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useLocale } from "@/providers/locale-provider";
import { useMarket } from "@/providers/market-provider";
import { useAuth } from "@/providers/auth-provider";
import type { ListingStatus } from "@/types";

const statusStyles: Record<ListingStatus, string> = {
  published: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  draft: "bg-slate-100 text-slate-700 ring-slate-200",
  paused: "bg-amber-50 text-amber-800 ring-amber-200",
  sold: "bg-brand-50 text-brand-800 ring-brand-200",
  expired: "bg-slate-100 text-slate-600 ring-slate-200",
  under_review: "bg-amber-50 text-amber-800 ring-amber-200",
  rejected: "bg-rose-50 text-rose-700 ring-rose-200",
  removed: "bg-rose-50 text-rose-700 ring-rose-200",
};

function DashboardSkeleton() {
  return (
    <div className="min-w-0 space-y-4" aria-busy="true">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <div
            key={index}
            className={cn(
              "h-28 animate-pulse rounded-2xl border bg-white",
              index === 0 && "col-span-2 sm:col-span-1",
            )}
          />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-2xl border bg-white" />
    </div>
  );
}

export function SellingDashboardClient() {
  const { user } = useAuth();
  const { paymentsEnabledForMarket, formatMoney } = useMarket();
  const paymentsEnabled = paymentsEnabledForMarket(user?.countryCode);
  const { t, tr, locale } = useLocale();
  const query = useQuery({
    queryKey: ["selling-dashboard"],
    queryFn: sellingService.getDashboard,
  });

  if (query.isLoading) return <DashboardSkeleton />;

  if (query.isError || !query.data) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center"
      >
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-white text-rose-600 ring-1 ring-rose-200">
          <AlertCircle className="size-6" aria-hidden="true" />
        </span>
        <h2 className="mt-3 text-balance font-black text-rose-900">
          {t("selling.dashboard.error")}
        </h2>
        <p className="mt-1 text-pretty text-sm text-rose-700">
          {t("selling.dashboard.errorBody")}
        </p>
        <Button
          variant="outline"
          className="mt-4 bg-white"
          onClick={() => query.refetch()}
        >
          <RotateCw className="size-4" aria-hidden="true" />
          {t("common.tryAgain")}
        </Button>
      </div>
    );
  }

  const data = query.data;
  const numberLocale = locale === "pt-BR" ? "pt-BR" : "en-US";
  const usage =
    data.plan.limit > 0
      ? Math.min(100, (data.plan.used / data.plan.limit) * 100)
      : 0;
  const slotsLeft = Math.max(0, data.plan.limit - data.plan.used);
  const planFull = data.plan.limit > 0 && data.plan.used >= data.plan.limit;
  const planNearLimit = !planFull && usage >= 80;

  const primaryStats = [
    {
      key: "active",
      label: t("selling.dashboard.active"),
      value: data.active.toLocaleString(numberLocale),
      icon: Store,
      href: "/selling/listings",
      hint: t("selling.dashboard.available", { count: slotsLeft }),
      featured: true,
    },
    {
      key: "views",
      label: t("selling.dashboard.views"),
      value: data.views.toLocaleString(numberLocale),
      icon: Eye,
      href: "/selling/listings",
      hint: null,
      featured: false,
    },
    {
      key: "messages",
      label: t("selling.dashboard.messages"),
      value: data.messages.toLocaleString(numberLocale),
      icon: MessageCircle,
      href: "/messages",
      hint: null,
      featured: false,
    },
  ] as const;

  const attention = [
    data.underReview > 0 && {
      key: "review",
      icon: ShieldAlert,
      label: t("selling.dashboard.attentionReview", { count: data.underReview }),
      href: "/selling/listings",
    },
    data.drafts > 0 && {
      key: "drafts",
      icon: FileText,
      label: t("selling.dashboard.attentionDrafts", { count: data.drafts }),
      href: "/selling/listings",
    },
    (planFull || planNearLimit) && {
      key: "plan",
      icon: TrendingUp,
      label: planFull
        ? t("selling.dashboard.attentionPlanFull")
        : t("selling.dashboard.attentionPlan"),
      href: paymentsEnabled ? "/selling/plan" : "/selling/listings",
    },
  ].filter(Boolean) as {
    key: string;
    icon: typeof Store;
    label: string;
    href: string;
  }[];

  const quickActions = [
    {
      href: "/selling/verification",
      label: t("selling.dashboard.quickVerify"),
      icon: BadgeCheck,
    },
    {
      href: "/selling/reviews",
      label: t("selling.dashboard.quickReviews"),
      icon: Star,
    },
    {
      href: "/selling/settings",
      label: t("selling.dashboard.quickSettings"),
      icon: Settings,
    },
  ];

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <section
        aria-label={t("selling.dashboard.toggleStats")}
        className="grid grid-cols-2 gap-3 sm:grid-cols-3"
      >
        {primaryStats.map(({ key, label, value, icon: Icon, href, hint, featured }) => (
          <Link
            key={key}
            href={href}
            className={cn(
              "group relative flex min-w-0 flex-col justify-between rounded-2xl border p-4 shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
              featured
                ? "col-span-2 border-brand-700 bg-brand-700 text-white hover:bg-brand-800 sm:col-span-1"
                : "bg-white hover:border-brand-200 hover:shadow-md",
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <span
                className={cn(
                  "text-xs font-bold leading-5 sm:text-sm",
                  featured ? "text-brand-100" : "text-slate-500",
                )}
              >
                {label}
              </span>
              <span
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-xl",
                  featured
                    ? "bg-white/15 text-white"
                    : "bg-brand-50 text-brand-700",
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
              </span>
            </div>
            <div className="mt-4 flex items-end justify-between gap-2">
              <p className="text-3xl font-black tracking-tight tabular-nums">
                {value}
              </p>
              <ArrowUpRight
                className={cn(
                  "mb-1 size-4 shrink-0 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5",
                  featured ? "text-brand-100" : "text-slate-400",
                )}
                aria-hidden="true"
              />
            </div>
            <p
              className={cn(
                "mt-1 min-h-4 text-xs font-medium",
                featured ? "text-brand-100" : "text-slate-500",
              )}
            >
              {hint}
            </p>
          </Link>
        ))}
      </section>

      {attention.length > 0 && (
        <section
          aria-labelledby="attention-heading"
          className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3 sm:p-4"
        >
          <h2
            id="attention-heading"
            className="px-1 text-xs font-black uppercase tracking-[.12em] text-amber-900"
          >
            {t("selling.dashboard.attention")}
          </h2>
          <ul className="mt-2 grid gap-2 md:grid-cols-2">
            {attention.map(({ key, icon: Icon, label, href }) => (
              <li key={key}>
                <Link
                  href={href}
                  className="flex min-h-11 items-center gap-3 rounded-xl bg-white px-3 py-2.5 text-sm font-bold text-slate-800 ring-1 ring-amber-200 transition hover:ring-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <Icon
                    className="size-4 shrink-0 text-amber-700"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 text-pretty">{label}</span>
                  <ArrowRight
                    className="size-4 shrink-0 text-slate-400"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid min-w-0 gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section
          aria-labelledby="recent-heading"
          className="min-w-0 overflow-hidden rounded-2xl border bg-white shadow-sm"
        >
          <div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between sm:gap-3 sm:p-5">
            <div className="min-w-0">
              <h2
                id="recent-heading"
                className="text-balance text-lg font-black sm:text-xl"
              >
                {t("selling.dashboard.recent")}
              </h2>
              <p className="mt-1 text-pretty text-xs leading-5 text-slate-500 sm:text-sm">
                {t("selling.dashboard.recentBody")}
              </p>
            </div>
            <Link
              href="/selling/listings"
              className="-ml-2 inline-flex min-h-9 shrink-0 items-center gap-1 self-start rounded-lg px-2 text-sm font-bold text-brand-700 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:ml-0"
            >
              {t("selling.dashboard.viewAll")}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          {data.recentListings.length === 0 ? (
            <div className="border-t px-5 py-12 text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-700">
                <Store className="size-7" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-balance font-black">
                {t("selling.dashboard.empty")}
              </h3>
              <p className="mx-auto mt-1 max-w-sm text-pretty text-sm text-slate-500">
                {t("selling.dashboard.emptyBody")}
              </p>
              <Button asChild className="mt-5 w-full sm:w-auto">
                <Link href="/selling/listings/new">
                  <Plus className="size-4" aria-hidden="true" />
                  {t("selling.dashboard.create")}
                </Link>
              </Button>
            </div>
          ) : (
            <ul className="divide-y border-t">
              {data.recentListings.map((listing) => (
                <li key={listing.id}>
                  <Link
                    href={`/selling/listings/${listing.id}/edit`}
                    className="group flex items-center gap-3 p-3 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 sm:gap-4 sm:p-4"
                  >
                    <Image
                      src={listing.images[0]}
                      alt=""
                      width={80}
                      height={80}
                      unoptimized
                      className="size-16 shrink-0 rounded-xl bg-slate-100 object-cover sm:size-20"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-black sm:text-base">
                        {listing.title}
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-brand-700">
                        {formatMoney(listing.price)}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2 py-0.5 text-[11px] font-black ring-1",
                            statusStyles[listing.status],
                          )}
                        >
                          {t(`selling.status.${listing.status}`)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                          <Eye className="size-3.5" aria-hidden="true" />
                          {listing.views.toLocaleString(numberLocale)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                          <MessageCircle
                            className="size-3.5"
                            aria-hidden="true"
                          />
                          {listing.inquiries.toLocaleString(numberLocale)}
                        </span>
                      </div>
                    </div>
                    <span className="hidden shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold text-slate-600 group-hover:border-brand-200 group-hover:text-brand-700 sm:inline-flex">
                      <Pencil className="size-3.5" aria-hidden="true" />
                      {t("selling.dashboard.edit")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="min-w-0 space-y-4 sm:space-y-5">
          <aside
            aria-labelledby="plan-heading"
            className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[.12em] text-slate-500">
                  {t("selling.dashboard.plan")}
                </p>
                <h2
                  id="plan-heading"
                  className="mt-1 truncate text-2xl font-black"
                >
                  {tr(data.plan.name)}
                </h2>
              </div>
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                <Store className="size-5" aria-hidden="true" />
              </span>
            </div>

            <div className="mt-5 flex items-end justify-between gap-3">
              <p className="text-sm font-bold">
                {t("selling.dashboard.capacity")}
              </p>
              <p className="shrink-0 whitespace-nowrap text-sm font-black tabular-nums">
                {data.plan.used}
                <span className="font-semibold text-slate-500">
                  {" "}
                  / {data.plan.limit}
                </span>
              </p>
            </div>
            <div
              className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-label={t("selling.dashboard.capacity")}
              aria-valuemin={0}
              aria-valuemax={data.plan.limit}
              aria-valuenow={data.plan.used}
            >
              <div
                className={cn(
                  "h-full rounded-full transition-all",
                  planFull
                    ? "bg-rose-500"
                    : planNearLimit
                      ? "bg-amber-500"
                      : "bg-brand-600",
                )}
                style={{ width: `${usage}%` }}
              />
            </div>
            <p className="mt-3 text-pretty text-xs leading-5 text-slate-500">
              {t("selling.dashboard.planBody")}
            </p>
            {paymentsEnabled ? (
              <Button asChild variant="outline" className="mt-5 w-full">
                <Link href="/selling/plan">
                  {t("selling.dashboard.managePlan")}
                </Link>
              </Button>
            ) : (
              <Button variant="outline" className="mt-5 w-full" disabled>
                {t("common.upcoming")}
              </Button>
            )}
          </aside>

          <section
            aria-labelledby="quick-heading"
            className="rounded-2xl border bg-white p-2 shadow-sm"
          >
            <h2
              id="quick-heading"
              className="px-3 pb-1 pt-3 text-xs font-bold uppercase tracking-[.12em] text-slate-500"
            >
              {t("selling.dashboard.quick")}
            </h2>
            <ul>
              {quickActions.map(({ href, label, icon: Icon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="flex min-h-12 items-center gap-3 rounded-xl px-3 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-600">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1 text-pretty">{label}</span>
                    <ArrowRight
                      className="size-4 shrink-0 text-slate-400"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
