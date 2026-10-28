"use client";

import Link from "next/link";
import { useState } from "react";
import { userFacingError } from "@/lib/api-error-messages";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck,
  Banknote,
  Landmark,
  Loader2,
  PackageCheck,
  ShieldCheck,
  WalletCards,
} from "lucide-react";

import { PaymentIdentityNotice } from "@/components/verification/brazil-verification-client";
import { Button } from "@/components/ui/button";
import { InlineError, PageLoading } from "@/components/feedback/async-states";
import { UpcomingFeature } from "@/components/feedback/upcoming-feature";
import { commerceService } from "@/services/commerce.service";
import { verificationService } from "@/services/verification.service";
import { useAuth } from "@/providers/auth-provider";
import { useMarket } from "@/providers/market-provider";
import { useLocale } from "@/providers/locale-provider";

export function SellerPaymentsClient() {
  const { user } = useAuth();
  const { formatMoney, commerceEnabledForMarket } = useMarket();
  const { locale } = useLocale();
  const queryClient = useQueryClient();
  const isGhana = user?.countryCode === "GH";
  const paymentsEnabled = commerceEnabledForMarket(user?.countryCode);

  const identityQuery = useQuery({
    queryKey: ["seller-verification-overview"],
    queryFn: verificationService.getOverview,
    enabled: paymentsEnabled,
  });
  const identityVerified = identityQuery.data?.paymentIdentityVerified === true;
  const canReadPayouts = paymentsEnabled && identityVerified;
  const accountQuery = useQuery({
    queryKey: ["seller-payment-account"],
    queryFn: commerceService.getSellerPaymentAccount,
    enabled: canReadPayouts,
    // A return from hosted setup is not confirmation. Re-read the live account.
    refetchOnMount: "always",
    refetchInterval: (query) =>
      ["under_review", "pending"].includes(query.state.data?.setupState ?? "") ? 30_000 : false,
  });
  const optionsQuery = useQuery({
    queryKey: ["seller-payout-setup-options"],
    queryFn: commerceService.getSellerPayoutSetupOptions,
    enabled: canReadPayouts,
  });
  const walletQuery = useQuery({
    queryKey: ["seller-wallet"],
    queryFn: commerceService.getSellerWallet,
    enabled: canReadPayouts,
  });
  const [methodChoice, setMethodChoice] = useState<"mobile_money" | "bank_account">("mobile_money");
  const [destinationCode, setDestinationCode] = useState("");
  const [destinationAccount, setDestinationAccount] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const payoutMethod = isGhana
    ? methodChoice
    : optionsQuery.data?.payoutMethods.includes("bank_account")
      ? "bank_account"
      : optionsQuery.data?.payoutMethods[0] ?? "";
  const destinationsQuery = useQuery({
    queryKey: ["ghana-payout-destinations", methodChoice],
    queryFn: () => commerceService.getGhanaPayoutDestinations(methodChoice),
    enabled: isGhana && canReadPayouts,
    staleTime: 60 * 60_000,
  });

  const activate = useMutation({
    mutationFn: () => commerceService.activateSellerPayments(
      isGhana
        ? { name: recipientName.trim(), account_number: destinationAccount.trim(), bank_code: destinationCode }
        : {},
      payoutMethod as "bank_account" | "mobile_money",
    ),
    onSuccess: (account) => {
      void queryClient.invalidateQueries({ queryKey: ["seller-payment-account"] });
      if (isGhana) setDestinationAccount("");
      if (account.kycUrl) {
        window.location.assign(account.kycUrl);
      }
    },
  });

  const withdraw = useMutation({
    mutationFn: commerceService.withdrawSellerBalance,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["seller-wallet"] });
      queryClient.invalidateQueries({ queryKey: ["seller-orders"] });
    },
  });

  if (!paymentsEnabled) return <UpcomingFeature feature="payments" />;

  if (identityQuery.isLoading) return <PageLoading label={locale === "pt-BR" ? "Verificando identidade…" : "Checking identity…"} />;
  if (identityQuery.isError) return <InlineError title={locale === "pt-BR" ? "Verificação indisponível" : "Verification unavailable"} description={locale === "pt-BR" ? "Tente novamente." : "Please try again."} onRetry={() => identityQuery.refetch()} />;
  if (!identityVerified) return <section className="rounded-2xl border bg-white p-4">
    <h2 className="text-xl font-black">{locale === "pt-BR" ? "Verifique sua identidade para receber pagamentos" : "Verify your identity to receive payments"}</h2>
    <p className="mt-3 text-sm text-slate-600">{locale === "pt-BR" ? "Conclua a verificação de identidade Nível 2 uma única vez no Marketlift. Depois, configure sua conta bancária para receber pagamentos. O provedor poderá solicitar informações adicionais quando exigidas por lei." : "Complete Marketlift Tier 2 identity verification once, then set up your bank account to receive payouts. The payment provider may request additional information where legally required."}</p>
    <Link href="/selling/verification" className="mt-4 inline-block font-bold text-brand-700 underline">{locale === "pt-BR" ? "Verificar identidade" : "Verify identity"}</Link>
  </section>;

  if (accountQuery.isLoading || walletQuery.isLoading || optionsQuery.isLoading) {
    return (
      <PageLoading
        label={
          locale === "pt-BR"
            ? "Carregando Marketlift Payments..."
            : "Loading Marketlift Payments..."
        }
      />
    );
  }

  if (accountQuery.isError || walletQuery.isError || optionsQuery.isError) {
    return (
      <InlineError
        title={
          locale === "pt-BR"
            ? "Não foi possível carregar pagamentos"
            : "Payments could not be loaded"
        }
        description={locale === "pt-BR" ? "Tente novamente." : "Please try again."}
        onRetry={() => {
          accountQuery.refetch();
          walletQuery.refetch();
          optionsQuery.refetch();
        }}
      />
    );
  }

  const account = accountQuery.data;
  const wallet = walletQuery.data;
  const setupState = account?.setupState ??
    (!account?.recipientId ? "not_started" :
      account.payoutsEnabled && account.status === "active" ? "approved" :
      account.status === "rejected" ? "rejected" :
      account.status === "restricted" ? "restricted" : "pending");
  const reviewing = setupState === "under_review";
  const statusTitle =
    setupState === "under_review"
      ? locale === "pt-BR" ? "Configuração em análise" : "Payment setup under review"
      : setupState === "action_required"
        ? locale === "pt-BR" ? "Informações adicionais necessárias" : "Additional information required"
        : setupState === "restricted"
          ? locale === "pt-BR" ? "Recebimentos indisponíveis" : "Payouts currently unavailable"
          : setupState === "rejected"
            ? locale === "pt-BR" ? "Configuração não aprovada" : "Payment setup not approved"
            : setupState === "pending"
              ? locale === "pt-BR" ? "Configuração em andamento" : "Payment setup in progress"
              : locale === "pt-BR" ? "Ativar Marketlift Payments" : "Activate Marketlift Payments";
  const statusDescription =
    setupState === "under_review"
      ? locale === "pt-BR"
        ? "Suas informações estão em análise pelo provedor de pagamentos. Consulte o status aqui."
        : "Your payment provider is reviewing your information. Check the status here."
      : setupState === "action_required"
        ? locale === "pt-BR"
          ? "O provedor de pagamentos precisa de mais informações para liberar os recebimentos."
          : "Your payment provider needs more information before payouts can be enabled."
        : setupState === "restricted"
          ? locale === "pt-BR"
            ? "O provedor restringiu os recebimentos. Confira sua configuração para saber quais etapas faltam."
            : "Your provider has restricted payouts. Review your setup for any outstanding steps."
          : setupState === "rejected"
            ? locale === "pt-BR"
              ? "O provedor não aprovou sua configuração. Revise os detalhes ou procure o suporte."
              : "Your provider did not approve the setup. Review the details or contact support."
            : setupState === "pending"
              ? locale === "pt-BR"
                ? "Estamos aguardando a confirmação do provedor. Atualize o status ou continue a configuração."
                : "We're waiting for provider confirmation. Check the status or continue setup."
              : locale === "pt-BR"
                ? "Informações adicionais podem ser necessárias para concluir a configuração dos pagamentos."
                : "Additional information may be needed to complete payment setup.";
  const onboardingRequired =
    !account ||
    account.status === "not_started" ||
    account.status === "pending" ||
    account.status === "restricted" ||
    account.status === "rejected" ||
    !account.payoutsEnabled;

  if (onboardingRequired) {
    return (
      <div className="space-y-5">
        <PaymentIdentityNotice verified={identityVerified} />
        <div className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
          <div className="flex gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700">
              <WalletCards className="size-5" />
            </span>
            <div>
              <h2 className="text-xl font-black">{statusTitle}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">{statusDescription}</p>
            </div>
          </div>

          {isGhana && (
            <div className="mt-5 space-y-3" aria-label="Ghana payout destination">
              <label className="block text-sm font-medium">Receive payments through
                <select
                  value={methodChoice}
                  disabled={activate.isPending || Boolean(account?.recipientId)}
                  onChange={(event) => {
                    setMethodChoice(event.target.value as "mobile_money" | "bank_account");
                    setDestinationCode("");
                  }}
                  className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
                >
                  <option value="mobile_money">Mobile Money</option>
                  <option value="bank_account">Bank account</option>
                </select>
              </label>
              {!account?.recipientId && (
                <>
                  <label className="block text-sm font-medium">Legal account name
                    <input
                      value={recipientName}
                      maxLength={120}
                      autoComplete="name"
                      disabled={activate.isPending}
                      onChange={event => setRecipientName(event.target.value)}
                      className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3"
                    />
                  </label>
                  <label className="block text-sm font-medium">
                    {methodChoice === "mobile_money" ? "Mobile Money network" : "Bank"}
                    <select
                      value={destinationCode}
                      onChange={event => setDestinationCode(event.target.value)}
                      disabled={destinationsQuery.isLoading || activate.isPending}
                      className="mt-1 h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
                    >
                      <option value="">Select {methodChoice === "mobile_money" ? "network" : "bank"}</option>
                      {(destinationsQuery.data || []).map(row => (
                        <option key={row.code} value={row.code}>{row.name}</option>
                      ))}
                    </select>
                  </label>
                  {destinationsQuery.isError && (
                    <p role="alert" className="text-xs text-red-700">Payout destinations are unavailable. Try again shortly.</p>
                  )}
                  <label className="block text-sm font-medium">
                    {methodChoice === "mobile_money" ? "Mobile Money number" : "Account number"}
                    <input
                      value={destinationAccount}
                      type="tel"
                      autoComplete="off"
                      inputMode="numeric"
                      maxLength={20}
                      disabled={activate.isPending}
                      onChange={event => setDestinationAccount(event.target.value)}
                      className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3"
                    />
                  </label>
                </>
              )}
            </div>
          )}
          {activate.isError && (
            <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
              {userFacingError(activate.error, locale, locale === "pt-BR" ? "Não foi possível iniciar a verificação." : "Verification could not be started.")}
            </p>
          )}

          {!reviewing && (
          <Button
            type="button"
            className="mt-5 w-full sm:w-auto"
            disabled={activate.isPending || !payoutMethod || (isGhana && !account?.recipientId && (!recipientName.trim() || !destinationAccount.trim() || !destinationCode || destinationsQuery.isLoading))}
            onClick={() => activate.mutate()}
          >
            {activate.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <ShieldCheck className="size-4" />
            )}
            {activate.isPending
              ? locale === "pt-BR"
                ? "Abrindo cadastro seguro..."
                : "Opening secure setup..."
              : setupState === "restricted" || setupState === "rejected"
                ? locale === "pt-BR" ? "Revisar configuração" : "Review payment setup"
                : locale === "pt-BR"
                  ? "Continuar configuração de pagamentos"
                  : "Continue payment setup"}
          </Button>
          )}
          {(reviewing || setupState === "pending") && (
            <Button
              type="button"
              variant="outline"
              className="mt-3 w-full sm:ml-3 sm:w-auto"
              disabled={accountQuery.isFetching}
              onClick={() => void accountQuery.refetch()}
            >
              {accountQuery.isFetching && <Loader2 className="size-4 animate-spin" />}
              {locale === "pt-BR" ? "Atualizar status" : "Refresh status"}
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PaymentIdentityNotice verified={identityVerified} />
      <p role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
        <BadgeCheck className="size-4 shrink-0" aria-hidden="true" />
        {locale === "pt-BR"
          ? "Configuração de pagamentos aprovada. Recebimentos habilitados."
          : "Payment setup approved. Payouts enabled."}
      </p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs font-black uppercase text-slate-400">
            {locale === "pt-BR" ? "Disponível" : "Available"}
          </p>
          <p className="mt-2 text-2xl font-black text-emerald-700">
            {formatMoney((wallet?.availableCents || 0) / 100, wallet?.currency)}
          </p>
        </div>
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs font-black uppercase text-slate-400">
            {locale === "pt-BR" ? "Protegido / pendente" : "Protected / pending"}
          </p>
          <p className="mt-2 text-2xl font-black">
            {formatMoney((wallet?.pendingCents || 0) / 100, wallet?.currency)}
          </p>
        </div>
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs font-black uppercase text-slate-400">
            {locale === "pt-BR" ? "Em transferência" : "Transferring"}
          </p>
          <p className="mt-2 text-2xl font-black">
            {formatMoney(
              (wallet?.payoutRequestedCents || 0) / 100,
              wallet?.currency,
            )}
          </p>
        </div>
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs font-black uppercase text-slate-400">
            {locale === "pt-BR" ? "Enviado à conta" : "Transferred to account"}
          </p>
          <p className="mt-2 text-2xl font-black">
            {formatMoney((wallet?.paidOutCents || 0) / 100, wallet?.currency)}
          </p>
        </div>
      </div>

      <div className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-slate-100">
              <Landmark className="size-5" />
            </span>
            <div>
              <h2 className="font-black">
                {locale === "pt-BR"
                  ? "Conta de recebimento"
                  : "Payout account"}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {(account?.payoutDestinationMasked && account.payoutDestinationMasked !== "Stripe Connect") ? account.payoutDestinationMasked : (locale === "pt-BR" ? "Conta conectada" : "Connected account")}
              </p>
              <p className="mt-1 text-xs font-black uppercase text-brand-700">
                {account?.status}
              </p>
            </div>
          </div>
          <BadgeCheck className="size-6 text-emerald-600" />
        </div>

        <p className="mt-4 max-w-2xl text-sm leading-6 text-slate-600">
          {locale === "pt-BR"
            ? "O saldo só fica disponível depois da confirmação da entrega e do período de proteção do comprador. A liberação envia os recursos para sua conta de pagamentos conectada; o depósito bancário final depende dos prazos do provedor."
            : "Funds become available only after delivery confirmation and the buyer-protection period. Releasing funds transfers them to your connected payment account; final bank settlement follows the provider's payout schedule."}
        </p>

        <Button
          className="mt-5 w-full sm:w-auto"
          disabled={
            !account?.payoutsEnabled ||
            !wallet?.availableCents ||
            withdraw.isPending
          }
          onClick={() => withdraw.mutate()}
        >
          {withdraw.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Banknote className="size-4" />
          )}
          {locale === "pt-BR"
            ? "Liberar saldo disponível"
            : "Release available balance"}
        </Button>

        {withdraw.isSuccess && (
          <p className="mt-3 text-sm font-bold text-emerald-700">
            {locale === "pt-BR" ? "Transferência solicitada" : "Withdrawal requested"}:{" "}
            {formatMoney(
              withdraw.data.amountCents / 100,
              wallet?.currency,
            )}
            .
          </p>
        )}
        {withdraw.isError && (
          <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {userFacingError(withdraw.error, locale, locale === "pt-BR" ? "Não foi possível liberar o saldo." : "Funds could not be released.")}
          </p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          href="/selling/orders"
          className="rounded-2xl border bg-white p-5 shadow-sm transition hover:border-brand-300"
        >
          <PackageCheck className="size-5 text-brand-700" />
          <h3 className="mt-3 font-black">
            {locale === "pt-BR" ? "Pedidos recebidos" : "Received orders"}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            {locale === "pt-BR"
              ? "Processar pedidos, adicionar rastreamento e acompanhar liberações."
              : "Process orders, add tracking and monitor releases."}
          </p>
        </Link>
        <Link
          href="/selling/online-sales"
          className="rounded-2xl border bg-white p-5 shadow-sm transition hover:border-brand-300"
        >
          <WalletCards className="size-5 text-brand-700" />
          <h3 className="mt-3 font-black">
            {locale === "pt-BR"
              ? "Configurar vendas online"
              : "Configure online sales"}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            {locale === "pt-BR"
              ? "Escolha quais anúncios elegíveis aceitam checkout e como serão entregues."
              : "Choose which eligible listings accept checkout and how they are fulfilled."}
          </p>
        </Link>
      </div>
    </div>
  );
}
