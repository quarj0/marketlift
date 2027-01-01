"use client";

import type { Locale } from "@/i18n/config";

export function ListingTranslationToggle({ locale, original, onToggle, compact = false }: {
  locale: Locale;
  original: boolean;
  onToggle: () => void;
  compact?: boolean;
}) {
  const pt = locale === "pt-BR";
  const indicator = pt ? "Traduzido automaticamente" : "Automatically translated";
  return (
    <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-slate-600">
      <span title={original ? undefined : indicator}>{original ? "Original" : compact ? (pt ? "Traduzido" : "Translated") : indicator}</span>
      <button
        type="button"
        onClick={onToggle}
        className={`rounded-sm font-semibold text-brand-700 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${compact ? "min-h-7" : "min-h-9"}`}
      >
        {original ? (pt ? "Ver tradução" : "Show translation") : (pt ? "Ver original" : "Show original")}
      </button>
    </div>
  );
}
