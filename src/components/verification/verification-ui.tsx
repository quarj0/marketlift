"use client";

import type { ReactNode } from "react";
import {
  AlertTriangle,
  Check,
  CircleAlert,
  Clock3,
  Info,
  Lock,
  SearchCheck,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";

export type StepState = "done" | "current" | "pending" | "review" | "rejected" | "locked";

const PILL: Record<StepState, { icon: LucideIcon; className: string }> = {
  done: { icon: Check, className: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  current: { icon: Clock3, className: "bg-brand-50 text-brand-800 ring-brand-200" },
  pending: { icon: Clock3, className: "bg-amber-50 text-amber-900 ring-amber-200" },
  review: { icon: SearchCheck, className: "bg-amber-50 text-amber-900 ring-amber-200" },
  rejected: { icon: CircleAlert, className: "bg-red-50 text-red-800 ring-red-200" },
  locked: { icon: Lock, className: "bg-slate-100 text-slate-600 ring-slate-200" },
};

export function StatusPill({ state, label }: { state: StepState; label: string }) {
  const { icon: Icon, className } = PILL[state];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset",
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}

export type ProgressStep = { label: string; state: StepState };

export function ProgressTracker({ title, steps }: { title: string; steps: ProgressStep[] }) {
  const done = steps.filter((step) => step.state === "done").length;
  return (
    <section
      aria-label={title}
      className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-black text-slate-950">{title}</h2>
        <span className="text-xs font-bold text-slate-500">
          {done}/{steps.length}
        </span>
      </div>
      <ol className="mt-4 grid gap-3 sm:grid-cols-3 sm:gap-4">
        {steps.map((step, index) => (
          <li key={step.label} className="flex min-w-0 items-center gap-3 sm:flex-col sm:items-stretch sm:gap-2">
            <div className="flex items-center gap-3 sm:gap-2">
              <span
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-full text-xs font-black",
                  step.state === "done" && "bg-emerald-600 text-white",
                  step.state === "current" && "bg-brand-600 text-white ring-4 ring-brand-100",
                  (step.state === "pending" || step.state === "review") && "bg-amber-500 text-white",
                  step.state === "rejected" && "bg-red-600 text-white",
                  step.state === "locked" && "bg-slate-100 text-slate-500",
                )}
              >
                {step.state === "done" ? <Check className="size-4" aria-hidden="true" /> : index + 1}
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "hidden h-1 flex-1 rounded-full sm:block",
                  index === steps.length - 1 && "sm:hidden",
                  step.state === "done" ? "bg-emerald-500" : "bg-slate-100",
                )}
              />
            </div>
            <span className="min-w-0 text-sm font-bold leading-5 text-slate-800">{step.label}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function TierCard({
  id,
  index,
  icon: Icon,
  title,
  description,
  state,
  stateLabel,
  children,
}: {
  id: string;
  index: number;
  icon: LucideIcon;
  title: string;
  description: string;
  state: StepState;
  stateLabel: string;
  children?: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`${id}-heading`}
      className={cn(
        "rounded-2xl border bg-white shadow-sm",
        state === "locked" && "bg-slate-50/70",
      )}
    >
      <header className="flex items-start gap-3 p-4 sm:gap-4 sm:p-6">
        <span
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-xl",
            state === "done" ? "bg-emerald-50 text-emerald-700" : "bg-brand-50 text-brand-700",
            state === "locked" && "bg-slate-100 text-slate-500",
          )}
        >
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <p className="text-[11px] font-black uppercase tracking-[.14em] text-slate-500">
              {index}
            </p>
            <StatusPill state={state} label={stateLabel} />
          </div>
          <h2
            id={`${id}-heading`}
            className="mt-1 text-lg font-black leading-snug tracking-tight text-slate-950 text-balance sm:text-xl"
          >
            {title}
          </h2>
          <p className="mt-1.5 text-sm leading-6 text-slate-600 text-pretty">{description}</p>
        </div>
      </header>
      {children && <div className="space-y-4 border-t p-4 sm:p-6">{children}</div>}
    </section>
  );
}

const NOTICE_TONES = {
  info: { icon: Info, className: "border-brand-200 bg-brand-50 text-brand-900" },
  success: { icon: Check, className: "border-emerald-200 bg-emerald-50 text-emerald-900" },
  warning: { icon: AlertTriangle, className: "border-amber-200 bg-amber-50 text-amber-900" },
  error: { icon: CircleAlert, className: "border-red-200 bg-red-50 text-red-900" },
} as const;

export function Notice({
  tone = "info",
  role,
  children,
}: {
  tone?: keyof typeof NOTICE_TONES;
  role?: "status" | "alert";
  children: ReactNode;
}) {
  const { icon: Icon, className } = NOTICE_TONES[tone];
  return (
    <div
      role={role}
      className={cn("flex items-start gap-3 rounded-xl border p-3.5 text-sm leading-6", className)}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 text-pretty">{children}</div>
    </div>
  );
}

export function FormField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-sm font-bold text-slate-900">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs leading-5 text-slate-500">{hint}</span>}
    </label>
  );
}

export function ConsentCheck({
  checked,
  onChange,
  required,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border bg-slate-50 p-3.5 text-sm leading-6 text-slate-700 has-[:checked]:border-brand-300 has-[:checked]:bg-brand-50/60 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-brand-100">
      <input
        type="checkbox"
        required={required}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 size-5 shrink-0 accent-brand-600"
      />
      <span className="min-w-0 text-pretty">{children}</span>
    </label>
  );
}

export function LoadingCards() {
  return (
    <div role="status" aria-live="polite" className="space-y-4">
      <span className="sr-only">Loading…</span>
      <div className="h-32 animate-pulse rounded-2xl bg-slate-100" />
      <div className="h-64 animate-pulse rounded-2xl bg-slate-100" />
      <div className="h-48 animate-pulse rounded-2xl bg-slate-100" />
    </div>
  );
}
