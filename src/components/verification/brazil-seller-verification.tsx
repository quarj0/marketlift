"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, BadgeCheck, RefreshCw, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { userFacingError } from "@/lib/api-error-messages";
import { useAuth } from "@/providers/auth-provider";
import { useLocale } from "@/providers/locale-provider";
import { verificationService } from "@/services/verification.service";
import type { VerificationSubmission } from "@/types";
import {
  ConsentCheck,
  FormField,
  LoadingCards,
  Notice,
  ProgressTracker,
  TierCard,
  type StepState,
} from "./verification-ui";

function submissionState(value: VerificationSubmission | null | undefined): StepState | null {
  if (!value) return null;
  if (value.status === "verified") return "done";
  if (value.status === "pending") return "pending";
  if (value.status === "review") return "review";
  if (value.status === "rejected") return "rejected";
  return null;
}

export function BrazilSellerVerification() {
  const { refreshSession } = useAuth();
  const { locale } = useLocale();
  const pt = locale === "pt-BR";
  const text = (br: string, en: string) => (pt ? br : en);
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: ["seller-verification-overview"],
    queryFn: verificationService.getOverview,
    refetchOnWindowFocus: true,
    staleTime: 0,
    refetchOnMount: "always",
  });
  const [cpf, setCpf] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [detailsConsent, setDetailsConsent] = useState(false);
  const [faceConsent, setFaceConsent] = useState(false);
  const [handoffError, setHandoffError] = useState("");

  const reload = () =>
    Promise.all([
      refreshSession(),
      cache.invalidateQueries({ queryKey: ["seller-verification-overview"] }),
      cache.invalidateQueries({ queryKey: ["seller-payment-account"] }),
      cache.invalidateQueries({ queryKey: ["seller-verification"] }),
    ]);
  const submit = useMutation({
    mutationFn: () =>
      verificationService.submit({
        identityNumber: cpf,
        identityType: "cpf",
        countryCode: "BR",
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        birthDate,
        consent: detailsConsent,
      }),
    onSuccess: async () => {
      setCpf("");
      await reload();
    },
  });
  const refresh = useMutation({ mutationFn: verificationService.refresh, onSuccess: reload });
  const start = useMutation({
    mutationFn: () => verificationService.startPayments(faceConsent),
    onSuccess: async (result) => {
      await reload();
      if (!result.verificationUrl) return;
      try {
        const url = new URL(result.verificationUrl);
        if (
          url.protocol !== "https:" ||
          url.hostname !== "verify.didit.me" ||
          url.username ||
          url.password ||
          (url.port && url.port !== "443")
        ) {
          throw new Error();
        }
        window.location.assign(url.href);
      } catch {
        setHandoffError(
          text(
            "Não foi possível abrir a verificação segura. Tente novamente.",
            "The secure verification link could not be opened. Please try again.",
          ),
        );
      }
    },
  });
  const pendingId = query.data?.tier2?.status === "pending" ? query.data.tier2.id : undefined;
  const { mutate: refreshPending } = refresh;
  useEffect(() => {
    if (!pendingId) return;
    const update = () => {
      if (document.visibilityState === "visible") refreshPending(pendingId);
    };
    update(); // Callback parameters never approve anyone; retrieve the provider result.
    const timer = window.setInterval(update, 15_000);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [pendingId, refreshPending]);

  if (query.isLoading) return <LoadingCards />;
  if (query.isError || !query.data) {
    return (
      <div role="alert" className="space-y-4 rounded-2xl border bg-white p-5">
        <p className="text-sm text-slate-700">{userFacingError(query.error, locale)}</p>
        <Button onClick={() => query.refetch()}>{text("Tentar novamente", "Try again")}</Button>
      </div>
    );
  }

  const { tier1, tier2, detailsAvailable, paymentsAvailable, paymentIdentityVerified } = query.data;
  const verifiedDetails = tier1?.status === "verified";
  const detailsOpen = tier1?.status === "pending" || tier1?.status === "review";
  const error = submit.error || start.error || refresh.error;

  const stateLabels: Record<StepState, string> = {
    done: text("Verificado", "Verified"),
    current: text("Etapa atual", "Current step"),
    pending: text("Em andamento", "In progress"),
    review: text("Em revisão", "Under review"),
    rejected: text("Não concluído", "Not completed"),
    locked: text("Bloqueado", "Locked"),
  };
  const tier1State: StepState = submissionState(tier1) ?? "current";
  const tier2State: StepState = paymentIdentityVerified
    ? "done"
    : !verifiedDetails
      ? "locked"
      : submissionState(tier2) ?? "current";
  const paymentsState: StepState = paymentIdentityVerified ? "current" : "locked";

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <ProgressTracker
        title={text("Seu progresso", "Your progress")}
        steps={[
          { label: text("Dados do vendedor", "Seller details"), state: tier1State },
          { label: text("Identidade", "Identity"), state: tier2State },
          { label: text("Pagamentos", "Payments"), state: paymentsState },
        ]}
      />
      <Notice>
        {text(
          "A verificação de e-mail é separada da verificação de identidade. Para receber pagamentos, conclua os dois níveis abaixo e o cadastro de pagamentos.",
          "Email verification is separate from identity verification. To receive payments, complete the two tiers below and payment onboarding.",
        )}
      </Notice>
      {error && (
        <Notice tone="error" role="alert">
          {userFacingError(error, locale)}
        </Notice>
      )}
      {handoffError && (
        <Notice tone="error" role="alert">
          {handoffError}
        </Notice>
      )}

      <TierCard
        id="details"
        index={1}
        icon={BadgeCheck}
        title={text("Nível 1 — Dados do vendedor", "Tier 1 — Seller details")}
        description={text(
          "Confirme seu nome, data de nascimento e CPF para obter o selo de dados verificados. Não é necessário enviar documento ou selfie nesta etapa.",
          "Confirm your name, date of birth and CPF for the seller details badge. No document upload or selfie is needed for this step.",
        )}
        state={tier1State}
        stateLabel={stateLabels[tier1State]}
      >
        {tier1State === "pending" && (
          <Notice tone="warning" role="status">
            {text(
              "Verificação em andamento. Continue a etapa segura ou atualize a situação.",
              "Verification in progress. Continue the secure step or refresh its status.",
            )}
          </Notice>
        )}
        {tier1State === "review" && (
          <Notice tone="warning" role="status">
            {text(
              "Precisamos revisar sua verificação. Não envie outra solicitação enquanto aguarda. Se necessário, fale com o suporte.",
              "Your verification needs review. Please wait before submitting again, or contact support.",
            )}
          </Notice>
        )}
        {tier1State === "rejected" && (
          <Notice tone="error" role="status">
            {text(
              "Não foi possível concluir a verificação. Confira os dados e tente novamente. Se o problema continuar, fale com o suporte.",
              "Verification could not be completed. Check your details and try again, or contact support.",
            )}
          </Notice>
        )}
        {verifiedDetails && (
          <Notice tone="success" role="status">
            {text("Dados verificados", "Details verified")} · {tier1.identityMasked}
          </Notice>
        )}
        {!verifiedDetails && !detailsOpen && detailsAvailable && (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              submit.mutate();
            }}
          >
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <FormField label={text("Nome(s)", "First name")}>
                <Input
                  name="firstName"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  maxLength={160}
                  autoComplete="given-name"
                  required
                  pattern={".*\\S.*"}
                />
              </FormField>
              <FormField label={text("Sobrenome(s)", "Last name (surname)")}>
                <Input
                  name="lastName"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  maxLength={160}
                  autoComplete="family-name"
                  required
                  pattern={".*\\S.*"}
                />
              </FormField>
            </div>
            <p className="text-xs leading-5 text-slate-500">
              {text(
                "Use os nomes e sobrenomes como registrados no CPF. Inclua todos os nomes adicionais no campo Nome(s) e todos os sobrenomes no campo Sobrenome(s).",
                "Enter your names as registered with your CPF. Include all given and middle names in First name, and all family names in Last name (surname).",
              )}
            </p>
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <FormField label="CPF">
                <Input
                  value={cpf}
                  onChange={(e) => setCpf(e.target.value)}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="000.000.000-00"
                  maxLength={14}
                  required
                />
              </FormField>
              <FormField label={text("Data de nascimento", "Date of birth")}>
                <Input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  autoComplete="bday"
                  required
                />
              </FormField>
            </div>
            <p className="text-xs leading-5 text-slate-500">
              {text(
                "Disponível para maiores de 18 anos. Seu CPF completo e sua data de nascimento não ficam públicos.",
                "Available to adults aged 18 or older. Your full CPF and date of birth are never public.",
              )}
            </p>
            <ConsentCheck checked={detailsConsent} onChange={setDetailsConsent} required>
              {text(
                "Autorizo o tratamento dos meus dados por um provedor terceirizado de verificação, conforme a ",
                "I consent to my data being processed by a third-party verification provider as described in the ",
              )}
              <Link href="/privacy" className="font-bold text-brand-700 underline">
                {text("Política de Privacidade", "Privacy Policy")}
              </Link>
              .
            </ConsentCheck>
            <Button
              type="submit"
              size="lg"
              className="w-full sm:w-auto"
              disabled={!detailsConsent || submit.isPending}
              loading={submit.isPending}
            >
              {text("Verificar meus dados", "Verify my details")}
              <ArrowRight aria-hidden="true" />
            </Button>
          </form>
        )}
        {!detailsAvailable && !verifiedDetails && (
          <Notice tone="warning">
            {text(
              "A verificação está indisponível no momento. Tente novamente mais tarde ou fale com o suporte.",
              "Verification is currently unavailable. Try again later or contact support.",
            )}
          </Notice>
        )}
      </TierCard>

      <TierCard
        id="payment-identity"
        index={2}
        icon={ShieldCheck}
        title={text("Nível 2 — Identidade para pagamentos", "Tier 2 — Identity for payments")}
        description={text(
          "Necessário para receber pagamentos de anúncios pelo Marketlift. Conclua a verificação segura de identidade, que pode incluir um documento aceito, uma selfie e prova de vida.",
          "Required to receive listing payments through Marketlift. Complete the secure identity check, which may include an accepted identity document, a selfie and a liveness check.",
        )}
        state={tier2State}
        stateLabel={stateLabels[tier2State]}
      >
        {tier2State === "pending" && (
          <Notice tone="warning" role="status">
            {text(
              "Verificação em andamento. Continue a etapa segura ou atualize a situação.",
              "Verification in progress. Continue the secure step or refresh its status.",
            )}
          </Notice>
        )}
        {tier2State === "review" && (
          <Notice tone="warning" role="status">
            {text(
              "Precisamos revisar sua verificação. Não envie outra solicitação enquanto aguarda. Se necessário, fale com o suporte.",
              "Your verification needs review. Please wait before submitting again, or contact support.",
            )}
          </Notice>
        )}
        {tier2State === "rejected" && (
          <Notice tone="error" role="status">
            {text(
              "Não foi possível concluir a verificação. Confira os dados e tente novamente. Se o problema continuar, fale com o suporte.",
              "Verification could not be completed. Check your details and try again, or contact support.",
            )}
          </Notice>
        )}
        {paymentIdentityVerified ? (
          <>
            <Notice tone="success" role="status">
              {text(
                "Identidade verificada. Conclua também a ativação de pagamentos e os requisitos da sua conta.",
                "Identity verified. Complete payment activation and any remaining account requirements.",
              )}
            </Notice>
            <Button asChild size="lg" className="w-full sm:w-auto">
              <Link href="/selling/payments">
                {text("Configurar pagamentos", "Set up payments")}
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </>
        ) : (
          <>
            {!verifiedDetails && (
              <p className="text-sm font-semibold text-slate-700">
                {text("Conclua o Nível 1 primeiro.", "Complete Tier 1 first.")}
              </p>
            )}
            {!paymentsAvailable && verifiedDetails && (
              <Notice tone="warning">
                {text(
                  "A verificação de identidade para pagamentos está indisponível no momento. Tente novamente mais tarde ou fale com o suporte.",
                  "Payment identity verification is currently unavailable. Try again later or contact support.",
                )}
              </Notice>
            )}
            {verifiedDetails && paymentsAvailable && tier2?.status !== "review" && (
              <div className="space-y-4">
                <ConsentCheck checked={faceConsent} onChange={setFaceConsent}>
                  {text(
                    "Autorizo o tratamento dos meus dados de identidade e biométricos por um provedor terceirizado de verificação, conforme a ",
                    "I consent to my identity and biometric data being processed by a third-party verification provider as described in the ",
                  )}
                  <Link href="/privacy" className="font-bold text-brand-700 underline">
                    {text("Política de Privacidade", "Privacy Policy")}
                  </Link>
                  .
                </ConsentCheck>
                <Button
                  size="lg"
                  className="w-full sm:w-auto"
                  disabled={!faceConsent || start.isPending}
                  loading={start.isPending}
                  onClick={() => start.mutate()}
                >
                  {tier2?.verificationUrl
                    ? text("Continuar verificação segura", "Continue secure verification")
                    : text("Verificar minha identidade", "Verify my identity")}
                  <ArrowRight aria-hidden="true" />
                </Button>
              </div>
            )}
            {tier2 && tier2.status !== "rejected" && (
              <Button
                variant="outline"
                className="w-full sm:w-auto"
                disabled={refresh.isPending}
                onClick={() => refresh.mutate(tier2.id)}
              >
                <RefreshCw className={refresh.isPending ? "animate-spin" : undefined} aria-hidden="true" />
                {text("Atualizar situação", "Refresh status")}
              </Button>
            )}
          </>
        )}
      </TierCard>

      <p className="px-1 text-xs leading-5 text-slate-500 text-pretty">
        {text(
          "A verificação confirma dados ou identidade; não garante a qualidade do anúncio nem elimina todos os riscos. Negocie com cuidado e mantenha conversas e pagamentos no Marketlift.",
          "Verification confirms details or identity; it does not guarantee a listing or remove every risk. Trade carefully and keep conversations and payments on Marketlift.",
        )}
      </p>
    </div>
  );
}
