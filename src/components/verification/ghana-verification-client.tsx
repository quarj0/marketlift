"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, ShieldCheck, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { userFacingError } from "@/lib/api-error-messages";
import { useAuth } from "@/providers/auth-provider";
import { verificationService } from "@/services/verification.service";
import type { VerificationSubmission } from "@/types";

function VerificationBadge({ item }: { item: VerificationSubmission | null }) {
  if (!item) return null;
  const labels: Record<string, string> = {
    pending: "In progress",
    review: "Under review",
    rejected: "Verification not completed",
    verified: "Verified",
  };
  return (
    <p role="status" className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
      {labels[item.status] || "In progress"}
      {item.status === "review" && (
        <span className="block pt-1 text-xs">Identity review may require additional checks before payment activation.</span>
      )}
    </p>
  );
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

  if (query.isLoading) return <p role="status">Loading seller identity verification…</p>;
  if (query.isError || !query.data) return (
    <p role="alert" className="rounded-xl border bg-white p-4 text-red-700">
      {userFacingError(query.error, "en-GH", "Could not load verification information.")}
    </p>
  );
  const { tier1, tier2, detailsAvailable, paymentsAvailable, paymentIdentityVerified } = query.data;
  const detailsSubmitted = Boolean(tier1 && tier1.status !== "rejected");
  const error = submit.error || start.error || refresh.error;
  return (
    <div className="space-y-5">
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
          {userFacingError(error, "en-GH", "Unable to complete verification. Please try again.")}
        </p>
      )}
      {handoffError && <p role="alert" className="text-red-700">{handoffError}</p>}
      <section className="rounded-2xl border bg-white p-5 sm:p-7">
        <BadgeCheck className="size-8 text-brand-700" aria-hidden="true"/>
        <h2 className="mt-3 text-xl font-semibold">Tier 1 — Seller details</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Provide your legal name, date of birth and Ghana Card number. Your full number is not publicly displayed.
        </p>
        <VerificationBadge item={tier1}/>
        {!detailsSubmitted && detailsAvailable && (
          <form className="mt-4 space-y-4" onSubmit={event => {event.preventDefault(); submit.mutate();}}>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium">First name
                <Input className="mt-1" autoComplete="given-name" required value={firstName} onChange={e=>setFirstName(e.target.value)}/>
              </label>
              <label className="text-sm font-medium">Last name
                <Input className="mt-1" autoComplete="family-name" required value={lastName} onChange={e=>setLastName(e.target.value)}/>
              </label>
              <label className="text-sm font-medium">Ghana Card number
                <Input className="mt-1" placeholder="GHA-000000000-0" autoComplete="off"
                  value={number} onChange={e=>setNumber(e.target.value)} required maxLength={18}/>
              </label>
              <label className="text-sm font-medium">Date of birth
                <Input className="mt-1" type="date" autoComplete="bday" required value={dob} onChange={e=>setDob(e.target.value)}/>
              </label>
            </div>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" required checked={detailsConsent} onChange={e=>setDetailsConsent(e.target.checked)} className="mt-1"/>
              <span>I consent to Marketlift and Didit processing these identity details for verification according to the <Link href="/privacy" className="underline">Privacy Policy</Link>.</span>
            </label>
            <Button type="submit" loading={submit.isPending} disabled={!detailsConsent || submit.isPending}>Continue</Button>
          </form>
        )}
        {!detailsAvailable && !detailsSubmitted && <p className="mt-3 text-sm text-amber-800">Ghana seller verification is not currently available. Contact support.</p>}
      </section>
      <section className="rounded-2xl border bg-white p-5 sm:p-7">
        <ShieldCheck className="size-8 text-brand-700" aria-hidden="true"/>
        <h2 className="mt-3 text-xl font-semibold">Tier 2 — Identity for payments</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Complete the secure Didit identity and liveness checks. Marketlift does not accept uploaded Ghana Card copies.
          Financial and regulatory checks may still be required before withdrawals are enabled.
        </p>
        <VerificationBadge item={tier2}/>
        {paymentIdentityVerified ? (
          <Link href="/selling/payments" className="mt-4 inline-block text-sm font-semibold text-brand-700 underline">
            Continue to payments
          </Link>
        ) : (
          <div className="mt-4 space-y-3">
            {!detailsSubmitted && <p className="text-sm">Complete your seller details first.</p>}
            {detailsSubmitted && !paymentsAvailable && <p className="text-sm text-amber-800">Secure identity checks are not available yet.</p>}
            {detailsSubmitted && paymentsAvailable && tier2?.status !== "review" && (
              <>
                <label className="flex items-start gap-3 text-sm">
                  <input type="checkbox" checked={biometricConsent} onChange={e=>setBiometricConsent(e.target.checked)} className="mt-1"/>
                  <span>I consent to secure identity and biometric processing by Didit according to our <Link href="/privacy" className="underline">Privacy Policy</Link>.</span>
                </label>
                <Button type="button" disabled={!biometricConsent || start.isPending} onClick={()=>start.mutate()}>
                  {start.isPending && <Loader2 className="size-4 animate-spin"/>}
                  {tier2?.verificationUrl ? "Continue secure verification" : "Verify my identity"}
                </Button>
              </>
            )}
            {tier2 && (
              <Button type="button" variant="outline" disabled={refresh.isPending} onClick={()=>refresh.mutate(tier2.id)}>
                Refresh status
              </Button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
