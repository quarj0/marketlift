import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Account closed",
  description: "Your Marketlift account is closed but may be recovered.",
  robots: { index: false, follow: false },
};

export default function AccountClosedPage() {
  return (
    <main className="mx-auto flex min-h-[65dvh] max-w-xl flex-col justify-center px-5 py-16">
      <h1 className="text-2xl font-bold">Your Marketlift account is closed</h1>
      <p className="mt-4 text-sm leading-7 text-slate-700">
        Your sign-in access has been disabled and your public listings are hidden.
        Your existing personal details, seller profile and account history have not
        been permanently deleted. There is no automatic account-data purge countdown.
        Retention remains subject to applicable privacy and financial recordkeeping laws.
      </p>
      <p className="mt-4 text-sm leading-7 text-slate-700">
        To reopen the same account, verify ownership of the original email address.
        Recovery does not automatically reactivate push notifications or subscriptions.
        If you want personal data erased instead, contact support for a separate
        privacy request and a review of records that must legally be retained.
      </p>
      <div className="mt-6 flex flex-wrap gap-4">
        <Link href="/recover-account" className="font-semibold text-brand-700 underline">
          Recover my account
        </Link>
        <Link href="/help/report" className="font-semibold text-brand-700 underline">
          Contact support for data erasure
        </Link>
      </div>
    </main>
  );
}
