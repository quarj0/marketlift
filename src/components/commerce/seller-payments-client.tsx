"use client";

import Link from "next/link";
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
  const paymentsEnabled =
    user?.countryCode === "BR" &&
    commerceEnabledForMarket(user?.countryCode);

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
  const payoutMethod = optionsQuery.data?.payoutMethods.includes("bank_account")
    ? "bank_account"
    : optionsQuery.data?.payoutMethods[0] ?? "";

  const activate = useMutation({
    mutationFn: () => commerceService.activateSellerPayments({}, payoutMethod),
    onSuccess: (account) => {
      queryClient.invalidateQueries({ queryKey: ["seller-payment-account"] });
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
              <h2 className="text-xl font-black">
                {locale === "pt-BR"
                  ? "Ativar Marketlift Payments"
                  : "Activate Marketlift Payments"}
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {locale === "pt-BR"
                  ? "Sua verificação de identidade de Nível 2 já está concluída no Marketlift. Agora, configure o recebimento bancário seguro. O provedor poderá solicitar informações adicionais quando exigidas pelas regras financeiras."
                  : "Your Marketlift Tier 2 identity verification is complete. Now set up secure bank payouts. The payment provider may request additional information when required by financial regulations."}
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-xl border p-3 text-sm text-slate-600">
            <p className="font-semibold text-slate-900">
              {locale === "pt-BR" ? "Identidade verificada no Marketlift" : "Identity verified with Marketlift"}
            </p>
            <p className="mt-1">
              {locale === "pt-BR"
                ? "Não é necessário repetir a verificação de Nível 2 do Marketlift. O provedor pode solicitar etapas adicionais de conformidade."
                : "You don't need to repeat Marketlift Tier 2 verification. The payout provider may require additional compliance steps."}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              {locale === "pt-BR"
                ? optionsQuery.data?.payoutMethods.includes("pix")
                  ? "Métodos disponíveis: Pix e conta bancária, conforme as opções do provedor."
                  : "Método disponível: conta bancária. Pix só será oferecido quando o provedor permitir."
                : optionsQuery.data?.payoutMethods.includes("pix")
                  ? "Available methods: Pix and bank account, subject to provider support."
                  : "Available method: bank account. Pix will be offered only when the provider supports it."}
            </p>
          </div>

          {account?.status === "restricted" && (
            <p className="mt-4 text-sm text-slate-600">
              {locale === "pt-BR"
                ? "São necessárias informações adicionais antes de liberar seus recebimentos."
                : "Additional information is needed before payouts can be enabled."}
            </p>
          )}

          {activate.isError && (
            <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
              {userFacingError(activate.error, locale, locale === "pt-BR" ? "Não foi possível iniciar a verificação." : "Verification could not be started.")}
            </p>
          )}

          <Button
            type="button"
            className="mt-5 w-full sm:w-auto"
            disabled={activate.isPending || !payoutMethod}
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
              : account
                ? locale === "pt-BR"
                  ? "Continuar cadastro de pagamentos"
                  : "Continue payment setup"
                : locale === "pt-BR"
                  ? "Ativar pagamentos"
                  : "Activate payments"}
          </Button>

          <p className="mt-3 text-xs leading-5 text-slate-500">
            {locale === "pt-BR"
              ? "O Marketlift mantém sua verificação de identidade. A ativação dos recebimentos depende também da aprovação do provedor financeiro."
              : "Marketlift retains your identity verification. Payout activation also depends on the payment provider's approval."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
        <PaymentIdentityNotice verified={identityVerified} />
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
            {locale === "pt-BR" ? "Enviado para a conta" : "Transferred to account"}:{" "}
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
