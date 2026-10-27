"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck } from "lucide-react";

import { useAuth } from "@/providers/auth-provider";
import { useLocale } from "@/providers/locale-provider";
import { verificationService } from "@/services/verification.service";

type PaymentIdentityNoticeProps = {
  // Reuse an already loaded Tier 2 verdict instead of making a second request.
  verified?: boolean;
};

export function PaymentIdentityNotice({ verified }: PaymentIdentityNoticeProps) {
  const { user } = useAuth();
  const { locale } = useLocale();
  const pt = locale === "pt-BR";
  const query = useQuery({
    queryKey: ["seller-verification-overview"],
    queryFn: verificationService.getOverview,
    enabled: Boolean(user) && verified === undefined,
  });
  const identityVerified = verified ?? query.data?.paymentIdentityVerified;

  if (identityVerified) {
    return (
      <div className="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm">
        <BadgeCheck className="size-4 shrink-0" aria-hidden="true" />
        <span className="font-semibold">
          {pt ? "Identidade Nível 2 verificada no Marketlift." : "Marketlift Tier 2 identity verified."}
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border p-3 text-sm">
      <p>
        {query.isLoading
          ? pt ? "Verificando identidade para pagamentos..." : "Checking payment identity..."
          : query.isError
            ? pt ? "Não foi possível consultar a identidade para pagamentos." : "Payment identity status could not be loaded."
            : pt
              ? "Para vender online, conclua a verificação de identidade e a ativação de pagamentos."
              : "To sell online, complete identity verification and payment activation."}
      </p>
      <Link className="mt-2 inline-block font-semibold underline" href="/selling/verification">
        {pt ? "Verificação de identidade" : "Identity verification"}
      </Link>
    </div>
  );
}
