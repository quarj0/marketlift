"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import { useLocale } from "@/providers/locale-provider";
import { verificationService } from "@/services/verification.service";

export function PaymentIdentityNotice() {
  const { user } = useAuth();
  const { locale } = useLocale();
  const query = useQuery({ queryKey: ["seller-verification-overview", user?.id], queryFn: verificationService.getOverview });
  const pt = locale === "pt-BR";
  if (query.data?.paymentIdentityVerified) return <p className="rounded-xl bg-emerald-50 p-3 text-sm font-bold">{pt ? "Identidade para pagamentos verificada." : "Payment identity verified."}</p>;
  return <div className="rounded-xl bg-amber-50 p-3 text-sm"><p>{query.isLoading ? (pt ? "Verificando identidade para pagamentos..." : "Checking payment identity...") : query.isError ? (pt ? "Não foi possível consultar a identidade para pagamentos." : "Payment identity status could not be loaded.") : (pt ? "Para vender online, conclua a verificação de identidade e a ativação de pagamentos." : "To sell online, complete identity verification and payment activation.")}</p><Link className="mt-2 inline-block font-bold underline" href="/selling/verification">{pt ? "Verificação de identidade" : "Identity verification"}</Link></div>;
}
