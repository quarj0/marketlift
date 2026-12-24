'use client';

import Link from 'next/link';
import { Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, Mail, RotateCw, Smartphone } from 'lucide-react';

import { AuthShell } from '@/components/auth/auth-shell';
import { AuthAlert } from '@/components/auth/auth-field';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useLocale } from '@/providers/locale-provider';
import { authService } from '@/services/auth.service';
import { safeAuthReturnTo } from '@/lib/auth-return-to';

const CODE_LENGTH = 6;
const RESEND_SECONDS = 30;
const PENDING_KEY = 'marketlift-pending-user';

const subscribeToHydration = () => () => {};
const clientReady = () => true;
const serverReady = () => false;
const readPending = () => sessionStorage.getItem(PENDING_KEY) ?? '';
const readPendingOnServer = () => '';

function maskEmail(email: string) {
  const [name, domain] = email.split('@');
  if (!name || !domain) return '';
  return `${name.slice(0, 1)}•••@${domain}`;
}

function maskPhone(phone: string) {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '';
  return `•••• ${digits.slice(-4)}`;
}

function Verify() {
  const params = useSearchParams();
  const { t } = useLocale();
  const hydrated = useSyncExternalStore(subscribeToHydration, clientReady, serverReady);
  const rawPending = useSyncExternalStore(subscribeToHydration, readPending, readPendingOnServer);
  const isGoogle = params.get('google') === '1';
  const returnTo = params.get('returnTo');
  const channel = params.get('channel') === 'phone' ? 'phone' : 'email';
  const channelLabel = t(`auth.channel.${channel}`);
  const alternateChannel = channel === 'email' ? 'phone' : 'email';
  const alternateChannelLabel = t(`auth.channel.${alternateChannel}`);
  const ChannelIcon = channel === 'email' ? Mail : Smartphone;

  const destination = useMemo(() => {
    if (!rawPending) return '';
    try {
      const pending = JSON.parse(rawPending) as { email?: string; phone?: string };
      return channel === 'email'
        ? maskEmail(pending.email ?? '')
        : maskPhone(pending.phone ?? '');
    } catch {
      return '';
    }
  }, [rawPending, channel]);

  const [digits, setDigits] = useState<string[]>(() => Array(CODE_LENGTH).fill(''));
  const [error, setError] = useState('');
  const [seconds, setSeconds] = useState(RESEND_SECONDS);
  const [working, setWorking] = useState(false);
  const [resending, setResending] = useState(false);
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const submitting = useRef(false);

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = window.setTimeout(() => setSeconds((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds]);

  useEffect(() => {
    if (error && !working) refs.current[0]?.focus();
  }, [error, working]);

  const code = digits.join('');
  const complete = code.length === CODE_LENGTH;

  function fill(startIndex: number, value: string) {
    const incoming = value.replace(/\D/g, '').slice(0, CODE_LENGTH - startIndex);
    if (!incoming) return;
    const next = [...digits];
    incoming.split('').forEach((digit, offset) => {
      next[startIndex + offset] = digit;
    });
    setDigits(next);
    setError('');
    const focusIndex = Math.min(startIndex + incoming.length, CODE_LENGTH - 1);
    refs.current[focusIndex]?.focus();
    if (next.every(Boolean)) void verify(next.join(''));
  }

  function clearDigit(index: number) {
    setDigits((current) => current.map((item, itemIndex) => (itemIndex === index ? '' : item)));
  }

  async function verify(value: string) {
    if (submitting.current) return;
    submitting.current = true;
    setWorking(true);
    setError('');
    try {
      const pending = isGoogle
        ? await authService.googlePending()
        : JSON.parse(sessionStorage.getItem(PENDING_KEY) || '{}');
      const result = await authService.verifyOtp(value, pending);
      if (!result.success) {
        failVerification();
        return;
      }
      sessionStorage.removeItem(PENDING_KEY);
      // A new document load refreshes session state and avoids an RSC flight
      // response that may be stale or truncated across a Worker deployment.
      window.location.replace(safeAuthReturnTo(returnTo));
    } catch {
      failVerification();
    } finally {
      submitting.current = false;
      setWorking(false);
    }
  }

  function failVerification() {
    setError(t('auth.verify.invalid'));
    setDigits(Array(CODE_LENGTH).fill(''));
  }

  async function resend() {
    setResending(true);
    setError('');
    try {
      const pending = isGoogle
        ? await authService.googlePending()
        : (JSON.parse(sessionStorage.getItem(PENDING_KEY) || '{}') as { id?: string });
      await authService.resendOtp(pending.id);
      setSeconds(RESEND_SECONDS);
      setDigits(Array(CODE_LENGTH).fill(''));
      refs.current[0]?.focus();
    } catch {
      setError(t('auth.verify.invalid'));
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthShell
      title={t('auth.verify.title', { channel: channelLabel })}
      subtitle={t('auth.verify.subtitle', { channel: channelLabel })}
    >
      <div className="flex items-center gap-3 rounded-xl bg-brand-50 p-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-white text-brand-700 shadow-sm">
          <ChannelIcon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">
            {channelLabel}
          </p>
          <p className="truncate text-sm font-semibold text-slate-900">
            {destination || t('auth.verify.sentGeneric')}
          </p>
        </div>
      </div>

      <form
        className="mt-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (complete) void verify(code);
        }}
      >
        <div
          className="flex justify-between gap-1.5 min-[380px]:gap-2 sm:gap-3"
          role="group"
          aria-label={t('auth.verify.codeGroup')}
        >
          {digits.map((digit, index) => (
            <input
              key={index}
              ref={(element) => {
                refs.current[index] = element;
              }}
              aria-label={t('auth.verify.digit', { number: index + 1 })}
              aria-invalid={error ? true : undefined}
              value={digit}
              disabled={!hydrated || working}
              onChange={(event) => {
                const value = event.target.value.replace(/\D/g, '');
                if (!value) return clearDigit(index);
                fill(index, value.length > 1 ? value : value.slice(-1));
              }}
              onPaste={(event) => {
                event.preventDefault();
                fill(0, event.clipboardData.getData('text'));
              }}
              onFocus={(event) => event.target.select()}
              onKeyDown={(event) => {
                if (event.key === 'Backspace' && !digits[index] && index > 0) {
                  refs.current[index - 1]?.focus();
                }
                if (event.key === 'ArrowLeft' && index > 0) {
                  event.preventDefault();
                  refs.current[index - 1]?.focus();
                }
                if (event.key === 'ArrowRight' && index < CODE_LENGTH - 1) {
                  event.preventDefault();
                  refs.current[index + 1]?.focus();
                }
              }}
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete={index === 0 ? 'one-time-code' : 'off'}
              maxLength={index === 0 ? CODE_LENGTH : 1}
              className={cn(
                'h-12 min-w-0 flex-1 rounded-xl border bg-white text-center font-display text-xl font-extrabold text-slate-950 outline-none transition',
                'focus:border-brand-600 focus:ring-4 focus:ring-brand-100 disabled:bg-slate-50 disabled:text-slate-400',
                'min-[380px]:h-14 min-[380px]:text-2xl sm:h-16',
                digit ? 'border-brand-300 bg-brand-50/50' : 'border-slate-300',
                error && 'border-rose-400 bg-rose-50/50 focus:border-rose-500 focus:ring-rose-100',
              )}
            />
          ))}
        </div>

        <div className="mt-4 min-h-0" aria-live="polite">
          {error ? <AuthAlert>{error}</AuthAlert> : null}
        </div>

        <Button
          type="submit"
          className="mt-4 w-full"
          size="lg"
          disabled={!complete}
          loading={working}
          loadingText={t('auth.verify.verifying')}
        >
          {t('auth.verify.account')}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </form>

      <div className="mt-6 flex flex-col items-center gap-1 border-t border-slate-200 pt-5 text-center">
        <p className="text-sm text-slate-600">{t('auth.verify.noCode')}</p>
        <Button
          type="button"
          variant="ghost"
          className="min-h-11 text-brand-700"
          disabled={seconds > 0}
          loading={resending}
          loadingText={t('auth.verify.resending')}
          onClick={resend}
        >
          <RotateCw className="size-4" aria-hidden="true" />
          {seconds > 0 ? t('auth.verify.resendIn', { seconds }) : t('auth.verify.resend')}
        </Button>

        {!isGoogle ? (
          <p className="mt-1 text-sm text-slate-600">
            {t('auth.verify.prefer')}{' '}
            <Link
              href={`/verify?channel=${alternateChannel}${returnTo ? `&returnTo=${encodeURIComponent(returnTo)}` : ''}`}
              className="inline-flex min-h-11 items-center font-semibold text-brand-700 underline-offset-4 hover:underline"
            >
              {t('auth.verify.by', { channel: alternateChannelLabel })}
            </Link>
          </p>
        ) : null}
      </div>
    </AuthShell>
  );
}

export default function VerifyPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-slate-50" />}>
      <Verify />
    </Suspense>
  );
}
