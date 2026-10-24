'use client';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ShieldCheck, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { paymentService } from '@/services/payment.service';
import { securePaymentUrl } from '@/components/payments/seller-payment-instructions';
import { userFacingError } from '@/lib/api-error-messages';
import { EmptyState, InlineError, PageLoading } from '@/components/feedback/async-states';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/providers/locale-provider';
import { useMarket } from '@/providers/market-provider';
import { useAuth } from '@/providers/auth-provider';
import type { BillingCycle } from '@/types';

export function PlanClient() {
  const { t, tr, locale } = useLocale();
  const pt = locale === 'pt-BR';
  const { user } = useAuth();
  const client = useQueryClient();
  const { market, enabledMarkets, formatMoney } = useMarket();
  const sellerCountry = user?.countryCode || market.code;
  const sellerMarket = enabledMarkets.find((item) => item.code === sellerCountry) || market;
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const plans = useQuery({ queryKey: ['seller-plans', sellerCountry], queryFn: () => paymentService.getPlans(sellerCountry) });
  const current = useQuery({ queryKey: ['seller-subscription', user?.id], queryFn: paymentService.getSubscription });
  const invalidate = async () => {
    setConfirmCancel(false);
    await Promise.all([
      client.invalidateQueries({ queryKey: ['seller-subscription'] }),
      client.invalidateQueries({ queryKey: ['selling-dashboard'] }),
    ]);
  };
  const portal = useMutation({
    mutationFn: paymentService.billingPortal,
    onSuccess: (url) => {
      const safe = securePaymentUrl(url);
      if (!safe || new URL(safe).hostname !== 'billing.stripe.com') throw new Error('Stripe billing portal is unavailable.');
      window.location.assign(safe);
    },
  });
  const cancel = useMutation({ mutationFn: paymentService.cancelSubscription, onSuccess: invalidate });
  const resume = useMutation({ mutationFn: paymentService.resumeSubscription, onSuccess: invalidate });
  if (plans.isLoading || current.isLoading) return <PageLoading label={t('payments.plan.loading')} />;
  if (plans.isError || current.isError) return <InlineError title={t('payments.plan.error')} description={t('payments.plan.errorBody')} onRetry={() => { void plans.refetch(); void current.refetch(); }} />;
  if (!plans.data?.length) return <EmptyState title={t('payments.plan.empty')} description={pt ? 'Nenhum plano disponível para este país.' : 'No plans are available for this country.'} />;
  const subscription = current.data;
  const endDate = subscription?.currentPeriodEnd ? new Date(subscription.currentPeriodEnd).toLocaleDateString(locale, { timeZone: 'UTC' }) : null;
  const error = cancel.error || resume.error || portal.error;
  const currentName = plans.data.find((plan) => plan.id === subscription?.planId)?.name || subscription?.planId || 'Free';

  return <div className="min-w-0 space-y-5 sm:space-y-6">
    <section className="rounded-2xl border bg-white p-5 shadow-sm">
      <h2 className="font-black">{pt ? 'Seu plano' : 'Your plan'}: {tr(currentName)}</h2>
      {subscription?.subscriptionId && <>
        <p className="mt-2 text-sm">{subscription.cycle === 'yearly' ? t('payments.plan.yearly') : t('payments.plan.monthly')}{endDate && <> · {pt ? 'Acesso pago até' : 'Paid access until'} {endDate}</>}</p>
        {subscription.autoRenew && !subscription.cancelAtPeriodEnd && <p className="mt-2 text-sm">{pt ? 'Renovação automática no cartão. Você pode cancelar antes da próxima cobrança.' : 'Automatically renews by card. You can cancel before the next charge.'}</p>}
        {subscription.providerStatus === 'past_due' && <p role="alert" className="mt-3 text-sm text-amber-800">{pt ? 'A renovação falhou. Atualize seu pagamento no Stripe para restaurar o plano.' : 'Renewal payment failed. Update your payment in Stripe to restore your plan.'}</p>}
        {subscription.autoRenew && <Button className="mt-3" variant="outline" disabled={portal.isPending} onClick={() => portal.mutate({})}>{pt ? 'Gerenciar cobrança e cartão' : 'Manage billing and card'}</Button>}
        <p className="mt-2 text-sm">{pt ? 'Créditos de promoção restantes' : 'Promotion credits remaining'}: {subscription.promotionCreditsRemaining}</p>
        {subscription.cancelAtPeriodEnd ? <div className="mt-4 space-y-3"><p role="status" className="text-sm text-amber-800">{pt ? `Mudança para Free agendada${endDate ? ` para ${endDate}` : ''}. Seus benefícios continuam até o fim do período pago.` : `Switch to Free scheduled${endDate ? ` for ${endDate}` : ''}. Your benefits continue through the paid period.`}</p><Button variant="outline" onClick={() => resume.mutate()} disabled={resume.isPending}>{pt ? 'Manter plano' : 'Keep plan'}</Button></div> : <Button className="mt-4" variant="outline" onClick={() => setConfirmCancel(true)}>{pt ? 'Mudar para Free' : 'Switch to Free'}</Button>}
      </>}
      {confirmCancel && <div className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4"><p className="text-sm">{pt ? 'Confirmar a mudança para Free ao fim do período pago? Anúncios existentes não serão excluídos; novos anúncios seguirão o limite do Free.' : 'Switch to Free at the end of your paid period? Existing listings will not be deleted; new listings will follow Free limits.'}</p><div className="flex flex-wrap gap-2"><Button onClick={() => cancel.mutate()} disabled={cancel.isPending}>{pt ? 'Confirmar mudança' : 'Confirm switch'}</Button><Button variant="outline" onClick={() => setConfirmCancel(false)} disabled={cancel.isPending}>{pt ? 'Voltar' : 'Go back'}</Button></div></div>}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{userFacingError(error, locale, pt ? 'Não foi possível atualizar seu plano.' : 'Your plan could not be updated.')}</p>}
    </section>
    <div className="flex flex-col gap-4 rounded-2xl border bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div><div className="flex items-center gap-2"><ShieldCheck className="size-5 text-brand-700" aria-hidden="true" /><h2 className="font-black">{t('payments.plan.heading')}</h2></div><p className="mt-1 text-sm leading-6 text-slate-500">{sellerMarket.countryName} · {sellerMarket.currency}</p></div>
      <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1" aria-label={t('payments.plan.billing')}>
        <button type="button" aria-pressed={cycle === 'monthly'} onClick={() => setCycle('monthly')} className={`min-h-11 rounded-lg px-4 py-2 text-sm font-bold ${cycle === 'monthly' ? 'bg-white shadow-sm' : 'text-slate-600'}`}>{t('payments.plan.monthly')}</button>
        <button type="button" aria-pressed={cycle === 'yearly'} onClick={() => setCycle('yearly')} className={`min-h-11 rounded-lg px-4 py-2 text-sm font-bold ${cycle === 'yearly' ? 'bg-white shadow-sm' : 'text-slate-600'}`}>{t('payments.plan.yearly')}</button>
      </div>
    </div>
    {!sellerMarket.paymentsEnabled && <p role="status" className="rounded-xl bg-amber-50 p-4 text-sm">{pt ? 'Novas assinaturas estão temporariamente indisponíveis. Você ainda pode gerenciar uma assinatura existente.' : 'New subscriptions are temporarily unavailable. You can still manage an existing subscription.'}</p>}
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {plans.data.map((plan) => {
        const active = subscription?.planId === plan.id;
        const price = cycle === 'monthly' ? plan.monthlyPrice : plan.yearlyPrice;
        const currency = plan.currency || sellerMarket.currency;
        const planName = tr(plan.name);
        return <article key={plan.id} className={`relative flex min-h-[420px] flex-col rounded-3xl border bg-white p-5 shadow-sm sm:p-6 ${plan.recommended ? 'border-brand-300 ring-2 ring-brand-100' : ''}`}>
          {plan.recommended && <span className="absolute right-4 top-4 rounded-full bg-brand-700 px-3 py-1 text-xs font-black text-white">{t('payments.plan.popular')}</span>}
          <p className="text-sm font-bold text-slate-500">{planName}</p>
          <div className="mt-3"><span className="text-3xl font-black">{formatMoney(price, currency)}</span>{price > 0 && <span className="text-sm text-slate-500">{cycle === 'monthly' ? t('payments.plan.perMonth') : t('payments.plan.perYear')}</span>}</div>
          <p className="mt-3 text-sm font-semibold text-slate-700">{t('payments.plan.activeLimit', { count: plan.listingLimit, plus: plan.id === 'business' ? '+' : '' })}</p>
          <div className="my-5 border-t" />
          <ul className="space-y-3 text-sm">{plan.features.map((feature) => <li key={feature} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden="true" /><span>{tr(feature)}</span></li>)}</ul>
          <div className="mt-auto space-y-3 pt-6">
            {active && <p className="text-sm font-bold text-brand-700">{t('payments.plan.current')}</p>}
            {plan.id === 'free' ? <Button className="w-full" variant="outline" disabled={active || subscription?.cancelAtPeriodEnd} onClick={() => setConfirmCancel(true)}>{subscription?.cancelAtPeriodEnd ? (pt ? 'Mudança agendada' : 'Switch scheduled') : t('payments.plan.downgrade')}</Button> : subscription?.autoRenew ? <Button className="w-full" disabled={portal.isPending} onClick={() => portal.mutate(active && subscription.cycle === cycle ? {} : { planId: plan.id, billingCycle: cycle })}>{active && subscription.cycle === cycle ? (pt ? 'Gerenciar assinatura' : 'Manage subscription') : (pt ? 'Alterar plano no Stripe' : 'Change plan in Stripe')}</Button> : !sellerMarket.paymentsEnabled ? <Button className="w-full" disabled>{pt ? 'Indisponível no momento' : 'Currently unavailable'}</Button> : <Button className="w-full" asChild><Link href={`/selling/checkout?plan=${encodeURIComponent(plan.id)}&cycle=${cycle}`}><Sparkles className="size-4" />{active ? (pt ? 'Ativar renovação automática' : 'Enable automatic renewal') : t('payments.plan.choose', { name: planName })}</Link></Button>}
          </div>
        </article>;
      })}
    </div>
    <BillingHistory />
  </div>;
}

function BillingHistory() {
  const { user } = useAuth();
  const { locale } = useLocale();
  const { formatMoney } = useMarket();
  const pt = locale === 'pt-BR';
  const query = useQuery({ queryKey: ['seller-billing-history', user?.id], queryFn: paymentService.getPayments });
  const refresh = useMutation({ mutationFn: paymentService.refreshPayment, onSuccess: () => query.refetch() });
  const cancelPending = useMutation({ mutationFn: paymentService.cancelPendingPlanPayment, onSuccess: () => query.refetch() });
  const payments = query.data?.filter((payment) => payment.purpose === 'subscription') || [];
  const labels: Record<string, string> = pt ? { pending: 'Pendente', paid: 'Pago', failed: 'Falhou', cancelled: 'Cancelado', refunded: 'Reembolsado' } : { pending: 'Pending', paid: 'Paid', failed: 'Failed', cancelled: 'Cancelled', refunded: 'Refunded' };
  return <section className="rounded-2xl border bg-white p-5 shadow-sm"><h2 className="font-black">{pt ? 'Histórico de pagamentos do plano' : 'Plan payment history'}</h2>
    {query.isLoading && <p className="mt-3 text-sm">{pt ? 'Carregando...' : 'Loading...'}</p>}
    {query.isError && <Button variant="outline" className="mt-3" onClick={() => query.refetch()}>{pt ? 'Tentar novamente' : 'Try again'}</Button>}
    {!query.isLoading && !query.isError && !payments.length && <p className="mt-3 text-sm text-slate-500">{pt ? 'Nenhum pagamento de plano ainda.' : 'No plan payments yet.'}</p>}
    <ul className="mt-3 divide-y">{payments.map((payment) => <li className="flex flex-wrap items-center justify-between gap-3 py-4" key={payment.id}><div><p className="font-bold">{payment.reference} · {formatMoney(payment.amount, payment.currency)}</p><p className="mt-1 text-sm text-slate-500">{new Date(payment.createdAt).toLocaleDateString(locale)} · {labels[payment.status] || payment.status}</p></div>{payment.checkoutData?.invoice_url && securePaymentUrl(payment.checkoutData.invoice_url) && <a className="text-sm font-bold underline" href={securePaymentUrl(payment.checkoutData.invoice_url) || undefined} target="_blank" rel="noopener noreferrer">{pt ? 'Ver fatura' : 'View invoice'}</a>}{payment.status === 'pending' && <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={refresh.isPending} onClick={() => refresh.mutate(payment.id)}>{pt ? 'Verificar pagamento' : 'Check payment'}</Button>{payment.provider === 'stripe' && <Button variant="outline" disabled={cancelPending.isPending} onClick={() => cancelPending.mutate(payment.id)}>{pt ? 'Cancelar pagamento pendente' : 'Cancel pending checkout'}</Button>}{payment.planId && <Button asChild variant="outline"><Link href={`/selling/checkout?plan=${encodeURIComponent(payment.planId)}&cycle=${payment.billingCycle || 'monthly'}&payment=${encodeURIComponent(payment.id)}`}>{pt ? 'Continuar pagamento' : 'Continue payment'}</Link></Button>}</div>}</li>)}</ul>
    {(refresh.isError || cancelPending.isError) && <p role="alert" className="mt-3 text-sm text-red-700">{userFacingError(refresh.error || cancelPending.error, locale, pt ? 'Não foi possível verificar o pagamento.' : 'Payment could not be checked.')}</p>}
  </section>;
}
