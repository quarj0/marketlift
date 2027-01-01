"use client";

import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type QuickFilter = {
  key: string;
  label: string;
  active: boolean;
  onToggle: () => void;
};

export type ActiveChip = {
  key: string;
  label: string;
  removeLabel: string;
};

export function ActiveFilters({
  quickFilters,
  chips,
  clearLabel,
  onClear,
  onRemoveChip,
  ariaLabel,
}: {
  quickFilters: QuickFilter[];
  chips: ActiveChip[];
  clearLabel: string;
  onClear: () => void;
  onRemoveChip: (key: string) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden"
    >
      {quickFilters.map((filter) => (
        <button
          key={filter.key}
          type="button"
          aria-pressed={filter.active}
          onClick={filter.onToggle}
          className={cn(
            "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
            filter.active
              ? "border-brand-600 bg-brand-600 text-white"
              : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50",
          )}
        >
          {filter.active && <Check className="size-3.5" aria-hidden="true" />}
          {filter.label}
        </button>
      ))}

      {chips.length > 0 && (
        <span aria-hidden="true" className="mx-1 hidden h-5 w-px shrink-0 bg-slate-300 sm:block" />
      )}

      {chips.map((chip) => (
        <span
          key={chip.key}
          className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full border border-brand-200 bg-brand-50 pl-3.5 pr-1 text-sm font-medium text-brand-800"
        >
          <span className="max-w-48 truncate">{chip.label}</span>
          <button
            type="button"
            onClick={() => onRemoveChip(chip.key)}
            aria-label={chip.removeLabel}
            className="grid size-8 place-items-center rounded-full text-brand-700 transition hover:bg-brand-100 outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </span>
      ))}

      {(chips.length > 0 || quickFilters.some((filter) => filter.active)) && (
        <button
          type="button"
          onClick={onClear}
          className="inline-flex min-h-10 shrink-0 items-center px-2 text-sm font-semibold text-brand-700 underline-offset-4 hover:underline"
        >
          {clearLabel}
        </button>
      )}
    </div>
  );
}
