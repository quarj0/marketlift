"use client";

import { cn } from "@/lib/utils";
import { useLocale } from "@/providers/locale-provider";

function score(value: string) {
  let points = 0;
  if (value.length >= 8) points += 1;
  if (value.length >= 12) points += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) points += 1;
  if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) points += 1;
  return points;
}

const tone = [
  "bg-rose-500",
  "bg-rose-500",
  "bg-amber-500",
  "bg-emerald-500",
  "bg-emerald-600",
];

export function PasswordStrength({ value }: { value: string }) {
  const { t } = useLocale();
  if (!value) return null;

  const level = score(value);
  const labels = [
    t("auth.pw.weak"),
    t("auth.pw.weak"),
    t("auth.pw.fair"),
    t("auth.pw.good"),
    t("auth.pw.strong"),
  ];

  return (
    <div className="mt-2" aria-live="polite">
      <div className="flex gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((segment) => (
          <span
            key={segment}
            className={cn(
              "h-1.5 flex-1 rounded-full bg-slate-200 transition-colors",
              segment <= level && tone[level],
            )}
          />
        ))}
      </div>
      <p className="mt-1.5 text-xs font-medium text-slate-600">
        {t("auth.pw.strength")}: <span className="text-slate-900">{labels[level]}</span>
        {level < 3 ? <span> · {t("auth.pw.hint")}</span> : null}
      </p>
    </div>
  );
}
