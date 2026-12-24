"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, BadgeCheck, RefreshCw, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { userFacingError } from "@/lib/api-error-messages";
import { useAuth } from "@/providers/auth-provider";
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

const STATE_LABELS: Record<StepState, string> = {
  done: "Verified",
  current: "Current step",
  pending: "In progress",
  review: "Under review",
  rejected: "Not completed",
  locked: "Locked",
};

function submissionState(item: VerificationSubmission | null | undefined): StepState | null {
  if (!item) return null;
  if (item.status === "verified") return "done";
  if (item.status === "pending") return "pending";
  if (item.status === "review") return "review";
  if (item.status === "rejected") return "rejected";
  return null;
}

function SubmissionNotice({ state }: { state: StepState | null }) {
  if (state === "pending") return <Notice tone="warning" role="status">Verification is in progress. Continue the secure step or refresh the status.</Notice>;
  if (state === "review") return <Notice tone="warning" role="status">Under review. Identity review may require additional checks before payment activation.</Notice>;
  if (state === "rejected") return <Notice tone="error" role="status">Verification could not be completed. Check your details and try again, or contact support.</Notice>;
  return null;
}

export function GhanaVerificationClient() {
  const { refreshSession } = useAuth();
  const queryClient = useQueryClient();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [number, setNumber] = useState("");
  const [dob, setDob] = useState("");
  const [detailsConsent, setDetailsConsent] = useState(false);
  const [biometricConsent, setBiometricConsent] = useState(false);
  const [handoffError, setHandoffError] = useState("");

  const query = useQuery({
    queryKey: ["seller-verification-overview"],
    queryFn: verificationService.getOverview,
    refetchOnMount: "always",
  });
  const reload = async () => {
    await Promise.all([
      refreshSession(),
      queryClient.invalidateQueries({ queryKey: ["seller-verification-overview"] }),
    ]);
  };
  const submit = useMutation({
    mutationFn: () => verificationService.submit({
      identityNumber: number,
      identityType: "national_id",
      countryCode: "GH",
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      birthDate: dob,
      consent: detailsConsent,
    }),
    onSuccess: async () => {
      setNumber("");
      await reload();
    },
  });
  const start = useMutation({
    mutationFn: () => verificationService.startPayments(biometricConsent),
    onSuccess: async (item) => {
      await reload();
      if (!item.verificationUrl) return;
      try {
        const url = new URL(item.verificationUrl);
        if (
          url.protocol !== "https:" || url.hostname !== "verify.didit.me" ||
          url.username || url.password || (url.port && url.port !== "443")
        ) throw new Error("Unsupported identity service URL");
        window.location.assign(url.href);
      } catch {
        setHandoffError("Unable to open secure identity verification. Please retry.");
      }
    },
  });
  const refresh = useMutation({
    mutationFn: verificationService.refresh,
    onSuccess: reload,
  });
  const tier2PendingId = query.data?.tier2?.status === "pending"
    ? query.data.tier2.id
    : undefined;
  const { mutate: refreshPending } = refresh;
  useEffect(() => {
    if (!tier2PendingId) return;
    const update = () => {
      if (document.visibilityState === "visible") refreshPending(tier2PendingId);
    };
    const timer = window.setInterval(update, 20000);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [tier2PendingId, refreshPending]);

  if (query.isLoading) return <LoadingCards />;
  if (query.isError || !query.data) return (
    <Notice tone="error" role="alert">
      {userFacingError(query.error, "en-GH", "Could not load verification information.")}
    </Notice>
  );
  const { tier1, tier2, detailsAvailable, paymentsAvailable, paymentIdentityVerified } = query.data;
  const detailsSubmitted = Boolean(tier1 && tier1.status !== "rejected");
  const error = submit.error || start.error || refresh.error;

  const tier1State: StepState = submissionState(tier1) ?? "current";
  const tier2State: StepState = paymentIdentityVerified
    ? "done"
    : !detailsSubmitted
      ? "locked"
      : submissionState(tier2) ?? "current";
  const paymentsState: StepState = paymentIdentityVerified ? "current" : "locked";

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <ProgressTracker
        title="Your progress"
        steps={[
          { label: "Seller details", state: tier1State },
          { label: "Identity", state: tier2State },
          { label: "Payments", state: paymentsState },
        ]}
      />
      {error && (
        <Notice tone="error" role="alert">
          {userFacingError(error, "en-GH", "Unable to complete verification. Please try again.")}
        </Notice>
      )}
      {handoffError && <Notice tone="error" role="alert">{handoffError}</Notice>}

      <TierCard
        id="gh-details"
        index={1}
        icon={BadgeCheck}
        title="Tier 1 — Seller details"
        description="Provide your legal name, date of birth and Ghana Card number. Your full number is not publicly displayed."
        state={tier1State}
        stateLabel={STATE_LABELS[tier1State]}
      >
        <SubmissionNotice state={submissionState(tier1)} />
        {!detailsSubmitted && detailsAvailable && (
          <form className="space-y-4" onSubmit={event => { event.preventDefault(); submit.mutate(); }}>
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <FormField label="First name">
                <Input autoComplete="given-name" required value={firstName} onChange={e => setFirstName(e.target.value)} />
              </FormField>
              <FormField label="Last name">
                <Input autoComplete="family-name" required value={lastName} onChange={e => setLastName(e.target.value)} />
              </FormField>
              <FormField label="Ghana Card number">
                <Input placeholder="GHA-000000000-0" autoComplete="off" value={number} onChange={e => setNumber(e.target.value)} required maxLength={18} />
              </FormField>
              <FormField label="Date of birth">
                <Input type="date" autoComplete="bday" required value={dob} onChange={e => setDob(e.target.value)} />
              </FormField>
            </div>
            <ConsentCheck checked={detailsConsent} onChange={setDetailsConsent} required>
              I consent to Marketlift and Didit processing these identity details for verification according to the{" "}
              <Link href="/privacy" className="font-bold text-brand-700 underline">Privacy Policy</Link>.
            </ConsentCheck>
            <Button type="submit" size="lg" className="w-full sm:w-auto" loading={submit.isPending} disabled={!detailsConsent || submit.isPending}>
              Continue
              <ArrowRight aria-hidden="true" />
            </Button>
          </form>
        )}
        {!detailsAvailable && !detailsSubmitted && (
          <Notice tone="warning">Ghana seller verification is not currently available. Contact support.</Notice>
        )}
      </TierCard>

      <TierCard
        id="gh-identity"
        index={2}
        icon={ShieldCheck}
        title="Tier 2 — Identity for payments"
        description="Complete the secure Didit identity and liveness checks. Marketlift does not accept uploaded Ghana Card copies. Financial and regulatory checks may still be required before withdrawals are enabled."
        state={tier2State}
        stateLabel={STATE_LABELS[tier2State]}
      >
        <SubmissionNotice state={submissionState(tier2)} />
        {paymentIdentityVerified ? (
          <Button asChild size="lg" className="w-full sm:w-auto">
            <Link href="/selling/payments">
              Continue to payments
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        ) : (
          <>
            {!detailsSubmitted && <p className="text-sm font-semibold text-slate-700">Complete your seller details first.</p>}
            {detailsSubmitted && !paymentsAvailable && <Notice tone="warning">Secure identity checks are not available yet.</Notice>}
            {detailsSubmitted && paymentsAvailable && tier2?.status !== "review" && (
              <div className="space-y-4">
                <ConsentCheck checked={biometricConsent} onChange={setBiometricConsent}>
                  I consent to secure identity and biometric processing by Didit according to our{" "}
                  <Link href="/privacy" className="font-bold text-brand-700 underline">Privacy Policy</Link>.
                </ConsentCheck>
                <Button size="lg" className="w-full sm:w-auto" disabled={!biometricConsent || start.isPending} loading={start.isPending} onClick={() => start.mutate()}>
                  {tier2?.verificationUrl ? "Continue secure verification" : "Verify my identity"}
                  <ArrowRight aria-hidden="true" />
                </Button>
              </div>
            )}
            {tier2 && (
              <Button variant="outline" className="w-full sm:w-auto" disabled={refresh.isPending} onClick={() => refresh.mutate(tier2.id)}>
                <RefreshCw className={refresh.isPending ? "animate-spin" : undefined} aria-hidden="true" />
                Refresh status
              </Button>
            )}
          </>
        )}
      </TierCard>
    </div>
  );
}
