"use client";

import { useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { paymentService } from "@/services/payment.service";
import { useLocale } from "@/providers/locale-provider";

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
  useEffect(() => {
    if (!paymentId || refresh.isPending || (refresh.data && refresh.data.status !== "pending")) return;
    const timer = window.setTimeout(() => mutate(paymentId), 5_000);
    return () => window.clearTimeout(timer);
  }, [paymentId, mutate, refresh.data, refresh.isPending, refresh.isError]);
  if (!paymentId) return null;
  const paid = refresh.data?.status === "paid";
  const failed = ["failed", "cancelled"].includes(refresh.data?.status || "");
  return <div role={failed ? "alert" : "status"} className="rounded-xl border bg-white p-4 text-sm">
    <p>{refresh.isError ? (pt ? "Aguardando confirmação. Esta página será atualizada automaticamente." : "Waiting for confirmation. This page updates automatically.") : paid ? (pt ? "Pagamento confirmado. Sua promoção está ativa." : "Payment confirmed. Your promotion is active.") : failed ? (pt ? "O pagamento não foi concluído." : "Payment was not completed.") : (pt ? "Confirmando o pagamento da promoção…" : "Confirming your promotion payment…")}</p>
  </div>;
}
