"use client";

import Link from "next/link";
import {
  ArrowLeft,
  BadgeCheck,
  LockKeyhole,
  MapPin,
  ShieldCheck,
  Store,
} from "lucide-react";

import { MarketliftLogo } from "@/components/marketplace/logo";
import { LanguageSwitcher } from "@/components/i18n/language-switcher";
import { cn } from "@/lib/utils";
import { useLocale } from "@/providers/locale-provider";

export function AuthShell({
  children,
  title,
  subtitle,
  tabs,
  size = "md",
}: {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
  tabs?: React.ReactNode;
  size?: "md" | "lg";
}) {
  const { t } = useLocale();

  const signals = [
    [ShieldCheck, t("auth.sellerVerification")],
    [MapPin, t("auth.locationFirst")],
    [LockKeyhole, t("auth.privateDetails")],
    [BadgeCheck, t("auth.moderation")],
  ] as const;

  return (
    <div className="min-h-dvh bg-slate-50 lg:grid lg:grid-cols-[minmax(380px,5fr)_7fr]">
      <aside className="hidden bg-ink-950 p-10 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:justify-between xl:p-14">
        <MarketliftLogo priority />

        <div className="max-w-md">
          <span
            className="block h-1 w-12 rounded-full bg-lift-500"
            aria-hidden="true"
          />
          <p className="mt-6 text-sm font-semibold uppercase tracking-[0.16em] text-brand-300">
            {t("auth.tagline")}
          </p>
          <h2 className="mt-3 font-display text-4xl font-extrabold leading-[1.1] tracking-tight text-balance xl:text-5xl">
            {t("auth.sideTitle")}
          </h2>
          <p className="mt-5 text-base leading-7 text-slate-300">
            {t("auth.sideBody")}
          </p>

          <ul className="mt-9 space-y-3">
            {signals.map(([Icon, label]) => (
              <li key={label} className="flex items-center gap-3 text-sm font-semibold">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white/10 text-brand-300">
                  <Icon className="size-4.5" aria-hidden="true" />
                </span>
                {label}
              </li>
            ))}
          </ul>
        </div>

        <p className="max-w-md text-xs leading-5 text-slate-400">
          {t("auth.noEscrow")}
        </p>
      </aside>

      <main id="main-content" className="flex min-h-dvh min-w-0 flex-col">
        <header className="bg-ink-950 lg:hidden">
          <div className="mx-auto flex h-16 w-full max-w-xl items-center justify-between gap-2 px-3 sm:px-6">
            <MarketliftLogo
              size="mark"
              priority
              className="size-10 min-[380px]:hidden"
            />
            <MarketliftLogo
              size="compact"
              priority
              className="hidden min-[380px]:inline-flex"
            />
            <div className="flex items-center gap-2">
              <LanguageSwitcher compact inverse />
              <Link
                href="/"
                aria-label={t("auth.browse")}
                className="inline-flex size-11 items-center justify-center rounded-lg border border-white/15 text-white outline-none transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white sm:w-auto sm:gap-2 sm:px-3 sm:text-sm sm:font-semibold"
              >
                <Store className="size-5" aria-hidden="true" />
                <span className="hidden sm:inline">{t("auth.browse")}</span>
              </Link>
            </div>
          </div>
        </header>

        <div className="hidden items-center justify-end gap-3 px-8 pt-6 lg:flex">
          <Link
            href="/"
            className="inline-flex h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-slate-600 outline-none transition hover:bg-white hover:text-slate-950 focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {t("auth.browse")}
          </Link>
          <LanguageSwitcher />
        </div>

        <div className="flex flex-1 items-start justify-center px-3 py-5 sm:px-6 sm:py-10 lg:items-center lg:py-8">
          <div className={cn("w-full", size === "lg" ? "max-w-xl" : "max-w-md")}>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-soft min-[380px]:p-5 sm:p-8">
              {tabs}
              <div className={cn(tabs && "mt-6")}>
                <h1 className="font-display text-2xl font-extrabold tracking-tight text-balance text-slate-950 sm:text-3xl">
                  {title}
                </h1>
                {subtitle ? (
                  <p className="mt-2 text-sm leading-6 text-pretty text-slate-600">
                    {subtitle}
                  </p>
                ) : null}
              </div>
              <div className="mt-6">{children}</div>
            </div>

            <ul className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-2 px-1 text-xs font-medium text-slate-500 lg:hidden">
              {signals.slice(0, 3).map(([Icon, label]) => (
                <li key={label} className="flex items-center gap-1.5">
                  <Icon className="size-3.5 text-brand-600" aria-hidden="true" />
                  {label}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </main>
    </div>
  );
}
