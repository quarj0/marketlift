"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight } from "lucide-react";

import { AuthShell } from "@/components/auth/auth-shell";
import { GoogleSignIn } from "@/components/auth/google-sign-in";
import { PasswordField } from "@/components/auth/password-field";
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
            errorMap: () => ({ message: t("auth.validation.terms") }),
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
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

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
      title={t("auth.register.title")}
      subtitle={t("auth.register.subtitle")}
    >
      <GoogleSignIn disabled={isSubmitting} />
      <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
        <div>
          <label
            htmlFor="register-name"
            className="mb-1.5 block text-sm font-bold"
          >
            {t("auth.fullName")}
          </label>
          <Input
            id="register-name"
            {...register("fullName")}
            autoComplete="name"
            aria-invalid={Boolean(errors.fullName)}
            aria-describedby={
              errors.fullName ? "register-name-error" : undefined
            }
          />
          {errors.fullName && (
            <p
              id="register-name-error"
              className="mt-1.5 text-sm font-medium text-rose-600"
            >
              {errors.fullName.message}
            </p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="register-email"
              className="mb-1.5 block text-sm font-bold"
            >
              {t("auth.email")}
            </label>
            <Input
              id="register-email"
              type="email"
              {...register("email")}
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={
                errors.email ? "register-email-error" : undefined
              }
            />
            {errors.email && (
              <p
                id="register-email-error"
                className="mt-1.5 text-sm font-medium text-rose-600"
              >
                {errors.email.message}
              </p>
            )}
          </div>
          <div>
            <label
              htmlFor="register-phone"
              className="mb-1.5 block text-sm font-bold"
            >
              {t("auth.phone")}
            </label>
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
                  describedBy={
                    errors.phone ? "register-phone-error" : undefined
                  }
                  placeholder={t("auth.phone")}
                />
              )}
            />
            {errors.phone && (
              <p
                id="register-phone-error"
                className="mt-1.5 text-sm font-medium text-rose-600"
              >
                {errors.phone.message}
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="register-password"
              className="mb-1.5 block text-sm font-bold"
            >
              {t("auth.password")}
            </label>
            <PasswordField
              id="register-password"
              {...register("password")}
              autoComplete="new-password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={
                errors.password ? "register-password-error" : undefined
              }
            />
            {errors.password && (
              <p
                id="register-password-error"
                className="mt-1.5 text-sm font-medium text-rose-600"
              >
                {errors.password.message}
              </p>
            )}
          </div>
          <div>
            <label
              htmlFor="register-confirm"
              className="mb-1.5 block text-sm font-bold"
            >
              {t("auth.confirmPassword")}
            </label>
            <PasswordField
              id="register-confirm"
              {...register("confirmPassword")}
              autoComplete="new-password"
              aria-invalid={Boolean(errors.confirmPassword)}
              aria-describedby={
                errors.confirmPassword ? "register-confirm-error" : undefined
              }
            />
            {errors.confirmPassword && (
              <p
                id="register-confirm-error"
                className="mt-1.5 text-sm font-medium text-rose-600"
              >
                {errors.confirmPassword.message}
              </p>
            )}
          </div>
        </div>

        <label className="flex min-h-12 items-start gap-3 rounded-xl border p-3 text-sm leading-6 text-slate-600">
          <input
            type="checkbox"
            className="mt-1 size-5 shrink-0 accent-brand-600"
            {...register("terms")}
            aria-invalid={Boolean(errors.terms)}
            aria-describedby={errors.terms ? "register-terms-error" : undefined}
          />
          <span>
            {t("auth.register.accept")}{" "}
            <Link
              href="/terms"
              className="font-bold text-brand-700 hover:underline"
            >
              {t("auth.register.terms")}
            </Link>{" "}
            {t("auth.register.and")}{" "}
            <Link
              href="/privacy"
              className="font-bold text-brand-700 hover:underline"
            >
              {t("auth.register.privacy")}
            </Link>
            .
          </span>
        </label>
        {errors.terms && (
          <p
            id="register-terms-error"
            role="alert"
            className="text-sm font-medium text-rose-600"
          >
            {errors.terms.message}
          </p>
        )}

        {submitError && (
          <p role="alert" className="text-sm font-medium text-rose-700">
            {submitError}
          </p>
        )}
        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={isSubmitting}
          loadingText={t("auth.register.creating")}
        >
          {t("access.createAccount")}
          <ArrowRight className="size-4" />
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        {t("auth.register.already")}{" "}
        <Link
          href={`/login${params.get("returnTo") ? `?returnTo=${encodeURIComponent(params.get("returnTo")!)}` : ""}`}
          className="font-black text-brand-700 hover:underline"
        >
          {t("access.signIn")}
        </Link>
      </p>
    </AuthShell>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <RegisterForm />
    </Suspense>
  );
}
