"use client";

import { ExternalLink } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useLocale } from "@/providers/locale-provider";
import type { Payment, PaymentMethod } from "@/types";

/** Only real, supported Paystack billing methods may appear at checkout. */
export function availableSellerBillingMethods(
  provider: string | undefined,
  methods: string[],
): PaymentMethod[] {
  if (provider === "stripe") return methods.filter((method): method is PaymentMethod => method === "card");
  if (["mercado_pago", "mercadopago"].includes(provider || "")) return methods.filter((method): method is PaymentMethod => method === "pix");
  if (provider !== "paystack") return [];
  return methods.filter((method): method is PaymentMethod =>
    ["card", "mobile_money", "bank_transfer", "ussd", "eft"].includes(method),
  );
}

export function securePaymentUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value);
    const allowed = ['checkout.paystack.com', 'paystack.com', 'www.mercadopago.com.br', 'mercadopago.com.br', 'checkout.stripe.com', 'billing.stripe.com', 'invoice.stripe.com', 'pay.stripe.com'];
    return url.protocol === "https:" && !url.username && !url.password && allowed.includes(url.hostname) ? url.toString() : null;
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
      {payment.method === 'pix' && payment.checkoutData?.qr_code && <div className="space-y-3"><p>{portuguese ? 'Copie o código Pix e pague no aplicativo do seu banco.' : 'Copy the Pix code and pay in your banking app.'}</p><label className="block text-xs font-bold">{portuguese ? 'Pix copia e cola' : 'Pix payment code'}<textarea readOnly value={payment.checkoutData.qr_code} className="mt-1 block min-h-24 w-full rounded-xl border bg-white p-3 text-xs" /></label><Button variant="outline" onClick={() => navigator.clipboard.writeText(payment.checkoutData?.qr_code || '')}>{portuguese ? 'Copiar código Pix' : 'Copy Pix code'}</Button></div>}
      {checkoutUrl && payment.provider !== 'stripe' && (
        <Button asChild variant="outline">
          <a href={checkoutUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-4" aria-hidden="true" />
            {portuguese ? "Abrir pagamento seguro" : "Open secure payment"}
          </a>
        </Button>
      )}
      {payment.provider === 'stripe' && <p className="text-xs text-slate-600">{portuguese ? 'Esta página será atualizada automaticamente assim que o Stripe confirmar o pagamento.' : 'This page updates automatically when Stripe confirms your payment.'}</p>}
      {payment.provider !== 'stripe' && !checkoutUrl && !payment.checkoutData?.qr_code && (
        <p className="text-xs text-amber-800">
          {portuguese
            ? "Aguardando confirmação do pagamento. Esta página será atualizada automaticamente."
            : "Payment confirmation is pending. This page updates automatically."}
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
