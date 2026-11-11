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
  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmationDelayed, setConfirmationDelayed] = useState(false);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [failureReason, setFailureReason] = useState('');
  // Browser-only reference to a pending payment, never an access token or card data.
  const storageKey = user?.id && plan
    ? `marketlift:billing-pending:${user.id}:${plan.id}:${cycle}`
    : null;

  const confirmationId = searchParams.get('payment') || payment?.id;
  useEffect(() => {
    if (!storageKey) return;
    let paymentId = confirmationId;
    try { paymentId ||= sessionStorage.getItem(storageKey) || undefined; } catch { /* Storage is optional. */ }
    if (!paymentId) return;
    const id = paymentId;
    let active = true;
    let checking = false;
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = async () => {
      if (!active || checking || settled) return;
      checking = true;
      try {
        const confirmed = await paymentService.refreshPayment(id);
        if (!active) return;
        if (confirmed.purpose !== 'subscription' || confirmed.planId !== plan?.id || confirmed.billingCycle !== cycle) {
          settled = true;
          setFailureReason(locale === 'pt-BR' ? 'Este pagamento pertence a outro plano ou período.' : 'This payment belongs to another plan or billing period.');
          return;
        }
        setPayment(confirmed);
        setConfirmationDelayed(false);
        settled = confirmed.status !== 'pending';
        if (settled) {
          try { sessionStorage.removeItem(storageKey); } catch { /* Storage is optional. */ }
          if (confirmed.status === 'paid') {
            await Promise.all([
              queryClient.invalidateQueries({ queryKey: ['seller-subscription'] }),
              queryClient.invalidateQueries({ queryKey: ['seller-payments-history'] }),
              queryClient.invalidateQueries({ queryKey: ['seller-billing-history'] }),
            ]);
          }
        }
      } catch {
        // A failed status request cannot tell us whether Stripe charged the card.
        if (active) setConfirmationDelayed(true);
      } finally {
        checking = false;
        if (active && !settled) timer = setTimeout(check, 5_000);
      }
    };
    const onFocus = () => { clearTimeout(timer); void check(); };
    void check();
    window.addEventListener('focus', onFocus);
    return () => { active = false; clearTimeout(timer); window.removeEventListener('focus', onFocus); };
  }, [storageKey, queryClient, plan?.id, cycle, locale, confirmationId]);
  const amount = plan ? (cycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice) : 0;
  const currency = plan?.currency || sellerMarket.currency;

  async function pay() {
    if (submittingRef.current || payment || failureReason || !plan || !method || !allowedMethods.length ||
      (sellerMarket.paymentProvider === 'stripe' && !renewalConsent)) return;
    submittingRef.current = true;
    setSubmitting(true);
    setFailureReason('');
    try {
      paymentAttemptKey.current ||= crypto.randomUUID();
      const created = await paymentService.createSubscriptionPayment({
        planId: plan.id, billingCycle: cycle, autoRenewConsent: renewalConsent,
        method, idempotencyKey: paymentAttemptKey.current,
      });
      setPayment(created);
      if (storageKey) {
        try {
          if (created.status === 'pending') sessionStorage.setItem(storageKey, created.id);
          else sessionStorage.removeItem(storageKey);
        } catch { /* Confirmation still works without browser storage. */ }
      }
      if (created.status === 'paid') await queryClient.invalidateQueries({ queryKey: ['seller-subscription'] });
      const authorizationUrl = created.status === 'pending' ? securePaymentUrl(created.checkoutData?.authorization_url) : null;
      if (authorizationUrl) window.location.assign(authorizationUrl);
    } catch (reason) {
      setFailureReason(userFacingError(reason, locale, t('payments.checkout.failed')));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  if (plans.isLoading) return <PageLoading label={t('payments.plan.loading')} />;
  if (plans.isError) return <InlineError title={t('payments.plan.error')} description={t('payments.plan.errorBody')} onRetry={() => plans.refetch()} />;
  if (!plan) return <EmptyState title={locale === 'pt-BR' ? 'Plano indisponível' : 'Plan unavailable'} description={locale === 'pt-BR' ? 'Escolha um plano pago disponível para continuar.' : 'Choose an available paid plan to continue.'} href="/selling/plan" action={locale === 'pt-BR' ? 'Ver planos' : 'View plans'} />;

  if ((payment && payment.status !== 'pending') || (!payment && failureReason)) {
    const paid = payment?.status === 'paid';
    const pt = locale === 'pt-BR';
    const title = paid ? t('payments.checkout.success')
      : payment?.status === 'refunded' ? (pt ? 'Pagamento reembolsado' : 'Payment refunded')
      : payment?.status === 'cancelled' ? (pt ? 'Pagamento cancelado' : 'Payment cancelled')
      : payment?.status === 'failed' ? (pt ? 'Pagamento falhou' : 'Payment failed')
      : (pt ? 'Não foi possível confirmar o pagamento' : 'Payment could not be confirmed');
    return (
      <div role={paid ? 'status' : 'alert'} className="mx-auto max-w-xl rounded-2xl border bg-white p-5 text-center shadow-sm">
        {paid && <span className="mx-auto grid size-16 place-items-center rounded-full bg-brand-50 text-brand-700"><CheckCircle2 className="size-9" /></span>}
        <h2 className="mt-5 text-2xl font-black">{title}</h2>
        <p className="mt-2 text-slate-500">{paid ? t('payments.checkout.successBody', { name: tr(plan.name) }) : failureReason || (pt ? 'Consulte o histórico de pagamentos para acompanhar esta transação.' : 'You can view this transaction in your payment history.')}</p>
        <Button className="mt-6" onClick={() => router.push(paid ? '/selling' : '/selling/payments')}>{paid ? t('payments.checkout.back') : (pt ? 'Ver pagamentos' : 'View payments')}</Button>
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

        {confirmationDelayed && <p role="status" className="mt-4 text-sm text-amber-800">{locale === 'pt-BR' ? 'A confirmação está demorando. Esta página será atualizada automaticamente.' : 'Confirmation is taking longer than usual. This page will update automatically.'}</p>}

        {!payment && sellerMarket.paymentProvider === 'stripe' && <label className="mt-5 flex items-start gap-2 text-sm"><input type="checkbox" checked={renewalConsent} onChange={(event) => setRenewalConsent(event.target.checked)} />{locale === 'pt-BR' ? 'Concordo com a renovação automática do plano pelo valor e período exibidos. Posso cancelar antes da próxima cobrança.' : 'I agree to automatic renewal at the displayed price and billing interval. I can cancel before the next charge.'}</label>}

        {!payment && <Button className="mt-6 w-full" size="lg" onClick={() => void pay()} disabled={submitting || !allowedMethods.length || (sellerMarket.paymentProvider === 'stripe' && !renewalConsent)}>
          {submitting ? t('payments.checkout.confirming') : t('payments.checkout.pay', { amount: formatMoney(amount, currency) })}
        </Button>}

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
