import { MarketplaceShell } from "@/components/layout/marketplace-shell";
import { T } from "@/components/i18n/t";
import { SellingSidebar } from "@/components/selling/selling-sidebar";
import { VerificationClient } from "@/components/verification/verification-client";

export default function VerificationPage() {
  return (
    <MarketplaceShell>
      <main className="mx-auto max-w-7xl px-4 py-5 pb-28 sm:px-6 sm:py-8 lg:px-8 lg:pb-10">
        <div className="mb-5 sm:mb-7">
          <p className="text-xs font-black uppercase tracking-[.14em] text-brand-700">
            <T id="selling.eyebrow" />
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-balance sm:text-3xl">
            <T id="selling.verification.title" />
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-600 text-pretty sm:text-base">
            <T id="selling.verification.body" />
          </p>
        </div>
        <div className="grid min-w-0 gap-4 sm:gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
          <SellingSidebar />
          <div className="min-w-0 max-w-3xl">
            <VerificationClient />
          </div>
        </div>
      </main>
    </MarketplaceShell>
  );
}
