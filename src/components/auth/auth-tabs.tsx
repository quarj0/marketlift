"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { cn } from "@/lib/utils";
import { useLocale } from "@/providers/locale-provider";

export function AuthTabs({ active }: { active: "login" | "register" }) {
  const { t } = useLocale();
  const returnTo = useSearchParams().get("returnTo");
  const query = returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : "";

  const tabs = [
    { key: "login", href: `/login${query}`, label: t("access.signIn") },
    { key: "register", href: `/register${query}`, label: t("access.createAccount") },
  ] as const;

  return (
    <nav
      aria-label={`${t("access.signIn")} / ${t("access.createAccount")}`}
      className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={tab.key === active ? "page" : undefined}
          className={cn(
            "flex h-10 items-center justify-center rounded-lg px-2 text-center text-sm font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-brand-500",
            tab.key === active
              ? "bg-white text-slate-950 shadow-sm"
              : "text-slate-600 hover:text-slate-950",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
