"use client";

import { ChevronDown, Languages } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Locale } from "@/i18n/config";
import { useLocale } from "@/providers/locale-provider";

interface LanguageSwitcherProps {
  compact?: boolean;
  inverse?: boolean;
  className?: string;
}

const options: Array<{
  value: Locale;
  shortLabel: string;
  nativeLabel: string;
}> = [
  {
    value: "en",
    shortLabel: "EN",
    nativeLabel: "English",
  },
  {
    value: "pt-BR",
    shortLabel: "PT",
    nativeLabel: "Português (Brasil)",
  },
];

export function LanguageSwitcher({
  compact = false,
  inverse = false,
  className,
}: LanguageSwitcherProps) {
  const { locale, setLocale, t } = useLocale();

  const current =
    options.find((option) => option.value === locale) ?? options[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant={compact ? "ghost" : "outline"}
          size="xs"
          aria-label={`${t("settings.language")}: ${current.nativeLabel}`}
          className={cn(
            "shrink-0 text-xs font-semibold",
            compact
              ? "group size-11 gap-0 p-0 has-[svg]:px-0 hover:bg-transparent"
              : "h-8 gap-1 px-2 has-[svg]:px-2",
            inverse &&
              (compact
                ? "text-white hover:text-white focus-visible:ring-white/70"
                : "border-white/20 bg-white/10 text-white hover:bg-white/15 hover:text-white focus-visible:ring-white/70"),
            className,
          )}
        >
          {compact ? (
            // Keep the 44px touch target while making the visible pill compact.
            <span
              className={cn(
                "inline-flex h-8 w-10 items-center justify-center gap-0.5 rounded-md border shadow-xs",
                inverse
                  ? "border-white/20 bg-white/10 group-hover:bg-white/15"
                  : "border-input bg-background group-hover:bg-accent",
              )}
            >
              <span>{current.shortLabel}</span>
              <ChevronDown className="size-3 opacity-60" aria-hidden="true" />
            </span>
          ) : (
            <>
              <Languages className="size-3.5" aria-hidden="true" />
              <span>{current.shortLabel}</span>
              <ChevronDown className="size-3 opacity-60" aria-hidden="true" />
            </>
          )}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>
          {t("settings.language")}
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        <DropdownMenuRadioGroup
          value={locale}
          onValueChange={(value) => setLocale(value as Locale)}
        >
          {options.map((option) => (
            <DropdownMenuRadioItem
              key={option.value}
              value={option.value}
              className="min-h-11 cursor-pointer"
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-slate-100 text-[11px] font-black text-slate-600">
                  {option.shortLabel}
                </span>

                <span className="truncate font-medium">
                  {option.nativeLabel}
                </span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
