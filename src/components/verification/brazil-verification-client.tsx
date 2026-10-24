"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InlineError, PageLoading } from "@/components/feedback/async-states";
import { userFacingError } from "@/lib/api-error-messages";
import { useAuth } from "@/providers/auth-provider";
import { useLocale } from "@/providers/locale-provider";
import { verificationService, type VerificationAttempt } from "@/services/verification.service";

function safeDiditUrl(value: unknown) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && url.hostname === "verify.didit.me" && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export function VerificationEntry({ fallback }: { fallback: ReactNode }) {
  const { user, hydrated } = useAuth();
  if (!hydrated) return <div className="h-72 animate-pulse rounded-3xl bg-slate-100" />;
  return user?.countryCode === "BR" ? <BrazilVerificationClient /> : fallback;
}

function BrazilVerificationClient() {
  const { user, refreshSession } = useAuth();
  const { locale } = useLocale();
  const pt = locale === "pt-BR";
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["seller-verification-overview", user?.id], queryFn: verificationService.getOverview });
  const [cpf, setCpf] = useState("");
  const [name, setName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [detailsConsent, setDetailsConsent] = useState(false);
  const [paymentConsent, setPaymentConsent] = useState(false);
  const invalidate = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["seller-verification-overview"] }),
      client.invalidateQueries({ queryKey: ["seller-verification"] }),
      client.invalidateQueries({ queryKey: ["seller-commerce"] }),
      client.invalidateQueries({ queryKey: ["listing-commerce"] }),
      refreshSession(),
    ]);
  };
  const details = useMutation({
    mutationFn: () => verificationService.submit({ identityNumber: cpf, identityType: "cpf", countryCode: "BR", fullName: name, birthDate, consent: detailsConsent }),
    onSuccess: async () => { setCpf(""); await invalidate(); },
  });
  const payment = useMutation({
    mutationFn: () => verificationService.startPaymentIdentity(paymentConsent),
    onSuccess: async (attempt) => {
      await invalidate();
      const url = safeDiditUrl(attempt.verificationUrl);
      if (url) window.location.assign(url);
    },
  });
  const refresh = useMutation({ mutationFn: verificationService.refresh, onSuccess: invalidate });
  if (query.isLoading) return <PageLoading label={pt ? "Carregando verificação..." : "Loading verification..."} />;
  if (query.isError || !query.data) return <InlineError title={pt ? "Não foi possível carregar a verificação" : "Verification could not be loaded"} description={pt ? "Tente novamente." : "Please try again."} onRetry={() => query.refetch()} />;
  const overview = query.data;
  const firstVerified = overview.tier1?.status === "verified";
  const inProgress = (attempt?: VerificationAttempt | null) => ["pending", "review"].includes(attempt?.status || "");
  const status = (attempt?: VerificationAttempt | null) => {
    if (!attempt) return null;
    const labels: Record<string, string> = pt ? { verified: "Verificado", pending: "Em andamento", review: "Em análise", rejected: "Não aprovado" } : { verified: "Verified", pending: "In progress", review: "Under review", rejected: "Not approved" };
    const resume = attempt.status === "pending" ? safeDiditUrl(attempt.verificationUrl) : null;
    return <div className="mt-4 space-y-3"><p role="status" className="font-bold">{labels[attempt.status] || attempt.status}</p>{attempt.providerResult && <p className="text-sm text-slate-600">{attempt.providerResult}</p>}{resume && <a className="block font-bold text-brand-700 underline" href={resume}>{pt ? "Continuar verificação segura" : "Continue secure verification"}</a>}{inProgress(attempt) && <Button variant="outline" disabled={refresh.isPending} onClick={() => refresh.mutate(attempt.id)}>{pt ? "Atualizar resultado" : "Refresh result"}</Button>}</div>;
  };
  const error = details.error || payment.error || refresh.error;
  return <div className="space-y-5">
    <section className="rounded-3xl border bg-white p-5 shadow-sm">
      <h2 className="text-xl font-black">{pt ? "1. Verificar dados do vendedor" : "1. Verify seller details"}</h2>
      <p className="mt-2 text-sm text-slate-600">{pt ? "Confirme CPF, nome e data de nascimento para obter o selo de vendedor verificado." : "Confirm your CPF, name and date of birth for the verified seller badge."}</p>
      {status(overview.tier1)}
      {!firstVerified && !inProgress(overview.tier1) && <form className="mt-4 space-y-4" onSubmit={(event) => { event.preventDefault(); details.mutate(); }}>
        <label className="block text-sm font-bold">CPF<Input required autoComplete="off" inputMode="numeric" value={cpf} onChange={(event) => setCpf(event.target.value)} /></label>
        <label className="block text-sm font-bold">{pt ? "Nome completo" : "Full legal name"}<Input required autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label className="block text-sm font-bold">{pt ? "Data de nascimento" : "Date of birth"}<Input required type="date" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} /></label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" required checked={detailsConsent} onChange={(event) => setDetailsConsent(event.target.checked)} />{pt ? "Autorizo a consulta dos meus dados de identidade pelo Didit para verificar meu cadastro." : "I consent to Didit checking my identity details to verify my seller account."}</label>
        <Button type="submit" disabled={!overview.detailsAvailable || !detailsConsent || details.isPending}>{pt ? "Verificar dados" : "Verify details"}</Button>
        {!overview.detailsAvailable && <p className="text-sm text-slate-600">{pt ? "A verificação de dados está temporariamente indisponível." : "Details verification is temporarily unavailable."}</p>}
      </form>}
    </section>
    <section className="rounded-3xl border bg-white p-5 shadow-sm">
      <h2 className="text-xl font-black">{pt ? "2. Verificar identidade para pagamentos" : "2. Verify identity for payments"}</h2>
      <p className="mt-2 text-sm text-slate-600">{pt ? "Conclua a verificação segura de documento e prova de vida no Didit. Depois, ative sua conta Stripe para receber pagamentos." : "Complete secure document and liveness checks with Didit. Then activate your Stripe account to receive payments."}</p>
      {status(overview.tier2)}
      {overview.paymentIdentityVerified ? <Link className="mt-4 inline-block font-bold text-brand-700 underline" href="/selling/payments">{pt ? "Configurar recebimentos no Stripe" : "Set up Stripe payouts"}</Link> : <>
        {!firstVerified && <p className="mt-4 text-sm">{pt ? "Conclua a primeira etapa para continuar." : "Complete the first step to continue."}</p>}
        {!overview.paymentsAvailable && <p className="mt-4 text-sm">{pt ? "A verificação para pagamentos está temporariamente indisponível." : "Payment identity verification is temporarily unavailable."}</p>}
        {!inProgress(overview.tier2) && <div className="mt-4 space-y-4"><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={paymentConsent} onChange={(event) => setPaymentConsent(event.target.checked)} />{pt ? "Autorizo o Didit a verificar meu documento e realizar prova de vida para habilitar pagamentos." : "I consent to Didit verifying my document and performing liveness checks to enable payments."}</label><Button disabled={!firstVerified || !overview.paymentsAvailable || !paymentConsent || payment.isPending} onClick={() => payment.mutate()}>{pt ? "Verificar identidade com Didit" : "Verify identity with Didit"}</Button></div>}
      </>}
    </section>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{userFacingError(error, locale, pt ? "Não foi possível concluir a solicitação." : "The request could not be completed.")}</p>}
  </div>;
}

export function PaymentIdentityNotice() {
  const { user } = useAuth();
  const { locale } = useLocale();
  const query = useQuery({ queryKey: ["seller-verification-overview", user?.id], queryFn: verificationService.getOverview });
  const pt = locale === "pt-BR";
  if (query.data?.paymentIdentityVerified) return <p className="rounded-xl bg-emerald-50 p-3 text-sm font-bold">{pt ? "Identidade para pagamentos verificada." : "Payment identity verified."}</p>;
  return <div className="rounded-xl bg-amber-50 p-3 text-sm"><p>{query.isLoading ? (pt ? "Verificando identidade para pagamentos..." : "Checking payment identity...") : query.isError ? (pt ? "Não foi possível consultar a identidade para pagamentos." : "Payment identity status could not be loaded.") : (pt ? "Para vender online, conclua a verificação de identidade e a ativação do Stripe." : "To sell online, complete identity verification and Stripe activation.")}</p><Link className="mt-2 inline-block font-bold underline" href="/selling/verification">{pt ? "Verificação de identidade" : "Identity verification"}</Link></div>;
}
