import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Personal-data erasure requested",
  description: "Information about a Marketlift personal-data erasure request and retention review.",
  robots: { index: false, follow: false },
};

export default function AccountDeletionRequestedPage() {
  return (
    <main className="mx-auto flex min-h-[65dvh] max-w-xl flex-col justify-center px-5 py-16">
      <h1 className="text-2xl font-bold">Personal-data erasure request received</h1>
      <p className="mt-4 text-sm leading-7 text-slate-700">
        Your account access has been disabled and your public seller listings are no
        longer visible. Your explicit personal-data erasure request has been recorded for privacy and
        retention review. This is not a confirmation that transaction, support,
        conversation, verification, backup or payment-provider data have been erased.
      </p>
      <p className="mt-4 text-sm leading-7 text-slate-700">
        Records may have to be retained for legal obligations, open disputes or
        fraud prevention. Contact Marketlift support if you need information about
        your request or wish to exercise additional privacy rights.
      </p>
      <div className="mt-6 flex flex-wrap gap-4">
        <Link href="/help/report" className="font-semibold text-brand-700 underline">
          Contact support
        </Link>
        <Link href="/privacy" className="font-semibold text-brand-700 underline">
          Privacy policy
        </Link>
      </div>
    </main>
  );
}
