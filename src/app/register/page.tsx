"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight } from "lucide-react";

import { AuthAlert, AuthField } from "@/components/auth/auth-field";
import { AuthShell } from "@/components/auth/auth-shell";
import { AuthTabs } from "@/components/auth/auth-tabs";
import { GoogleSignIn } from "@/components/auth/google-sign-in";
import { PasswordField } from "@/components/auth/password-field";
import { PasswordStrength } from "@/components/auth/password-strength";
import { PhoneInput } from "@/components/forms/phone-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLocale } from "@/providers/locale-provider";
import { useMarket } from "@/providers/market-provider";
import { authService } from "@/services/auth.service";
import { safeAuthReturnTo } from "@/lib/auth-return-to";

function RegisterForm() {
  const params = useSearchParams();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { t } = useLocale();
  const { market } = useMarket();

  const schema = useMemo(
    () =>
      z
        .object({
          fullName: z.string().min(3, t("auth.validation.fullName")),
          email: z.string().email(t("auth.validation.email")),
          phone: z.string().min(7, t("auth.validation.phone")),
          password: z.string().min(8, t("auth.validation.password8")),
          confirmPassword: z.string().min(8, t("auth.validation.confirm")),
          terms: z.literal(true, {
            error: t("auth.validation.terms"),
          }),
        })
        .refine((data) => data.password === data.confirmPassword, {
          path: ["confirmPassword"],
          message: t("auth.validation.mismatch"),
        }),
    [t],
  );

  type FormData = z.infer<typeof schema>;

  const {
    register,
    handleSubmit,
    control,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const passwordValue = watch("password") ?? "";

  async function submit(data: FormData) {
    setSubmitError(null);
    let result;
    try {
      result = await authService.register({
        ...data,
        countryCode: market.code,
      });
    } catch (error) {
      // A rejected registration request must stay on the form; don't leave
      // an uncaught promise that can replace the entire Next.js page.
      setSubmitError(error instanceof Error ? error.message : "Registration failed. Please try again.");
      return;
    }
    sessionStorage.setItem("marketlift-pending-user", JSON.stringify(result));
    const returnTo = params.get("returnTo");
    const query = new URLSearchParams({ channel: "email" });
    if (returnTo) query.set("returnTo", safeAuthReturnTo(returnTo));
    // A full document navigation avoids an interrupted/stale RSC transition
    // immediately after this session-changing request on Cloudflare vinext.
    window.location.assign(`/verify?${query.toString()}`);
  }

  return (
    <AuthShell
      size="lg"
      title={t("auth.register.title")}
      subtitle={t("auth.register.subtitle")}
      tabs={<AuthTabs active="register" />}
    >
      <GoogleSignIn disabled={isSubmitting} />

      <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
        <AuthField
          id="register-name"
          label={t("auth.fullName")}
          error={errors.fullName?.message}
        >
          <Input
            id="register-name"
            {...register("fullName")}
            autoComplete="name"
            aria-invalid={Boolean(errors.fullName)}
            aria-describedby={errors.fullName ? "register-name-error" : undefined}
          />
        </AuthField>

        <div className="grid gap-4 sm:grid-cols-2">
          <AuthField
            id="register-email"
            label={t("auth.email")}
            error={errors.email?.message}
          >
            <Input
              id="register-email"
              type="email"
              {...register("email")}
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "register-email-error" : undefined}
            />
          </AuthField>

          <AuthField
            id="register-phone"
            label={t("auth.phone")}
            error={errors.phone?.message}
          >
            <Controller
              control={control}
              name="phone"
              defaultValue=""
              render={({ field }) => (
                <PhoneInput
                  ref={field.ref}
                  onBlur={field.onBlur}
                  name={field.name}
                  id="register-phone"
                  value={field.value || ""}
                  onChange={field.onChange}
                  countryCode={market.code}
                  dialCode={market.dialCode}
                  invalid={Boolean(errors.phone)}
                  describedBy={errors.phone ? "register-phone-error" : undefined}
                  placeholder={t("auth.phone")}
                />
              )}
            />
          </AuthField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 sm:items-start">
          <AuthField
            id="register-password"
            label={t("auth.password")}
            error={errors.password?.message}
          >
            <PasswordField
              id="register-password"
              {...register("password")}
              autoComplete="new-password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? "register-password-error" : undefined}
            />
            <PasswordStrength value={passwordValue} />
          </AuthField>

          <AuthField
            id="register-confirm"
            label={t("auth.confirmPassword")}
            error={errors.confirmPassword?.message}
          >
            <PasswordField
              id="register-confirm"
              {...register("confirmPassword")}
              autoComplete="new-password"
              aria-invalid={Boolean(errors.confirmPassword)}
              aria-describedby={errors.confirmPassword ? "register-confirm-error" : undefined}
            />
          </AuthField>
        </div>

        <div>
          <label
            className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm leading-6 text-slate-600 transition has-[:checked]:border-brand-300 has-[:checked]:bg-brand-50 ${
              errors.terms ? "border-rose-400" : "border-slate-200"
            }`}
          >
            <input
              type="checkbox"
              className="mt-0.5 size-5 shrink-0 accent-brand-600"
              {...register("terms")}
              aria-invalid={Boolean(errors.terms)}
              aria-describedby={errors.terms ? "register-terms-error" : undefined}
            />
            <span>
              {t("auth.register.accept")}{" "}
              <Link href="/terms" className="font-semibold text-brand-700 hover:underline">
                {t("auth.register.terms")}
              </Link>{" "}
              {t("auth.register.and")}{" "}
              <Link href="/privacy" className="font-semibold text-brand-700 hover:underline">
                {t("auth.register.privacy")}
              </Link>
              .
            </span>
          </label>
          {errors.terms && (
            <p id="register-terms-error" role="alert" className="mt-1.5 text-sm font-medium text-rose-600">
              {errors.terms.message}
            </p>
          )}
        </div>

        {submitError && <AuthAlert>{submitError}</AuthAlert>}

        <Button
          type="submit"
          size="lg"
          className="w-full rounded-xl text-base font-semibold"
          loading={isSubmitting}
          loadingText={t("auth.register.creating")}
        >
          {t("access.createAccount")}
          <ArrowRight className="size-4" />
        </Button>
      </form>

      <p className="mt-6 border-t border-slate-200 pt-5 text-center text-sm text-slate-600">
        {t("auth.register.already")}{" "}
        <Link
          href={`/login${params.get("returnTo") ? `?returnTo=${encodeURIComponent(params.get("returnTo")!)}` : ""}`}
          className="inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline"
        >
          {t("access.signIn")}
        </Link>
      </p>
    </AuthShell>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-slate-50" />}>
      <RegisterForm />
    </Suspense>
  );
}
