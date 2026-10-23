"use client";

import { ExternalLink } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useLocale } from "@/providers/locale-provider";
import type { Payment, PaymentMethod } from "@/types";

/** Show only payment options supported by the configured seller-billing gateway. */
export function availableSellerBillingMethods(
  provider: string | undefined,
  methods: string[],
): PaymentMethod[] {
  const allowed = provider === "stripe"
    ? ["card"]
    : provider === "paystack"
      ? ["card", "mobile_money", "bank_transfer", "ussd", "eft"]
      : [];
  return methods.filter((method): method is PaymentMethod =>
    allowed.includes(method),
  );
}

export function securePaymentUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function SellerPaymentInstructions({ payment }: { payment: Payment }) {
  const { locale } = useLocale();
  const portuguese = locale === "pt-BR";
  const checkoutUrl = securePaymentUrl(payment.checkoutData?.authorization_url);

  return (
    <div className="space-y-3 border-t border-slate-200 pt-4 text-sm" role="status">
      <p className="font-semibold text-slate-900">
        {portuguese ? "Pagamento aguardando confirmação" : "Waiting for payment confirmation"}
      </p>
      <p className="break-all text-xs text-slate-600">
        {portuguese ? "Referência" : "Reference"}: {payment.reference}
      </p>
      {checkoutUrl && (
        <Button asChild variant="outline">
          <a href={checkoutUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-4" aria-hidden="true" />
            {portuguese ? "Abrir pagamento seguro" : "Open secure payment"}
          </a>
        </Button>
      )}
      {!checkoutUrl && (
        <p className="text-xs text-amber-800">
          {portuguese
            ? "O link de pagamento não está disponível. Verifique o status antes de tentar novamente."
            : "The payment link is unavailable. Check the status before retrying."}
        </p>
      )}
      <p className="text-xs text-slate-500">
        {portuguese
          ? "Seu plano ou promoção será ativado somente depois da confirmação do provedor."
          : "Your plan or promotion activates only after the provider confirms payment."}
      </p>
    </div>
  );
}
