'use client';

import Link from 'next/link';
import { ArrowRight, LogIn, Store, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/providers/locale-provider';
import { useMarket } from '@/providers/market-provider';
import { useAuth } from '@/providers/auth-provider';
import { MarketFeatureGate } from '@/components/feedback/market-feature-gate';
import { LegacyVerificationClient } from './legacy-verification-client';
import { GhanaVerificationClient } from './ghana-verification-client';
import { BrazilSellerVerification } from './brazil-seller-verification';
import { LoadingCards } from './verification-ui';

export function VerificationClient() {
  const { user, hydrated } = useAuth();
  const { market } = useMarket();
  const { locale } = useLocale();
  const pt = locale.startsWith('pt');
  if (!hydrated) return <LoadingCards />;
  if (!user) {
    return (
      <GateCard
        icon={LogIn}
        title={pt ? 'Entre para verificar sua identidade' : 'Sign in to verify your identity'}
        body={pt ? 'Use sua conta Marketlift para enviar seus dados e acompanhar o andamento da verificação.' : 'Use your Marketlift account to submit your details and follow your verification progress.'}
        href="/login?returnTo=/selling/verification"
        action={pt ? 'Entrar' : 'Sign in'}
      />
    );
  }
  if (!user.sellerProfile) {
    return (
      <GateCard
        icon={Store}
        title={pt ? 'Ative as vendas para iniciar a verificação' : 'Start selling to begin verification'}
        body={pt ? 'Crie seu perfil de vendedor primeiro. Depois, a verificação leva poucos minutos.' : 'Create your seller profile first. Verification then takes just a few minutes.'}
        href="/selling/start"
        action={pt ? 'Começar a vender' : 'Start selling'}
      />
    );
  }
  const sellerCountry = (user.countryCode || market.code).toUpperCase();
  if (sellerCountry === 'BR') return <BrazilSellerVerification />;
  if (sellerCountry === 'GH') return <MarketFeatureGate feature="verification"><GhanaVerificationClient /></MarketFeatureGate>;
  return <MarketFeatureGate feature="verification"><LegacyVerificationClient /></MarketFeatureGate>;
}

function GateCard({ icon: Icon, title, body, href, action }: { icon: LucideIcon; title: string; body: string; href: string; action: string }) {
  return (
    <section className="flex flex-col items-start gap-4 rounded-2xl border bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:p-7">
      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-black tracking-tight text-balance">{title}</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600 text-pretty">{body}</p>
      </div>
      <Button asChild size="lg" className="w-full sm:w-auto">
        <Link href={href}>
          {action}
          <ArrowRight aria-hidden="true" />
        </Link>
      </Button>
    </section>
  );
}
