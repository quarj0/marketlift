import { MarketplaceShell } from '@/components/layout/marketplace-shell';
import { SellingSidebar } from '@/components/selling/selling-sidebar';
import { SellingDashboardClient } from '@/components/selling/selling-dashboard-client';
import { SellingPageHeader } from '@/components/selling/selling-page-header';

export const instant = false;

export default function SellingPage() {
  return (
    <MarketplaceShell>
      <main className="mx-auto max-w-7xl px-4 py-5 pb-28 sm:px-6 sm:py-8 lg:px-8 lg:pb-10">
        <SellingPageHeader />
        <div className="grid min-w-0 gap-4 sm:gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
          <SellingSidebar />
          <SellingDashboardClient />
        </div>
      </main>
    </MarketplaceShell>
  );
}
