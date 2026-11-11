'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { userFacingError } from '@/lib/api-error-messages';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { EmptyState, InlineError, PageLoading } from '@/components/feedback/async-states';
import { Banknote, CheckCircle2, CreditCard, ShieldCheck, Smartphone } from 'lucide-react';
import { paymentService } from '@/services/payment.service';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/providers/locale-provider';
import { useMarket } from '@/providers/market-provider';
import { useAuth } from '@/providers/auth-provider';
import type { Payment, PaymentMethod } from '@/types';
import { availableSellerBillingMethods, securePaymentUrl, SellerPaymentInstructions } from '@/components/payments/seller-payment-instructions';

const METHOD_META = {
  pix: ['Pix', Smartphone],
  card: ['Card', CreditCard],
  mobile_money: ['Mobile Money', Smartphone],
  bank_transfer: ['Bank transfer', Banknote],
  ussd: ['USSD', Smartphone],
  eft: ['EFT', Banknote],
} as const;

export function CheckoutClient() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t, tr, locale } = useLocale();
  const { user } = useAuth();
  const { market, enabledMarkets, formatMoney } = useMarket();
  const sellerCountry = user?.countryCode || market.code;
  const sellerMarket = enabledMarkets.find((item) => item.code === sellerCountry) || market;
  const allowedMethods = useMemo(
    () => sellerMarket.paymentsEnabled
      ? availableSellerBillingMethods(sellerMarket.paymentProvider, sellerMarket.paymentMethods)
        .filter((item): item is PaymentMethod => item in METHOD_META)
      : [],
    [sellerMarket.paymentsEnabled, sellerMarket.paymentProvider, sellerMarket.paymentMethods],
  );
  const plans = useQuery({
    queryKey: ['seller-plans', sellerCountry],
    queryFn: () => paymentService.getPlans(sellerCountry),
  });
  const plan = plans.data?.find((item) => item.id === searchParams.get('plan') && item.id !== 'free');
  const cycle = searchParams.get('cycle') === 'yearly' ? 'yearly' : 'monthly';
  const [renewalConsent, setRenewalConsent] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod | null>(null);
  const paymentAttemptKey = useRef<string | null>(null);
  const method = selectedMethod && allowedMethods.includes(selectedMethod)
    ? selectedMethod
    : allowedMethods[0];
  const [status, setStatus] = useState<'idle' | 'pending' | 'paid' | 'failed'>('idle');
  const [payment, setPayment] = useState<Payment | null>(null);
  const [failureReason, setFailureReason] = useState('');
  // Browser-only reference to a pending payment, never an access token or card data.
  const storageKey = user?.id && plan
    ? `marketlift:billing-pending:${user.id}:${plan.id}:${cycle}`
    : null;

  useEffect(() => {
    if (!storageKey || typeof window === 'undefined') return;
    const paymentId = searchParams.get('payment') || sessionStorage.getItem(storageKey);
    if (!paymentId) return;
    let active = true;
    void paymentService.refreshPayment(paymentId).then(async (recovered) => {
      if (!active) return;
      if (recovered.purpose !== 'subscription' || recovered.planId !== plan?.id || recovered.billingCycle !== cycle) {
        setFailureReason(locale === 'pt-BR' ? 'Este pagamento pertence a outro plano ou período.' : 'This payment belongs to another plan or billing period.');
        return;
      }
      setPayment(recovered);
      if (recovered.status === 'paid') {
        setStatus('paid');
        sessionStorage.removeItem(storageKey);
        await queryClient.invalidateQueries({ queryKey: ['seller-subscription'] });
      } else if (recovered.status !== 'pending') {
        sessionStorage.removeItem(storageKey);
        paymentAttemptKey.current = null;
        setStatus('failed');
      }
    }).catch(() => { /* Pending reference remains available for a retry. */ });
    return () => { active = false; };
  }, [storageKey, queryClient, searchParams, plan?.id, cycle, locale]);
  const amount = plan ? (cycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice) : 0;
  const currency = plan?.currency || sellerMarket.currency;
  const stripePendingWithoutCheckout = sellerMarket.paymentProvider === 'stripe' &&
    payment?.status === 'pending' && !securePaymentUrl(payment.checkoutData?.authorization_url);


  async function pay() {
    if ((sellerMarket.paymentProvider === 'stripe' && !renewalConsent) || !plan || !method || !allowedMethods.length || status === 'pending' || payment?.status === 'pending') return;
    setFailureReason('');
    setStatus('pending');
    try {
      paymentAttemptKey.current ||= crypto.randomUUID();
      const created = await paymentService.createSubscriptionPayment({ planId: plan.id, billingCycle: cycle, autoRenewConsent: renewalConsent, method, idempotencyKey: paymentAttemptKey.current });
      setPayment(created);
      if (created.status === 'pending' && storageKey) sessionStorage.setItem(storageKey, created.id);
      if (created.status === 'paid') {
        if (storageKey) sessionStorage.removeItem(storageKey);
        await queryClient.invalidateQueries({ queryKey: ['seller-subscription'] });
        setStatus('paid');
        return;
      }
      const authorizationUrl = securePaymentUrl(created.checkoutData?.authorization_url);
      if (authorizationUrl) window.location.assign(authorizationUrl);
      if (created.status === 'failed' || created.status === 'cancelled') {
        if (storageKey) sessionStorage.removeItem(storageKey);
        paymentAttemptKey.current = null;
        setStatus('failed');
      } else {
        setStatus('idle');
      }
    } catch (reason) {
      setFailureReason(userFacingError(reason, locale, t('payments.checkout.failed')));
      setStatus('failed');
    }
  }

  async function retryPendingStripeCheckout() {
    if (!plan || !payment || payment.status !== 'pending' || sellerMarket.paymentProvider !== 'stripe' || status === 'pending') return;
    setFailureReason('');
    setStatus('pending');
    try {
      // An explicit seller action: the backend reuses this seller's existing
      // pending subscription attempt and its original Stripe idempotency key.
      paymentAttemptKey.current ||= crypto.randomUUID();
      const recovered = await paymentService.createSubscriptionPayment({
        planId: plan.id,
        billingCycle: cycle,
        method: payment.method,
        autoRenewConsent: true,
        idempotencyKey: paymentAttemptKey.current,
      });
      setPayment(recovered);
      if (recovered.status === 'paid') {
        if (storageKey) sessionStorage.removeItem(storageKey);
        await queryClient.invalidateQueries({ queryKey: ['seller-subscription'] });
        setStatus('paid');
        return;
      }
      const authorizationUrl = securePaymentUrl(recovered.checkoutData?.authorization_url);
      if (authorizationUrl) {
        if (storageKey) sessionStorage.setItem(storageKey, recovered.id);
        window.location.assign(authorizationUrl);
        return;
      }
      if (recovered.status === 'pending' && storageKey) sessionStorage.setItem(storageKey, recovered.id);
      setFailureReason(locale === 'pt-BR'
        ? 'O pagamento continua pendente. Verifique o status antes de tentar novamente.'
        : 'Payment is still pending. Check its status before retrying.');
      setStatus('idle');
    } catch (reason) {
      setFailureReason(userFacingError(reason, locale, t('payments.checkout.failed')));
      setStatus('failed');
    }
  }

  async function refreshPayment() {
    if (!payment) return;
    setStatus('pending');
    setFailureReason('');
    try {
      const refreshed = await paymentService.refreshPayment(payment.id);
      setPayment(refreshed);
      if (refreshed.status === 'paid') {
        if (storageKey) sessionStorage.removeItem(storageKey);
        await queryClient.invalidateQueries({ queryKey: ['seller-subscription'] });
        setStatus('paid');
      } else if (refreshed.status === 'failed' || refreshed.status === 'cancelled') {
        if (storageKey) sessionStorage.removeItem(storageKey);
        setStatus('failed');
      } else {
        setStatus('idle');
      }
    } catch (reason) {
      setFailureReason(userFacingError(reason, locale, t('payments.checkout.failed')));
      setStatus('failed');
    }
  }

  if (plans.isLoading) return <PageLoading label={t('payments.plan.loading')} />;
  if (plans.isError) return <InlineError title={t('payments.plan.error')} description={t('payments.plan.errorBody')} onRetry={() => plans.refetch()} />;
  if (!plan) return <EmptyState title={locale === 'pt-BR' ? 'Plano indisponível' : 'Plan unavailable'} description={locale === 'pt-BR' ? 'Escolha um plano pago disponível para continuar.' : 'Choose an available paid plan to continue.'} href="/selling/plan" action={locale === 'pt-BR' ? 'Ver planos' : 'View plans'} />;

  if (status === 'paid') {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border bg-white p-5 text-center shadow-sm">
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-brand-50 text-brand-700"><CheckCircle2 className="size-9" /></span>
        <h2 className="mt-5 text-2xl font-black">{t('payments.checkout.success')}</h2>
        <p className="mt-2 text-slate-500">{t('payments.checkout.successBody', { name: plan ? tr(plan.name) : '' })}</p>
        <Button className="mt-6" onClick={() => router.push('/selling')}>{t('payments.checkout.back')}</Button>
      </div>
    );
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
      <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-5">
        <div className="flex items-center gap-2"><ShieldCheck className="size-5 text-brand-600" /><h2 className="text-xl font-black">{t('payments.checkout.title')}</h2></div>
        <p className="mt-1 text-sm text-slate-500">{sellerMarket.countryName} · {sellerMarket.paymentProvider}</p>

        {!payment && (
          <div className="mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {allowedMethods.map((id) => {
              const [label, Icon] = METHOD_META[id];
              return (
                <button type="button" key={id} aria-pressed={method === id} onClick={() => setSelectedMethod(id)} className={`rounded-2xl border p-4 text-left ${method === id ? 'border-brand-500 bg-brand-50' : 'hover:bg-slate-50'}`}>
                  <Icon className="size-5" /><p className="mt-2 text-sm font-black">{label}</p>
                </button>
              );
            })}
          </div>
        )}

        {!allowedMethods.length && <p className="mt-6 text-sm font-medium text-slate-700" role="status">
          {`Payments are not configured for ${sellerMarket.countryName} yet.`}
        </p>}

        {payment?.status === 'pending' && (
          <div className="mt-6">
            <SellerPaymentInstructions payment={payment} />
          </div>
        )}

        {status === 'failed' && <p role="alert" className="mt-4 text-sm font-semibold text-red-700">{failureReason || t('payments.checkout.failed')}</p>}

        {!payment && sellerMarket.paymentProvider === 'stripe' && <label className="mt-5 flex items-start gap-2 text-sm"><input type="checkbox" checked={renewalConsent} onChange={(event) => setRenewalConsent(event.target.checked)} />{locale === 'pt-BR' ? 'Concordo com a renovação automática do plano pelo valor e período exibidos. Posso cancelar antes da próxima cobrança.' : 'I agree to automatic renewal at the displayed price and billing interval. I can cancel before the next charge.'}</label>}

        {!payment ? (
          <Button className="mt-6 w-full" size="lg" onClick={pay} disabled={status === 'pending' || !plan || !allowedMethods.length || (sellerMarket.paymentProvider === 'stripe' && !renewalConsent)}>
            {status === 'pending' ? t('payments.checkout.confirming') : t('payments.checkout.pay', { amount: formatMoney(amount, currency) })}
          </Button>
        ) : payment.status === 'pending' ? (
          <div className="mt-6 space-y-3">
            <Button className="w-full" size="lg" onClick={refreshPayment} disabled={status === 'pending'}>{t('payments.checkout.checkStatus')}</Button>
            {stripePendingWithoutCheckout && (
              <Button className="w-full" size="lg" variant="outline" onClick={retryPendingStripeCheckout} disabled={status === 'pending'}>
                {locale === 'pt-BR' ? 'Tentar novamente o checkout Stripe' : 'Retry Stripe checkout'}
              </Button>
            )}
          </div>
        ) : <Button className="mt-6 w-full" onClick={() => { setPayment(null); setStatus('idle'); setFailureReason(''); paymentAttemptKey.current = null; }}>{locale === 'pt-BR' ? 'Tentar novo pagamento' : 'Try a new payment'}</Button>}
      </section>

      <aside className="h-fit rounded-2xl border bg-white p-4 shadow-sm">
        <p className="text-sm font-bold text-slate-500">{t('payments.checkout.summary')}</p>
        <h3 className="mt-2 text-2xl font-black">{plan ? tr(plan.name) : t('payments.checkout.loading')}</h3>
        <p className="mt-1 text-sm text-slate-500">{t('payments.checkout.billing', { cycle: cycle === 'yearly' ? t('payments.plan.yearly') : t('payments.plan.monthly') })}</p>
        <div className="my-5 border-t" />
        <div className="flex justify-between text-sm"><span>{t('payments.checkout.plan')}</span><strong>{formatMoney(amount, currency)}</strong></div>
        <div className="mt-4 flex justify-between border-t pt-4 text-lg"><strong>{t('payments.checkout.total')}</strong><strong>{formatMoney(amount, currency)}</strong></div>
        <p className="mt-5 text-xs leading-5 text-slate-600">{sellerMarket.paymentProvider !== 'stripe' ? (locale === 'pt-BR' ? 'Pagamento único pelo período escolhido. Sem renovação automática.' : 'One payment for the selected period. No automatic renewal.') : locale === 'pt-BR' ? 'Assinatura com renovação automática no cartão pelo período escolhido. Você pode cancelar antes da próxima cobrança e manter o acesso até o fim do período pago.' : 'Your subscription renews automatically by card for the selected billing period. Cancel before the next charge and keep access through the end of the paid period.'}</p>
      </aside>
    </div>
  );
}
