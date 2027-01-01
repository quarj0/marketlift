'use client';

import Link from 'next/link';
import { userFacingError } from '@/lib/api-error-messages';
import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Store } from 'lucide-react';

import { AuthAlert, AuthField } from '@/components/auth/auth-field';
import { AuthShell } from '@/components/auth/auth-shell';
import { AuthTabs } from '@/components/auth/auth-tabs';
import { GoogleSignIn } from '@/components/auth/google-sign-in';
import { safeAuthReturnTo } from '@/lib/auth-return-to';
import { PasswordField } from '@/components/auth/password-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useLocale } from '@/providers/locale-provider';
import { useAuth } from '@/providers/auth-provider';

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { t, locale } = useLocale();
  const { login } = useAuth();
  const [error, setError] = useState('');

  const schema = useMemo(
    () =>
      z.object({
        emailOrPhone: z.string().min(5, t('auth.validation.identifier')),
        password: z.string().min(6, t('auth.validation.password6')),
      }),
    [t],
  );

  type FormData = z.infer<typeof schema>;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { emailOrPhone: '', password: '' },
  });

  async function onSubmit(data: FormData) {
    try {
      setError('');
      await login(data);
      router.replace(safeAuthReturnTo(params.get('returnTo')));
    } catch (reason) {
      setError(userFacingError(reason, locale, t('auth.login.failed')));
    }
  }

  return (
    <AuthShell
      title={t('auth.login.title')}
      subtitle={t('auth.login.subtitle')}
      tabs={<AuthTabs active="login" />}
    >
      <GoogleSignIn disabled={isSubmitting} />

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <AuthField
          id="login-identifier"
          label={t('auth.emailPhone')}
          error={errors.emailOrPhone?.message}
        >
          <Input
            id="login-identifier"
            {...register('emailOrPhone')}
            placeholder="you@example.com / +55…"
            autoComplete="username"
            aria-invalid={Boolean(errors.emailOrPhone)}
            aria-describedby={errors.emailOrPhone ? 'login-identifier-error' : undefined}
          />
        </AuthField>

        <AuthField
          id="login-password"
          label={t('auth.password')}
          error={errors.password?.message}
          action={
            <Link
              href="/forgot-password"
              className="text-sm font-semibold text-brand-700 hover:underline"
            >
              {t('auth.forgot')}
            </Link>
          }
        >
          <PasswordField
            id="login-password"
            {...register('password')}
            autoComplete="current-password"
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? 'login-password-error' : undefined}
          />
        </AuthField>

        {error && <AuthAlert>{error}</AuthAlert>}

        <Button
          type="submit"
          size="lg"
          className="w-full rounded-xl text-base font-semibold"
          loading={isSubmitting}
          loadingText={t('auth.login.signing')}
        >
          {t('access.signIn')}
          <ArrowRight className="size-4" />
        </Button>
      </form>

      <div className="mt-6 flex items-start gap-3 rounded-xl bg-brand-50 p-3 text-sm leading-6 text-brand-900">
        <Store className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden="true" />
        <p>{t('auth.login.noSwitchBody')}</p>
      </div>

      <div className="mt-6 flex flex-col items-center gap-2 border-t border-slate-200 pt-5 text-sm">
        <Link
          href="/recover-account"
          className="inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline"
        >
          {locale === 'pt-BR' ? 'Recuperar uma conta excluída' : 'Recover a closed account'}
        </Link>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center font-semibold text-slate-500 hover:text-brand-700 hover:underline"
        >
          {t('auth.login.guest')}
        </Link>
      </div>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-slate-50" />}>
      <LoginForm />
    </Suspense>
  );
}
