'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, ShieldCheck } from 'lucide-react';
import { verificationService } from '@/services/verification.service';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { userFacingError } from '@/lib/api-error-messages';
import { useLocale } from '@/providers/locale-provider';
import { useMarket } from '@/providers/market-provider';
import { useAuth } from '@/providers/auth-provider';
import { MarketFeatureGate } from '@/components/feedback/market-feature-gate';
import { LegacyVerificationClient } from './legacy-verification-client';
import { GhanaVerificationClient } from './ghana-verification-client';
import type { VerificationSubmission } from '@/types';

export function VerificationClient() {
  const { user, hydrated } = useAuth();
  const { market } = useMarket();
  const { locale } = useLocale();
  const pt = locale.startsWith('pt');
  if (!hydrated) return <p role="status">{pt ? 'Carregando verificação…' : 'Loading verification…'}</p>;
  if (!user) return <section className="rounded-2xl border bg-white p-4"><Link href="/login?returnTo=/selling/verification" className="font-bold text-brand-700 underline">{pt ? 'Entre para verificar sua identidade' : 'Sign in to verify your identity'}</Link></section>;
  if (!user.sellerProfile) return <section className="rounded-2xl border bg-white p-4"><Link href="/selling/start" className="font-bold text-brand-700 underline">{pt ? 'Ative as vendas para iniciar a verificação' : 'Start selling to begin verification'}</Link></section>;
  const sellerCountry = (user.countryCode || market.code).toUpperCase();
  if (sellerCountry === 'BR') return <BrazilVerification />;
  if (sellerCountry === 'GH') return <MarketFeatureGate feature="verification"><GhanaVerificationClient /></MarketFeatureGate>;
  return <MarketFeatureGate feature="verification"><LegacyVerificationClient /></MarketFeatureGate>;
}

function BrazilVerification() {
  const { refreshSession } = useAuth();
  const { locale } = useLocale();
  const pt = locale === 'pt-BR';
  const text = (br: string, en: string) => pt ? br : en;
  const cache = useQueryClient();
  const query = useQuery({ queryKey: ['seller-verification-overview'], queryFn: verificationService.getOverview, refetchOnWindowFocus: true, staleTime: 0, refetchOnMount: 'always' });
  const [cpf, setCpf] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [detailsConsent, setDetailsConsent] = useState(false);
  const [faceConsent, setFaceConsent] = useState(false);
  const [handoffError, setHandoffError] = useState('');
  const reload = () => Promise.all([
    refreshSession(),
    cache.invalidateQueries({ queryKey: ['seller-verification-overview'] }),
    cache.invalidateQueries({ queryKey: ['seller-payment-account'] }),
    cache.invalidateQueries({ queryKey: ['seller-verification'] }),
  ]);
  const submit = useMutation({
    mutationFn: () => verificationService.submit({ identityNumber: cpf, identityType: 'cpf', countryCode: 'BR', firstName: firstName.trim(), lastName: lastName.trim(), birthDate, consent: detailsConsent }),
    onSuccess: async () => { setCpf(''); await reload(); },
  });
  const refresh = useMutation({ mutationFn: verificationService.refresh, onSuccess: reload });
  const start = useMutation({
    mutationFn: () => verificationService.startPayments(faceConsent),
    onSuccess: async (result) => {
      await reload();
      if (!result.verificationUrl) return;
      try {
        const url = new URL(result.verificationUrl);
        if (url.protocol !== 'https:' || url.hostname !== 'verify.didit.me' || url.username || url.password || (url.port && url.port !== '443')) throw new Error();
        window.location.assign(url.href);
      } catch {
        setHandoffError(text('Não foi possível abrir a verificação segura. Tente novamente.', 'The secure verification link could not be opened. Please try again.'));
      }
    },
  });
  const pendingId = query.data?.tier2?.status === 'pending' ? query.data.tier2.id : undefined;
  const { mutate: refreshPending } = refresh;
  useEffect(() => {
    if (!pendingId) return;
    const update = () => { if (document.visibilityState === 'visible') refreshPending(pendingId); };
    update(); // Callback parameters never approve anyone; retrieve the provider result.
    const timer = window.setInterval(update, 15_000);
    document.addEventListener('visibilitychange', update);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', update); };
  }, [pendingId, refreshPending]);

  if (query.isLoading) return <p role="status">{text('Carregando verificação…', 'Loading verification…')}</p>;
  if (query.isError || !query.data) return <div role="alert" className="rounded-2xl border bg-white p-4"><p>{userFacingError(query.error, locale)}</p><Button onClick={() => query.refetch()}>{text('Tentar novamente', 'Try again')}</Button></div>;
  const { tier1, tier2, detailsAvailable, paymentsAvailable, paymentIdentityVerified } = query.data;
  const verifiedDetails = tier1?.status === 'verified';
  const detailsOpen = tier1?.status === 'pending' || tier1?.status === 'review';
  const error = submit.error || start.error || refresh.error;
  return <div className="space-y-5">
    <p className="rounded-2xl border bg-white p-5 text-sm leading-6 text-slate-600">{text('A verificação de e-mail é separada da verificação de identidade. Para receber pagamentos, conclua os dois níveis abaixo e o cadastro de pagamentos.', 'Email verification is separate from identity verification. To receive payments, complete the two tiers below and payment onboarding.')}</p>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{userFacingError(error, locale)}</p>}
    {handoffError && <p role="alert" className="text-red-700">{handoffError}</p>}
    <section className="rounded-2xl border bg-white p-5 sm:p-7" aria-labelledby="details-heading">
      <BadgeCheck className="size-9 text-brand-600" aria-hidden="true" />
      <h2 id="details-heading" className="mt-3 text-xl font-black">{text('Nível 1 — Dados do vendedor', 'Tier 1 — Seller details')}</h2>
      <p className="mt-2 text-sm text-slate-600">{text('Confirme seu nome, data de nascimento e CPF para obter o selo de dados verificados. Não é necessário enviar documento ou selfie nesta etapa.', 'Confirm your name, date of birth and CPF for the seller details badge. No document upload or selfie is needed for this step.')}</p>
      <VerificationStatus value={tier1} pt={pt} />
      {verifiedDetails && <p className="mt-3 text-sm text-brand-700">{text('Dados verificados', 'Details verified')} · {tier1.identityMasked}</p>}
      {!verifiedDetails && !detailsOpen && detailsAvailable && <form className="mt-5 space-y-4" onSubmit={(event) => { event.preventDefault(); submit.mutate(); }}>
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <label className="min-w-0 text-sm font-bold">{text('Nome(s)', 'First name')}<Input className="mt-1" name="firstName" value={firstName} onChange={e => setFirstName(e.target.value)} maxLength={160} autoComplete="given-name" required pattern={'.*\\S.*'} /></label>
          <label className="min-w-0 text-sm font-bold">{text('Sobrenome(s)', 'Last name (surname)')}<Input className="mt-1" name="lastName" value={lastName} onChange={e => setLastName(e.target.value)} maxLength={160} autoComplete="family-name" required pattern={'.*\\S.*'} /></label>
        </div>
        <p className="text-xs text-slate-500">{text('Use os nomes e sobrenomes como registrados no CPF. Inclua todos os nomes adicionais no campo Nome(s) e todos os sobrenomes no campo Sobrenome(s).', 'Enter your names as registered with your CPF. Include all given and middle names in First name, and all family names in Last name (surname).')}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-bold">CPF<Input className="mt-1" value={cpf} onChange={e => setCpf(e.target.value)} inputMode="numeric" autoComplete="off" placeholder="000.000.000-00" maxLength={14} required /></label>
          <label className="text-sm font-bold">{text('Data de nascimento', 'Date of birth')}<Input className="mt-1" type="date" value={birthDate} onChange={e => setBirthDate(e.target.value)} autoComplete="bday" required /></label>
        </div>
        <p className="text-xs text-slate-500">{text('Disponível para maiores de 18 anos. Seu CPF completo e sua data de nascimento não ficam públicos.', 'Available to adults aged 18 or older. Your full CPF and date of birth are never public.')}</p>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={detailsConsent} onChange={e => setDetailsConsent(e.target.checked)} required /><span>{text('Autorizo o tratamento dos meus dados por um provedor terceirizado de verificação, conforme a ', 'I consent to my data being processed by a third-party verification provider as described in the ')}<Link href="/privacy" className="underline">{text('Política de Privacidade', 'Privacy Policy')}</Link>.</span></label>
        <Button type="submit" disabled={!detailsConsent || submit.isPending} loading={submit.isPending}>{text('Verificar meus dados', 'Verify my details')}</Button>
      </form>}
      {!detailsAvailable && !verifiedDetails && <p className="mt-4 text-sm text-amber-800">{text('A verificação está indisponível no momento. Tente novamente mais tarde ou fale com o suporte.', 'Verification is currently unavailable. Try again later or contact support.')}</p>}
    </section>
    <section className="rounded-2xl border bg-white p-5 sm:p-7" aria-labelledby="payment-identity-heading">
      <ShieldCheck className="size-9 text-brand-600" aria-hidden="true" />
      <h2 id="payment-identity-heading" className="mt-3 text-xl font-black">{text('Nível 2 — Identidade para pagamentos', 'Tier 2 — Identity for payments')}</h2>
      <p className="mt-2 text-sm text-slate-600">{text('Necessário para receber pagamentos de anúncios pelo Marketlift. Conclua a verificação segura de identidade, que pode incluir um documento aceito, uma selfie e prova de vida.', 'Required to receive listing payments through Marketlift. Complete the secure identity check, which may include an accepted identity document, a selfie and a liveness check.')}</p>
      <VerificationStatus value={tier2} pt={pt} />
      {paymentIdentityVerified ? <div className="mt-4"><p className="text-sm text-brand-700">{text('Identidade verificada. Conclua também a ativação de pagamentos e os requisitos da sua conta.', 'Identity verified. Complete payment activation and any remaining account requirements.')}</p><Link href="/selling/payments" className="mt-3 inline-block font-bold text-brand-700 underline">{text('Configurar pagamentos', 'Set up payments')}</Link></div> : <>
        {!verifiedDetails && <p className="mt-4 text-sm font-semibold">{text('Conclua o Nível 1 primeiro.', 'Complete Tier 1 first.')}</p>}
        {!paymentsAvailable && verifiedDetails && <p className="mt-4 text-sm text-amber-800">{text('A verificação de identidade para pagamentos está indisponível no momento. Tente novamente mais tarde ou fale com o suporte.', 'Payment identity verification is currently unavailable. Try again later or contact support.')}</p>}
        {verifiedDetails && paymentsAvailable && tier2?.status !== 'review' && <div className="mt-4 space-y-4">
          <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={faceConsent} onChange={e => setFaceConsent(e.target.checked)} /><span>{text('Autorizo o tratamento dos meus dados de identidade e biométricos por um provedor terceirizado de verificação, conforme a ', 'I consent to my identity and biometric data being processed by a third-party verification provider as described in the ')}<Link href="/privacy" className="underline">{text('Política de Privacidade', 'Privacy Policy')}</Link>.</span></label>
          <Button disabled={!faceConsent || start.isPending} loading={start.isPending} onClick={() => start.mutate()}>{tier2?.verificationUrl ? text('Continuar verificação segura', 'Continue secure verification') : text('Verificar minha identidade', 'Verify my identity')}</Button>
        </div>}
        {tier2 && tier2.status !== 'rejected' && <Button variant="outline" className="mt-3" disabled={refresh.isPending} onClick={() => refresh.mutate(tier2.id)}>{text('Atualizar situação', 'Refresh status')}</Button>}
      </>}
    </section>
    <p className="text-xs leading-5 text-slate-500">{text('A verificação confirma dados ou identidade; não garante a qualidade do anúncio nem elimina todos os riscos. Negocie com cuidado e mantenha conversas e pagamentos no Marketlift.', 'Verification confirms details or identity; it does not guarantee a listing or remove every risk. Trade carefully and keep conversations and payments on Marketlift.')}</p>
  </div>;
}

function VerificationStatus({ value, pt }: { value: VerificationSubmission | null; pt: boolean }) {
  if (!value) return null;
  const messages = {
    verified: pt ? 'Verificação aprovada.' : 'Verification approved.',
    pending: pt ? 'Verificação em andamento. Continue a etapa segura ou atualize a situação.' : 'Verification in progress. Continue the secure step or refresh its status.',
    review: pt ? 'Precisamos revisar sua verificação. Não envie outra solicitação enquanto aguarda. Se necessário, fale com o suporte.' : 'Your verification needs review. Please wait before submitting again, or contact support.',
    rejected: pt ? 'Não foi possível concluir a verificação. Confira os dados e tente novamente. Se o problema continuar, fale com o suporte.' : 'Verification could not be completed. Check your details and try again, or contact support.',
    not_verified: '',
  };
  return <p role="status" className={`mt-4 rounded-xl p-3 text-sm ${value.status === 'verified' ? 'bg-brand-50 text-brand-800' : 'bg-slate-50 text-slate-700'}`}>{messages[value.status]}</p>;
}
