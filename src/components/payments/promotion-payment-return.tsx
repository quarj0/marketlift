"use client";

import { useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { paymentService } from "@/services/payment.service";
import { userFacingError } from "@/lib/api-error-messages";
import { useLocale } from "@/providers/locale-provider";
import { Button } from "@/components/ui/button";

export function PromotionPaymentReturn() {
  const { locale } = useLocale();
  const pt = locale === "pt-BR";
  const client = useQueryClient();
  const { mutate, ...refresh } = useMutation({
    mutationFn: paymentService.refreshPayment,
    onSuccess: async (payment) => {
      if (payment.status === "paid") {
        await Promise.all([
          client.invalidateQueries({ queryKey: ["selling-listings"] }),
          client.invalidateQueries({ queryKey: ["seller-payments-history"] }),
          client.invalidateQueries({ queryKey: ["marketplace", "home-feed"] }),
          client.invalidateQueries({ queryKey: ["listing"] }),
        ]);
        const url = new URL(window.location.href);
        url.searchParams.delete("promotionPayment");
        window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      }
    },
  });
  useEffect(() => {
    const id = new URL(window.location.href).searchParams.get("promotionPayment");
    if (id) mutate(id);
  }, [mutate]);
  const paymentId = refresh.variables;
  if (!paymentId) return null;
  const paid = refresh.data?.status === "paid";
  const failed = ["failed", "cancelled"].includes(refresh.data?.status || "");
  return <div role={refresh.isError || failed ? "alert" : "status"} className="rounded-xl border bg-white p-4 text-sm">
    <p>{refresh.isError ? userFacingError(refresh.error, locale) : paid ? (pt ? "Pagamento confirmado. Sua promoção está ativa." : "Payment confirmed. Your promotion is active.") : failed ? (pt ? "O pagamento não foi concluído." : "Payment was not completed.") : (pt ? "Confirmando o pagamento da promoção…" : "Confirming your promotion payment…")}</p>
    {!paid && <Button className="mt-2" size="sm" variant="outline" disabled={refresh.isPending} onClick={() => mutate(paymentId)}>{pt ? "Atualizar pagamento" : "Refresh payment"}</Button>}
  </div>;
}
