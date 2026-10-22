"use client";

import { Copy, ExternalLink, QrCode } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useLocale } from "@/providers/locale-provider";
import type { Payment, PaymentMethod } from "@/types";

/**
 * A payment method must be usable end-to-end, not just advertised by a market.
 * Mercado Pago card requires client-side tokenization and boleto requires a
 * full payer/CPF + billing-address form; neither is present in seller billing.
 */
export function availableSellerBillingMethods(
  provider: string | undefined,
  methods: string[],
): PaymentMethod[] {
  switch (provider) {
    case "mercado_pago":
      return methods.filter((method): method is PaymentMethod => method === "pix");
    case "paystack":
      return methods.filter((method): method is PaymentMethod =>
        ["card", "mobile_money", "bank_transfer", "ussd", "eft"].includes(method),
      );
    default:
      return [];
  }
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
  const pixCode = payment.checkoutData?.qr_code;
  const barcode = payment.checkoutData?.barcode_content;
  const checkoutUrl = securePaymentUrl(
    payment.checkoutData?.authorization_url || payment.checkoutData?.ticket_url,
  );

  return (
    <div className="space-y-3 border-t border-slate-200 pt-4 text-sm" role="status">
      <p className="font-semibold text-slate-900">
        {portuguese ? "Pagamento aguardando confirmação" : "Waiting for payment confirmation"}
      </p>
      <p className="break-all text-xs text-slate-600">
        {portuguese ? "Referência" : "Reference"}: {payment.reference}
      </p>
      {pixCode && (
        <div>
          <p className="mb-2 text-xs text-slate-600">
            {portuguese ? "Copie o código Pix e pague no seu banco." : "Copy this Pix code and pay in your banking app."}
          </p>
          <div className="max-h-24 overflow-y-auto break-all rounded-lg border border-slate-200 bg-white p-3 text-xs">{pixCode}</div>
          <Button type="button" variant="outline" className="mt-2" onClick={() => void navigator.clipboard.writeText(pixCode)}>
            <Copy className="size-4" aria-hidden="true" />
            {portuguese ? "Copiar Pix" : "Copy Pix"}
          </Button>
        </div>
      )}
      {barcode && (
        <div>
          <p className="mb-2 text-xs text-slate-600">{portuguese ? "Código de pagamento" : "Payment barcode"}</p>
          <div className="break-all rounded-lg border border-slate-200 p-3 text-xs">{barcode}</div>
          <Button type="button" variant="outline" className="mt-2" onClick={() => void navigator.clipboard.writeText(barcode)}>
            <Copy className="size-4" aria-hidden="true" />
            {portuguese ? "Copiar código" : "Copy barcode"}
          </Button>
        </div>
      )}
      {checkoutUrl && (
        <Button asChild variant="outline">
          <a href={checkoutUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-4" aria-hidden="true" />
            {portuguese ? "Abrir pagamento seguro" : "Open secure payment"}
          </a>
        </Button>
      )}
      {payment.method === "pix" && !pixCode && !checkoutUrl && (
        <p className="flex items-center gap-2 text-amber-800">
          <QrCode className="size-4" aria-hidden="true" />
          {portuguese ? "O provedor ainda não devolveu as instruções Pix. Verifique o status antes de tentar novamente." : "The provider has not returned Pix instructions. Check the status before retrying."}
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
