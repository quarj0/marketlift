"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Landmark, Smartphone, CheckCircle2, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { userFacingError } from "@/lib/api-error-messages";
import { commerceService, type SellerPaymentAccount, type SellerWallet } from "@/services/commerce.service";
import { useMarket } from "@/providers/market-provider";

export function GhanaSellerPayments({
  account, wallet,
}: {
  account: SellerPaymentAccount | null;
  wallet: SellerWallet | null;
}) {
  const { formatMoney } = useMarket();
  const queryClient = useQueryClient();
  const [method, setMethod] = useState<"mobile_money" | "bank_account">("mobile_money");
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [editing, setEditing] = useState(false);
  const [confirmation, setConfirmation] = useState("");

  const active = account?.status === "active" && account?.payoutsEnabled === true;
  const institutions = useQuery({
    queryKey: ["ghana-payout-institutions", method],
    queryFn: () => commerceService.getGhanaPayoutInstitutions(method),
    enabled: !active || editing,
    staleTime: 15 * 60_000,
  });
  const activate = useMutation({
    mutationFn: () => commerceService.activateSellerPayments(
      { account_number: accountNumber.trim(), bank_code: bankCode },
      method,
    ),
    onSuccess: async () => {
      setAccountNumber("");
      setBankCode("");
      setEditing(false);
      setConfirmation("Payout destination saved.");
      await queryClient.invalidateQueries({ queryKey: ["seller-payment-account"] });
    },
  });
  const withdraw = useMutation({
    mutationFn: commerceService.withdrawSellerBalance,
    onSuccess: async () => {
      setConfirmation("Payout requested. Funds remain processing until Paystack confirms the transfer.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["seller-wallet"] }),
        queryClient.invalidateQueries({ queryKey: ["seller-orders"] }),
      ]);
    },
  });

  return (
    <section className="space-y-4">
      <header className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="text-lg font-semibold text-slate-900">Marketlift Payments</h2>
        <p className="mt-1 text-sm text-slate-600">
          Receive protected listing payments in Ghana cedis through Paystack.
          Set up a Ghanaian bank or Mobile Money destination after your identity is verified.
        </p>
        {active && (
          <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-emerald-700">
            <CheckCircle2 className="size-4" aria-hidden="true" />
            Payout destination ready · {account?.payoutDestinationMasked || "Connected"}
          </p>
        )}
      </header>

      {(activate.isError || withdraw.isError || institutions.isError) && (
        <p role="alert" className="rounded-lg border border-red-200 bg-white p-3 text-sm text-red-700">
          {userFacingError(activate.error ?? withdraw.error ?? institutions.error, "en-GH",
            "Could not complete the payment request. Please try again.")}
        </p>
      )}
      {confirmation && <p role="status" className="rounded-lg border border-emerald-200 bg-white px-4 py-3 text-sm text-emerald-800">{confirmation}</p>}

      {(!active || editing) && (
        <form
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
          onSubmit={(e) => { e.preventDefault(); setConfirmation(""); activate.mutate(); }}
        >
          <h3 className="text-sm font-semibold text-slate-900">
            {active ? "Change payout destination" : "Set up payout destination"}
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => { setMethod("mobile_money"); setBankCode(""); }}
              className={`flex min-h-11 items-center justify-center gap-2 rounded-lg border px-2 py-2 text-sm font-semibold ${method === "mobile_money" ? "border-brand-600 text-brand-700" : "border-slate-200"}`}>
              <Smartphone className="size-4" /> Mobile Money
            </button>
            <button type="button" onClick={() => { setMethod("bank_account"); setBankCode(""); }}
              className={`flex min-h-11 items-center justify-center gap-2 rounded-lg border px-2 py-2 text-sm font-semibold ${method === "bank_account" ? "border-brand-600 text-brand-700" : "border-slate-200"}`}>
              <Landmark className="size-4" /> Bank account
            </button>
          </div>
          <label className="block text-sm font-medium text-slate-700">
            {method === "mobile_money" ? "Mobile Money provider" : "Bank"}
            <select value={bankCode} onChange={(e) => setBankCode(e.target.value)}
              required disabled={institutions.isLoading || institutions.isError}
              className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
              <option value="">Select {method === "mobile_money" ? "provider" : "bank"}</option>
              {(institutions.data || []).map((bank) => (
                <option key={bank.code} value={bank.code}>{bank.name}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-slate-700">
            {method === "mobile_money" ? "Mobile Money number" : "Bank account number"}
            <Input
              type="text" inputMode="numeric" autoComplete="off"
              placeholder={method === "mobile_money" ? "024XXXXXXX" : "Account number"}
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, "").slice(0, 20))}
              minLength={9} maxLength={20} required
              className="mt-1"
            />
          </label>
          <p className="text-xs text-slate-600">
            Paystack verifies your payout destination. Marketlift stores a masked destination and recipient reference, not your full account number.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={activate.isPending || !bankCode || accountNumber.length < 9 || institutions.isLoading}>
              {activate.isPending && <Loader2 className="size-4 animate-spin" />}
              Save payout destination
            </Button>
            {editing && <Button type="button" variant="outline" onClick={() => setEditing(false)}>Cancel</Button>}
          </div>
        </form>
      )}

      {active && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {([
              ["Pending / protected", wallet?.pendingCents],
              ["Available", wallet?.availableCents],
              ["Transferring", wallet?.payoutRequestedCents],
              ["Transferred", wallet?.paidOutCents],
            ] as const).map(([label, amount]) => (
              <div key={label} className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-xs text-slate-600">{label}</p>
                <p className="mt-2 break-words text-lg font-semibold text-slate-900">
                  {formatMoney((amount || 0) / 100, "GHS")}
                </p>
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-sm text-slate-600">
              Available funds can be sent after delivery and the buyer-protection period.
              A transfer stays pending until Paystack confirms it.
            </p>
            <Button className="mt-4" disabled={!wallet?.availableCents || withdraw.isPending} onClick={() => withdraw.mutate()}>
              {withdraw.isPending && <Loader2 className="size-4 animate-spin" />}
              Withdraw available balance
            </Button>
            <button type="button" className="mt-3 block text-xs font-semibold text-brand-700 underline"
              onClick={() => { setEditing(true); setConfirmation(""); }}>
              Change payout destination
            </button>
          </div>
          <div className="flex flex-wrap gap-4 text-sm font-semibold text-brand-700">
            <Link href="/selling/orders">Manage received orders</Link>
            <Link href="/selling/online-sales">Configure online sales</Link>
          </div>
        </>
      )}
    </section>
  );
}
