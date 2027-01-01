"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageIcon, Loader2, Save, ShoppingBag } from "lucide-react";

import { userFacingError } from "@/lib/api-error-messages";
import { MarketplaceShell } from "@/components/layout/marketplace-shell";
import { MarketFeatureGate } from "@/components/feedback/market-feature-gate";
import { SellingSidebar } from "@/components/selling/selling-sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, InlineError, PageLoading } from "@/components/feedback/async-states";
import { sellingService } from "@/services/selling.service";
import {
  commerceService,
  type CategoryCommercePolicy,
  type ListingCommerce,
  type OnlineSaleConfiguration,
} from "@/services/commerce.service";
import type { SellerListing } from "@/types";
import { useMarket } from "@/providers/market-provider";
import { useLocale } from "@/providers/locale-provider";

type EligibleListing = {
  listing: SellerListing;
  policy: CategoryCommercePolicy;
  commerce: ListingCommerce;
};
type CheckoutDraft = {
  enabled: boolean;
  stock: number;
  shipping: boolean;
  localDelivery: boolean;
  pickup: boolean;
  weight: string;
  length: string;
  width: string;
  height: string;
};

function initialDraft(commerce: ListingCommerce): CheckoutDraft {
  return {
    enabled: commerce.sellerCheckoutEnabled,
    stock: commerce.stockQuantity,
    shipping: commerce.fulfillmentMethods.includes("shipping"),
    localDelivery: commerce.fulfillmentMethods.includes("local_delivery"),
    pickup: commerce.fulfillmentMethods.includes("pickup"),
    weight: String(commerce.packageWeightGrams ?? ""),
    length: String(commerce.packageLengthCm ?? ""),
    width: String(commerce.packageWidthCm ?? ""),
    height: String(commerce.packageHeightCm ?? ""),
  };
}

function configuration(listingId: string, draft: CheckoutDraft): OnlineSaleConfiguration {
  const numberOrNull = (value: string) => value.trim() ? Number(value) : null;
  return {
    listingId,
    checkoutEnabled: draft.enabled,
    stockQuantity: draft.stock,
    shippingEnabled: draft.enabled && draft.shipping,
    localDeliveryEnabled: draft.enabled && draft.localDelivery,
    pickupEnabled: draft.enabled && draft.pickup,
    packageWeightGrams: draft.enabled && draft.shipping ? numberOrNull(draft.weight) : null,
    packageLengthCm: draft.enabled && draft.shipping ? numberOrNull(draft.length) : null,
    packageWidthCm: draft.enabled && draft.shipping ? numberOrNull(draft.width) : null,
    packageHeightCm: draft.enabled && draft.shipping ? numberOrNull(draft.height) : null,
  };
}

function EligibleOnlineSalesEditor({ items }: { items: EligibleListing[] }) {
  const { locale } = useLocale();
  const { formatMoney } = useMarket();
  const router = useRouter();
  const queryClient = useQueryClient();
  const pt = locale === "pt-BR";
  const [drafts, setDrafts] = useState<Record<string, CheckoutDraft>>(
    () => Object.fromEntries(items.map(({ listing, commerce }) => [listing.id, initialDraft(commerce)])),
  );
  const [validation, setValidation] = useState("");

  const update = (id: string, patch: Partial<CheckoutDraft>) => {
    setValidation("");
    setDrafts((current) => ({
      ...current,
      [id]: { ...current[id], ...patch },
    }));
  };

  const changed = items.flatMap(({ listing, commerce }) => {
    const current = drafts[listing.id];
    const original = configuration(listing.id, initialDraft(commerce));
    const edited = configuration(listing.id, current);
    return JSON.stringify(original) === JSON.stringify(edited) ? [] : [edited];
  });

  const save = useMutation({
    mutationFn: async (input: OnlineSaleConfiguration[]) => {
      const accepted = await commerceService.configureOnlineSales(input);
      if (!accepted) throw new Error(pt ? "Não foi possível salvar as alterações." : "Could not save your changes.");
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["seller-listings-online-sales"] }),
        queryClient.invalidateQueries({ queryKey: ["selling-listings"] }),
        queryClient.invalidateQueries({ queryKey: ["seller-commerce"] }),
        queryClient.invalidateQueries({ queryKey: ["listing-commerce"] }),
        queryClient.invalidateQueries({ queryKey: ["online-sales-eligible"] }),
      ]);
      router.replace("/selling/listings?onlineSales=saved");
    },
  });

  function onSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidation("");
    for (const item of changed) {
      if (!Number.isSafeInteger(item.stockQuantity) || item.stockQuantity < 0) {
        setValidation(pt ? "Informe uma quantidade válida." : "Enter a valid stock quantity.");
        return;
      }
      if (item.checkoutEnabled && !item.shippingEnabled && !item.localDeliveryEnabled && !item.pickupEnabled) {
        setValidation(pt ? "Selecione pelo menos uma opção de entrega ou retirada." : "Select at least one delivery or pickup option.");
        return;
      }
      const dimensions = [item.packageWeightGrams, item.packageLengthCm, item.packageWidthCm, item.packageHeightCm];
      if (dimensions.some((value) => value !== null && value !== undefined && (!Number.isSafeInteger(value) || value <= 0))) {
        setValidation(pt ? "Informe medidas positivas, quando utilizadas." : "Enter positive whole-number package measurements.");
        return;
      }
    }
    if (changed.length) save.mutate(changed);
  }

  const identityNeeded = items.some(({ commerce }) => commerce.reasons.includes("seller_payment_identity_required"));
  const paymentsNeeded = items.some(({ commerce }) =>
    commerce.reasons.some((reason) => ["seller_payments_not_active", "seller_payouts_not_enabled"].includes(reason)),
  );

  return (
    <form onSubmit={onSave} className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{pt ? "Anúncios disponíveis para venda online" : "Listings available for online sales"}</h2>
          <p className="mt-1 text-xs text-slate-600">
            {pt ? `${items.length} anúncio(s) · atualize os dados e salve tudo de uma vez.` : `${items.length} listing(s) · update your options and save once.`}
          </p>
        </div>
        <Link href="/selling/listings" className="text-sm font-semibold text-brand-700 hover:underline">
          {pt ? "Voltar aos anúncios" : "Back to listings"}
        </Link>
      </div>

      {(identityNeeded || paymentsNeeded) && (
        <div className="flex flex-wrap gap-x-4 gap-y-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
          {identityNeeded && <Link href="/selling/verification" className="font-semibold text-brand-700 underline">{pt ? "Verificar identidade" : "Verify identity"}</Link>}
          {paymentsNeeded && <Link href="/selling/payments" className="font-semibold text-brand-700 underline">{pt ? "Configurar recebimentos" : "Set up payouts"}</Link>}
        </div>
      )}

      {items.map(({ listing, policy, commerce }) => {
        const draft = drafts[listing.id];
        return (
          <article key={listing.id} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex min-w-0 gap-3">
              <div className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:size-20">
                {listing.images?.[0] ? (
                  <Image src={listing.images[0]} alt="" fill sizes="80px" className="object-cover" />
                ) : (
                  <ImageIcon className="absolute left-1/2 top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="break-words text-sm font-semibold text-slate-900 sm:text-base">{listing.title}</h3>
                <p className="mt-1 text-sm font-semibold text-brand-700">{formatMoney(listing.price)}</p>
                {commerce.checkoutEnabled && <span className="mt-1 inline-block text-xs font-medium text-emerald-700">{pt ? "Compra online disponível" : "Online purchase available"}</span>}
              </div>
            </div>

            <label className="mt-4 flex min-h-11 cursor-pointer items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm font-semibold">
              <span>{pt ? "Aceitar compras online" : "Accept online purchases"}</span>
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(event) => update(listing.id, { enabled: event.target.checked })}
                disabled={save.isPending}
                className="size-5 accent-brand-600"
              />
            </label>

            {draft.enabled && (
              <div className="mt-3 space-y-3">
                <label className="block text-sm font-medium text-slate-700">
                  {pt ? "Quantidade disponível" : "Quantity available"}
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    className="mt-1"
                    value={draft.stock}
                    disabled={save.isPending}
                    onChange={(event) => update(listing.id, { stock: Number(event.target.value) })}
                  />
                </label>
                <fieldset className="min-w-0">
                  <legend className="mb-2 text-sm font-medium text-slate-700">{pt ? "Entrega e retirada" : "Delivery and pickup"}</legend>
                  <div className="flex flex-wrap gap-x-5 gap-y-3">
                    {policy.shippingAllowed && (
                      <label className="inline-flex min-h-10 items-center gap-2 text-sm">
                        <input type="checkbox" className="size-4 accent-brand-600" checked={draft.shipping} disabled={save.isPending}
                          onChange={(event) => update(listing.id, { shipping: event.target.checked })} />
                        {pt ? "Envio" : "Shipping"}
                      </label>
                    )}
                    {policy.localDeliveryAllowed && (
                      <label className="inline-flex min-h-10 items-center gap-2 text-sm">
                        <input type="checkbox" className="size-4 accent-brand-600" checked={draft.localDelivery} disabled={save.isPending}
                          onChange={(event) => update(listing.id, { localDelivery: event.target.checked })} />
                        {pt ? "Entrega local" : "Local delivery"}
                      </label>
                    )}
                    {policy.pickupAllowed && (
                      <label className="inline-flex min-h-10 items-center gap-2 text-sm">
                        <input type="checkbox" className="size-4 accent-brand-600" checked={draft.pickup} disabled={save.isPending}
                          onChange={(event) => update(listing.id, { pickup: event.target.checked })} />
                        {pt ? "Retirada" : "Pickup"}
                      </label>
                    )}
                  </div>
                </fieldset>
                {draft.shipping && (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {([
                      ["weight", pt ? "Peso (g)" : "Weight (g)"],
                      ["length", pt ? "Comprimento (cm)" : "Length (cm)"],
                      ["width", pt ? "Largura (cm)" : "Width (cm)"],
                      ["height", pt ? "Altura (cm)" : "Height (cm)"],
                    ] as const).map(([key, label]) => (
                      <label key={key} className="min-w-0 text-xs font-medium text-slate-700">
                        {label}
                        <Input
                          className="mt-1"
                          type="number"
                          min="1"
                          step="1"
                          inputMode="numeric"
                          value={draft[key]}
                          disabled={save.isPending}
                          onChange={(event) => update(listing.id, { [key]: event.target.value })}
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}
          </article>
        );
      })}

      <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur sm:bottom-4">
        {(validation || save.isError) && (
          <p role="alert" className="mb-3 text-sm text-red-700">
            {validation || userFacingError(save.error, locale, pt ? "Não foi possível salvar as alterações." : "Could not save your changes.")}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-600" aria-live="polite">
            {changed.length
              ? (pt ? `${changed.length} anúncio(s) alterado(s)` : `${changed.length} listing(s) changed`)
              : (pt ? "Tudo atualizado" : "All up to date")}
          </p>
          <Button
            type="submit"
            disabled={!changed.length || save.isPending}
            className="w-full sm:w-auto"
          >
            {save.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />}
            {save.isPending ? (pt ? "Salvando..." : "Saving...") : (pt ? "Salvar alterações" : "Save changes")}
          </Button>
        </div>
      </div>
    </form>
  );
}

export default function OnlineSalesPage() {
  const { locale } = useLocale();
  const pt = locale === "pt-BR";
  const listingsQuery = useQuery({
    queryKey: ["seller-listings-online-sales"],
    queryFn: sellingService.getListings,
  });
  const publishedListings = useMemo(
    () => (listingsQuery.data || []).filter((listing) => listing.status === "published"),
    [listingsQuery.data],
  );
  const listingKey = publishedListings.map((listing) => `${listing.id}:${listing.category}`).join("|");
  const eligibleQuery = useQuery({
    queryKey: ["online-sales-eligible", listingKey],
    enabled: publishedListings.length > 0,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<EligibleListing[]> => {
      const categories = [...new Set(publishedListings.map((listing) => listing.category))];
      const policies = await Promise.all(categories.map(async (category) => ({
        category,
        policy: await commerceService.getCategoryPolicy(category),
      })));
      const policyByCategory = new Map(policies.map(({ category, policy }) => [category, policy]));
      const eligible = publishedListings.filter((listing) => ["optional", "enabled"].includes(policyByCategory.get(listing.category)?.mode ?? ""));
      return Promise.all(eligible.map(async (listing) => ({
        listing,
        policy: policyByCategory.get(listing.category)!,
        commerce: await commerceService.getListingCommerce(listing.id),
      })));
    },
  });

  return (
    <MarketplaceShell>
      <main className="mx-auto max-w-7xl px-4 py-5 pb-28 sm:px-6 sm:py-8 lg:px-8 lg:pb-10">
        <div className="mb-5 sm:mb-7">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">{pt ? "Vendas" : "Sales"}</p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900 sm:text-3xl">{pt ? "Vendas online" : "Online sales"}</h1>
          <p className="mt-1 text-sm text-slate-600">{pt ? "Configure os anúncios que podem receber pagamentos online." : "Choose which listings can accept online payments."}</p>
        </div>
        <div className="grid min-w-0 gap-4 sm:gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
          <SellingSidebar />
          <section className="min-w-0">
            <MarketFeatureGate feature="commerce">
              {listingsQuery.isLoading && <PageLoading label={pt ? "Carregando anúncios..." : "Loading listings..."} />}
              {listingsQuery.isError && <InlineError title={pt ? "Não foi possível carregar seus anúncios" : "Could not load your listings"} description={pt ? "Tente novamente." : "Please try again."} onRetry={() => listingsQuery.refetch()} />}
              {!listingsQuery.isLoading && !listingsQuery.isError && publishedListings.length === 0 && (
                <EmptyState title={pt ? "Nenhum anúncio publicado" : "No published listings"} description={pt ? "Publique um anúncio para configurar as vendas online." : "Publish a listing to set up online sales."} href="/selling/listings/new" action={pt ? "Criar anúncio" : "Create listing"} />
              )}
              {publishedListings.length > 0 && eligibleQuery.isLoading && <PageLoading label={pt ? "Preparando seus anúncios..." : "Preparing your listings..."} />}
              {publishedListings.length > 0 && eligibleQuery.isError && <InlineError title={pt ? "Não foi possível carregar as opções" : "Could not load checkout options"} description={pt ? "Tente novamente." : "Please try again."} onRetry={() => eligibleQuery.refetch()} />}
              {eligibleQuery.isSuccess && eligibleQuery.data.length === 0 && (
                <div className="rounded-2xl border bg-white p-6 text-center">
                  <ShoppingBag className="mx-auto size-8 text-slate-500" aria-hidden="true" />
                  <h2 className="mt-3 text-base font-semibold">{pt ? "Nenhum anúncio disponível para venda online" : "No listings available for online checkout"}</h2>
                  <p className="mt-2 text-sm text-slate-600">{pt ? "Os outros anúncios continuam disponíveis na sua lista de anúncios." : "Your other listings remain available in My Listings."}</p>
                  <Button asChild variant="outline" className="mt-4"><Link href="/selling/listings">{pt ? "Ver meus anúncios" : "View my listings"}</Link></Button>
                </div>
              )}
              {eligibleQuery.isSuccess && eligibleQuery.data.length > 0 && (
                <EligibleOnlineSalesEditor key={eligibleQuery.data.map(({ listing, commerce }) => [listing.id, commerce.sellerCheckoutEnabled, commerce.stockQuantity, commerce.fulfillmentMethods.join(","), commerce.packageWeightGrams, commerce.packageLengthCm, commerce.packageWidthCm, commerce.packageHeightCm].join(":")).join("|")} items={eligibleQuery.data} />
              )}
            </MarketFeatureGate>
          </section>
        </div>
      </main>
    </MarketplaceShell>
  );
}
