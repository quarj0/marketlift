'use client';

import { useQuery } from '@tanstack/react-query';
import { userFacingError } from '@/lib/api-error-messages';
import { useRef, useState } from 'react';
import { availableSellerBillingMethods, securePaymentUrl, SellerPaymentInstructions } from '@/components/payments/seller-payment-instructions';
import { CheckCircle2, Rocket, X } from 'lucide-react';

import { paymentService } from '@/services/payment.service';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { useLocale } from '@/providers/locale-provider';
import { useMarket } from '@/providers/market-provider';
import { useAuth } from '@/providers/auth-provider';
import type { Payment, PaymentMethod } from '@/types';
import type { PromotionOption } from '@/types';

export function PromotionModal({
  listingId,
  listingTitle,
  onClose,
  onSuccess,
}: {
  listingId: string;
  listingTitle: string;
  onClose: () => void;
  onSuccess: (promotion: PromotionOption) => void;
}) {
  const { t, tr, locale } = useLocale();
  const { user } = useAuth();
  const { market, enabledMarkets, formatMoney } = useMarket();
  const sellerCountry = user?.countryCode || market.code;
  const sellerMarket = enabledMarkets.find((item) => item.code === sellerCountry) || market;
  const query = useQuery({
    queryKey: ['promotions', sellerCountry],
    queryFn: () => paymentService.getPromotions(sellerCountry),
  });
  const [selected, setSelected] = useState<PromotionOption>();
  const [paying, setPaying] = useState(false);
  const [done, setDone] = useState(false);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod | null>(null);
  const paymentAttemptKey = useRef<string | null>(null);
  const methods = availableSellerBillingMethods(sellerMarket.paymentProvider, sellerMarket.paymentMethods);
  const method = selectedMethod && methods.includes(selectedMethod) ? selectedMethod : methods[0];

  async function buy() {
    if (!selected || !method || paying || payment?.status === 'pending') return;
    setError('');
    setPaying(true);
    try {
      paymentAttemptKey.current ||= crypto.randomUUID();
      const created = await paymentService.createPromotionPayment({
        listingId,
        promotionId: selected.id,
        method,
        idempotencyKey: paymentAttemptKey.current,
      });
      setPayment(created);
      if (created.status === 'paid') {
        setDone(true);
        onSuccess(selected);
      } else if (created.status === 'pending') {
        const url = securePaymentUrl(created.checkoutData?.authorization_url);
        if (url) window.location.assign(url);
      } else {
        setError(t('payments.checkout.failed'));
      }
    } catch (reason) {
      setError(userFacingError(reason, locale, t('payments.checkout.failed')));
    } finally {
      setPaying(false);
    }
  }

  async function checkPayment() {
    if (!payment || !selected || checking) return;
    setChecking(true);
    setError('');
    try {
      const refreshed = await paymentService.refreshPayment(payment.id);
      setPayment(refreshed);
      if (refreshed.status === 'paid') {
        setDone(true);
        onSuccess(selected);
      } else if (refreshed.status === 'failed' || refreshed.status === 'cancelled') {
        setError(t('payments.checkout.failed'));
      }
    } catch (reason) {
      setError(userFacingError(reason, locale, t('payments.checkout.failed')));
    } finally {
      setChecking(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="top-auto bottom-0 left-0 max-h-[92dvh] w-full max-w-none translate-x-0 translate-y-0 gap-0 overflow-y-auto rounded-b-none rounded-t-3xl p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-bold text-brand-700">
              {t('payments.promotion.title')}
            </p>
            <DialogTitle className="mt-1 truncate text-xl font-black">
              {listingTitle}
            </DialogTitle>
            <DialogDescription className="sr-only">
              {t('payments.promotion.notice')}
            </DialogDescription>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label={t('payments.promotion.close')}
          >
            <X className="size-5" aria-hidden="true" />
          </Button>
        </div>

        {done ? (
          <div className="py-12 text-center" role="status" aria-live="polite">
            <CheckCircle2
              className="mx-auto size-14 text-brand-600"
              aria-hidden="true"
            />
            <h3 className="mt-4 text-2xl font-black">
              {t('payments.promotion.success')}
            </h3>
            <p className="mt-2 text-slate-500">
              {t('payments.promotion.activeBody', {
                name: selected ? tr(selected.name) : '',
              })}
            </p>
            <Button className="mt-6" onClick={onClose}>
              {t('common.done')}
            </Button>
          </div>
        ) : (
          <>
            <div
              className="mt-6 grid gap-3 sm:grid-cols-2"
              role="group"
              aria-label={t('payments.promotion.title')}
            >
              {query.data?.map((promotion) => (
                <button
                  type="button"
                  key={promotion.id}
                  aria-pressed={selected?.id === promotion.id}
                  disabled={Boolean(payment?.status === 'pending') || paying}
                  onClick={() => { setSelected(promotion); setPayment(null); setError(''); paymentAttemptKey.current = null; }}
                  className={`min-h-28 rounded-2xl border p-4 text-left outline-none transition focus-visible:ring-2 focus-visible:ring-brand-500 ${
                    selected?.id === promotion.id
                      ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-100'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <strong>{tr(promotion.name)}</strong>
                    <Rocket className="size-4 text-brand-700" aria-hidden="true" />
                  </div>
                  <p className="mt-2 text-sm leading-5 text-slate-500">
                    {tr(promotion.description)}
                  </p>
                  <div className="mt-4 flex items-end justify-between gap-3">
                    <span className="text-xs font-bold text-slate-500">
                      {t('payments.promotion.days', {
                        count: promotion.durationDays,
                      })}
                    </span>
                    <span className="font-black">{formatMoney(promotion.price, promotion.currency || sellerMarket.currency)}</span>
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-6 text-xs leading-5 text-slate-600">
              {t('payments.promotion.notice')}
            </div>

            {!methods.length && (
              <p className="mt-4 text-sm text-amber-800" role="status">
                {sellerMarket.paymentProvider === 'mercado_pago'
                  ? (sellerMarket.paymentMethods.includes('card') || sellerMarket.paymentMethods.includes('boleto')
                    ? 'Complete Mercado Pago card/boleto integration before enabling those methods. Pix can be used when configured.'
                    : 'Pix is not configured for this market.')
                  : 'No supported payment method is configured for seller billing.'}
              </p>
            )}
            {methods.length > 1 && !payment && (
              <fieldset className="mt-4">
                <legend className="mb-2 text-sm font-semibold">{t('payments.checkout.title')}</legend>
                <div className="flex flex-wrap gap-2">
                  {methods.map((choice) => (
                    <button type="button" key={choice} aria-pressed={method === choice}
                      onClick={() => setSelectedMethod(choice)}
                      className={`rounded-lg border px-4 py-2 text-sm ${method === choice ? 'border-brand-600 font-semibold' : 'border-slate-200'}`}>
                      {choice.replaceAll('_', ' ')}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            {payment?.status === 'pending' && (
              <div className="mt-4 space-y-3">
                <SellerPaymentInstructions payment={payment} />
                <Button className="w-full" variant="outline" onClick={() => void checkPayment()} loading={checking}
                  loadingText={t('payments.checkout.confirming')}>
                  {t('payments.checkout.checkStatus')}
                </Button>
              </div>
            )}
            {error && <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{error}</p>}
            {!payment && (
              <Button className="mt-4 w-full" size="lg" disabled={!selected || !method || paying}
                loading={paying} loadingText={t('payments.promotion.processing')} onClick={() => void buy()}>
                {selected
                  ? t('payments.promotion.buy', {
                      name: tr(selected.name),
                      amount: formatMoney(selected.price, selected.currency || sellerMarket.currency),
                    })
                  : t('payments.promotion.choose')}
              </Button>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
