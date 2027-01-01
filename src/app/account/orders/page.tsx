"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { type InfiniteData, useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Copy, QrCode, Truck } from "lucide-react";

import { safeCommerceCheckoutUrl } from "@/lib/commerce-checkout-url";
import { userFacingError } from "@/lib/api-error-messages";
import { MarketplaceShell } from "@/components/layout/marketplace-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, InlineError, PageLoading } from "@/components/feedback/async-states";
import { commerceService, type CommerceOrder } from "@/services/commerce.service";
import { useMarket } from "@/providers/market-provider";
import { useLocale } from "@/providers/locale-provider";

const PAGE_SIZE = 50;

function OrderCard({ order }: { order: CommerceOrder }) {
  const queryClient = useQueryClient();
  const { formatMoney } = useMarket();
  const { locale } = useLocale();
  const [problemOpen, setProblemOpen] = useState(false);
  const [reason, setReason] = useState("item_not_as_described");
  const [description, setDescription] = useState("");
  // Checkout expiry depends on wall-clock time. Sample it after hydration
  // instead of calling Date.now() while React renders.
  const [nowMs, setNowMs] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    const first = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 15_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(interval);
    };
  }, []);
  const title = String(order.listingSnapshot.title || (locale === "pt-BR" ? "Pedido Marketlift" : "Marketlift order"));
  const image = String((order.listingSnapshot.images as string[] | undefined)?.[0] || "/images/listing-placeholder.svg");
  const deliveryPin = String(order.shipment?.deliveryPin || "");
  const pixCode = useMemo(() => String(order.payment?.checkoutData?.qr_code || ""), [order.payment?.checkoutData]);
  const pixQrUrl = useMemo(() => String(order.payment?.checkoutData?.qr_code_url || ""), [order.payment?.checkoutData]);

  const confirm = useMutation({
    mutationFn: () => commerceService.confirmReceived(order.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["my-commerce-orders"] }),
  });
  const dispute = useMutation({
    mutationFn: () => commerceService.openDispute(order.id, reason, description),
    onSuccess: () => {
      setProblemOpen(false);
      queryClient.invalidateQueries({ queryKey: ["my-commerce-orders"] });
    },
  });

  const pendingPayment = order.status === "pending_payment" && order.payment?.status === "pending";
  const stripeSession = order.payment?.provider === "stripe";
  const rawExpiry = order.payment?.checkoutData?.expires_at;
  const numericExpiry = Number(rawExpiry);
  const expiresAtMs = stripeSession
    ? (numericExpiry > 0
        ? numericExpiry * 1000
        : new Date(order.createdAt).getTime() + 35 * 60_000)
    : null;
  const checkoutWindowEnded = Boolean(
    pendingPayment && expiresAtMs && nowMs !== null && nowMs >= expiresAtMs,
  );
  const paymentUrl = pendingPayment && nowMs !== null && !checkoutWindowEnded
    ? safeCommerceCheckoutUrl(order.payment?.checkoutData?.checkout_url)
    : null;
  const unpaidCancelled = order.status === "cancelled";
  const refresh = useMutation({
    mutationFn: () => commerceService.refreshOrderPayment(order.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["my-commerce-orders"] }),
  });

  const canConfirm =
    order.fulfillmentMethod !== "local_delivery" &&
    ["shipped", "out_for_delivery"].includes(order.status);
  const canDispute = ["awaiting_seller", "processing", "shipped", "out_for_delivery", "delivered"].includes(order.status);
  const riderName = order.shipment?.rider?.name;

  return (
    <article className="rounded-2xl border bg-white p-5 shadow-sm">
      <div className="flex gap-4">
        <div className="relative size-20 shrink-0 overflow-hidden rounded-2xl bg-slate-100">
          <Image src={image} alt="" fill className="object-cover" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs font-black uppercase tracking-wide text-slate-400">{order.reference}</p>
              <h2 className="mt-1 line-clamp-2 font-black text-slate-950">{title}</h2>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black uppercase text-slate-700">{order.status.replaceAll("_", " ")}</span>
          </div>
          <p className="mt-2 text-lg font-black text-brand-700">{formatMoney(order.totalCents / 100, order.currency)}</p>
        </div>
      </div>

      {paymentUrl && <a href={paymentUrl} className="mt-4 inline-flex rounded-xl bg-brand-600 px-4 py-3 text-sm font-bold text-white">{locale === "pt-BR" ? "Continuar pagamento seguro" : "Continue secure payment"}</a>}
      {checkoutWindowEnded && (
        <p className="mt-4 text-sm text-amber-800">
          {locale === "pt-BR"
            ? "O prazo deste checkout terminou. Verifique o status diretamente com o provedor antes de tentar novamente."
            : "This checkout window has ended. Check the payment provider's final status before trying again."}
        </p>
      )}
      {unpaidCancelled && (
        <p className="mt-4 text-sm text-slate-600">
          {locale === "pt-BR"
            ? "Pedido cancelado. O pagamento não foi concluído; o envio e a proteção não foram iniciados."
            : "Order cancelled. Payment was not completed, so delivery and buyer protection never started."}
        </p>
      )}
      {pendingPayment && (
        <div className="mt-3">
          <Button variant="outline" type="button" disabled={refresh.isPending} onClick={() => refresh.mutate()}>
            {refresh.isPending
              ? (locale === "pt-BR" ? "Verificando pagamento..." : "Checking payment...")
              : (locale === "pt-BR" ? "Verificar status do pagamento" : "Check payment status")}
          </Button>
          {refresh.isError && <p role="alert" className="mt-2 text-sm text-red-700">{userFacingError(refresh.error, locale)}</p>}
        </div>
      )}
      {order.status === "refunded" && <p className="mt-4 text-sm text-slate-600">{locale === "pt-BR" ? "Reembolso enviado ao meio de pagamento original. O prazo para aparecer depende do banco ou emissor." : "The refund was sent to the original payment method. Your bank or card issuer determines when it appears."}</p>}

      <div className="mt-5 grid gap-3 text-sm sm:grid-cols-3">
        <div><span className="block text-xs font-bold text-slate-400">{locale === "pt-BR" ? "Pagamento" : "Payment"}</span><strong>{order.payment?.status || (unpaidCancelled ? "cancelled" : "pending")}</strong></div>
        <div><span className="block text-xs font-bold text-slate-400">{locale === "pt-BR" ? "Entrega" : "Delivery"}</span><strong>{unpaidCancelled ? (locale === "pt-BR" ? "Não iniciado" : "Not started") : (order.shipment?.status || order.fulfillmentMethod)}</strong>{riderName && <p className="mt-1 text-xs text-slate-500">{locale === "pt-BR" ? "Entregador" : "Rider"}: {riderName}</p>}</div>
        <div><span className="block text-xs font-bold text-slate-400">{locale === "pt-BR" ? "Proteção" : "Protection"}</span><strong>{unpaidCancelled ? (locale === "pt-BR" ? "Não iniciado" : "Not started") : (order.settlement?.status || "pending")}</strong></div>
      </div>

      {pendingPayment && order.payment?.method === "pix" && pixCode && !checkoutWindowEnded && (
        <div className="mt-4 space-y-2 text-sm">
          <div className="flex items-center gap-2 font-black"><QrCode className="size-5" /> {locale === "pt-BR" ? "Pix pendente" : "Pending Pix payment"}</div>
          {pixQrUrl && <div className="relative mx-auto mt-4 size-44 overflow-hidden rounded-xl bg-white"><Image src={pixQrUrl} alt="Pix QR code" fill className="object-contain p-2" unoptimized /></div>}
          <p className="mt-3 break-all rounded-xl bg-white p-3 text-xs text-slate-600">{pixCode}</p>
          <Button type="button" variant="outline" className="mt-3 w-full" onClick={() => navigator.clipboard.writeText(pixCode)}><Copy className="size-4" /> {locale === "pt-BR" ? "Copiar código Pix" : "Copy Pix code"}</Button>
        </div>
      )}

      {deliveryPin && order.fulfillmentMethod === "local_delivery" && !["delivered", "completed"].includes(order.status) && (
        <div className="mt-4 space-y-1 text-sm">
          <p className="text-xs font-black uppercase tracking-wide text-slate-600">{locale === "pt-BR" ? "PIN de entrega" : "Delivery PIN"}</p>
          <p className="mt-1 text-2xl font-black tracking-[.22em] text-slate-900">{deliveryPin}</p>
          <p className="mt-1 text-xs leading-5 text-slate-600">{locale === "pt-BR" ? "Mostre este PIN somente ao entregador designado e apenas depois de receber o produto. O vendedor e o painel administrativo não conseguem ver este código." : "Give this PIN only to the assigned rider and only after you receive the item. The seller and admin dashboard cannot see this code."}</p>
        </div>
      )}

      {order.fulfillmentMethod === "local_delivery" && order.status === "out_for_delivery" && (
        <div className="mt-4 space-y-1 text-sm text-slate-600">
          <strong>{locale === "pt-BR" ? "Como confirmar a entrega" : "How delivery is confirmed"}</strong>
          <p className="mt-1 text-xs leading-5">{locale === "pt-BR" ? "Depois de receber o item, informe o PIN acima ao entregador. Ele registra o PIN no Marketlift e seu pedido muda automaticamente para entregue." : "After receiving the item, tell the rider the PIN above. The rider enters it in Marketlift and your order automatically changes to delivered."}</p>
        </div>
      )}

      {(order.shipment?.trackingCode || order.shipment?.carrier) && (
        <div className="mt-4 flex items-center gap-3 rounded-2xl border p-4 text-sm">
          <Truck className="size-5 text-brand-700" />
          <div><strong>{order.shipment?.carrier || (locale === "pt-BR" ? "Transportadora" : "Carrier")}</strong><p className="text-slate-500">{order.shipment?.trackingCode || (locale === "pt-BR" ? "Rastreamento pendente" : "Tracking pending")}</p></div>
        </div>
      )}

      <div className="mt-5 flex flex-wrap gap-2">
        {canConfirm && (
          <Button onClick={() => confirm.mutate()} disabled={confirm.isPending}>
            <CheckCircle2 className="size-4" /> {locale === "pt-BR" ? "Recebi meu pedido" : "I received my order"}
          </Button>
        )}
        {canDispute && (
          <Button variant="outline" onClick={() => setProblemOpen((value) => !value)}>
            <AlertTriangle className="size-4" /> {locale === "pt-BR" ? "Tenho um problema" : "I have a problem"}
          </Button>
        )}
      </div>

      {confirm.isError && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{userFacingError(confirm.error, locale, locale === "pt-BR" ? "Não foi possível confirmar o recebimento." : "Receipt confirmation failed.")}</p>}

      {problemOpen && (
        <div className="mt-4 space-y-3 rounded-2xl border border-red-100 bg-red-50/50 p-4">
          <label className="block text-sm font-bold">{locale === "pt-BR" ? "Motivo" : "Reason"}
            <select value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 block min-h-11 w-full rounded-xl border bg-white px-3">
              <option value="item_not_as_described">{locale === "pt-BR" ? "Item diferente do anúncio" : "Item not as described"}</option>
              <option value="damaged">{locale === "pt-BR" ? "Item danificado" : "Damaged item"}</option>
              <option value="counterfeit">{locale === "pt-BR" ? "Suspeita de produto falso" : "Suspected counterfeit"}</option>
              <option value="not_received">{locale === "pt-BR" ? "Não recebi o pedido" : "Order not received"}</option>
              <option value="other">{locale === "pt-BR" ? "Outro" : "Other"}</option>
            </select>
          </label>
          <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder={locale === "pt-BR" ? "Descreva o problema" : "Describe the problem"} />
          {dispute.isError && <p className="rounded-xl bg-red-100 p-3 text-sm text-red-800">{userFacingError(dispute.error, locale, locale === "pt-BR" ? "Não foi possível abrir a disputa." : "The dispute could not be opened.")}</p>}
          <Button variant="destructive" onClick={() => dispute.mutate()} disabled={dispute.isPending || !description.trim()}>{locale === "pt-BR" ? "Abrir disputa" : "Open dispute"}</Button>
        </div>
      )}
    </article>
  );
}

export default function OrdersPage() {
  const { locale } = useLocale();
  const query = useInfiniteQuery<CommerceOrder[], Error, InfiniteData<CommerceOrder[]>, string[], number>({
    queryKey: ["my-commerce-orders"],
    refetchInterval: (query) => query.state.data?.pages.flat().some((order) => order.status === "pending_payment") ? 15_000 : false,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => commerceService.getMyOrders(pageParam, PAGE_SIZE),
    getNextPageParam: (lastPage, pages) => lastPage.length === PAGE_SIZE ? pages.length * PAGE_SIZE : undefined,
  });
  const orders = query.data?.pages.flat() || [];

  return (
    <MarketplaceShell>
      <main className="mx-auto max-w-5xl px-4 py-6 pb-28 sm:px-6 sm:py-8 lg:px-8 lg:pb-12">
        <div className="mb-6">
          <p className="text-xs font-black uppercase tracking-[.14em] text-brand-700">{locale === "pt-BR" ? "Compras" : "Purchases"}</p>
          <h1 className="mt-1 text-3xl font-black">{locale === "pt-BR" ? "Meus pedidos" : "My orders"}</h1>
          <p className="mt-1 text-sm text-slate-500">{locale === "pt-BR" ? "Acompanhe pagamento, envio, entrega, proteção e disputas." : "Track payment, fulfillment, delivery, protection and disputes."}</p>
        </div>
        {query.isLoading && <PageLoading label={locale === "pt-BR" ? "Carregando pedidos..." : "Loading orders..."} />}
        {query.isError && <InlineError title={locale === "pt-BR" ? "Não foi possível carregar seus pedidos" : "Your orders could not be loaded"} description={locale === "pt-BR" ? "Tente novamente." : "Please try again."} onRetry={() => query.refetch()} />}
        {!query.isLoading && !query.isError && orders.length === 0 && <EmptyState title={locale === "pt-BR" ? "Nenhum pedido ainda" : "No orders yet"} description={locale === "pt-BR" ? "Quando você comprar um item pelo checkout do Marketlift, ele aparecerá aqui." : "Items purchased through Marketlift checkout will appear here."} href="/search" action={locale === "pt-BR" ? "Ver anúncios" : "Browse listings"} />}
        {orders.length > 0 && (
          <div className="space-y-4">
            {orders.map((order) => <OrderCard key={order.id} order={order} />)}
            {query.hasNextPage && <Button variant="outline" className="w-full" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>{query.isFetchingNextPage ? (locale === "pt-BR" ? "Carregando..." : "Loading...") : (locale === "pt-BR" ? "Carregar mais pedidos" : "Load more orders")}</Button>}
          </div>
        )}
      </main>
    </MarketplaceShell>
  );
}