"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";

import { useLocale } from "@/providers/locale-provider";

export function OnlineSalesSavedNotice() {
  const searchParams = useSearchParams();
  const { locale } = useLocale();

  if (searchParams.get("onlineSales") !== "saved") return null;
  const pt = locale === "pt-BR";

  return (
    <div role="status" className="mb-4 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm text-emerald-900">
      <div className="flex min-w-0 items-start gap-2">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>{pt ? "Configurações de vendas online salvas com sucesso." : "Online sales settings saved successfully."}</span>
      </div>
      <Link href="/selling/online-sales" className="font-semibold underline">
        {pt ? "Editar novamente" : "Edit again"}
      </Link>
    </div>
  );
}
