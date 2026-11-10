"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LocationFields } from "@/components/location/location-fields";
import { PhoneInput } from "@/components/forms/phone-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { userFacingError } from "@/lib/api-error-messages";
import { useAuth } from "@/providers/auth-provider";
import { useLocale } from "@/providers/locale-provider";
import { useMarket } from "@/providers/market-provider";
import { accountService } from "@/services/account.service";
import type { AccountProfile } from "@/types";

const values = (profile: AccountProfile) => ({
  fullName: profile.fullName,
  email: profile.email,
  phone: profile.phone || "",
  bio: profile.bio || "",
  location: {
    countryCode: profile.location.countryCode,
    state: profile.location.state || "",
    stateCode: profile.location.stateCode || "",
    city: profile.location.city || "",
    district: profile.location.district || "",
  },
});

export function PersonalDetails({ profile }: { profile: AccountProfile }) {
  const { locale, t } = useLocale();
  const pt = locale.startsWith("pt");
  const { market, enabledMarkets, setMarket } = useMarket();
  const { refreshSession } = useAuth();
  const cache = useQueryClient();
  const [form, setForm] = useState(() => values(profile));
  const phoneMarket = enabledMarkets.find((item) => item.countryCode === (form.location.countryCode || market.code)) || market;
  const [baseline, setBaseline] = useState(form);
  const [saved, setSaved] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);
  const hasLocation = Boolean(
    form.location.state ||
      form.location.stateCode ||
      form.location.city ||
      form.location.district,
  );
  const locationValid =
    !hasLocation || Boolean(form.location.stateCode && form.location.city);
  const phoneValid = !form.phone || /^\+[1-9]\d{6,14}$/.test(form.phone);
  const save = useMutation({
    mutationFn: () =>
      accountService.updateProfile({
        ...(form.fullName !== baseline.fullName
          ? { fullName: form.fullName.trim() }
          : {}),
        ...(form.email !== baseline.email ? { email: form.email.trim() } : {}),
        ...(form.phone !== baseline.phone ? { phone: form.phone } : {}),
        ...(form.bio !== baseline.bio ? { bio: form.bio } : {}),
        ...(JSON.stringify(form.location) !== JSON.stringify(baseline.location)
          ? { location: form.location }
          : {}),
      }),
    onSuccess: async (next) => {
      cache.setQueryData(["account", "profile"], next);
      const normalized = values(next);
      setForm(normalized);
      setBaseline(normalized);
      setSaved(true);
      if (next.location.countryCode) setMarket(next.location.countryCode);
      await refreshSession();
    },
  });
  return (
    <section
      id="personal-details"
      className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7"
      aria-labelledby="personal-heading"
    >
      <h2 id="personal-heading" className="text-lg font-black">
        {pt ? "Dados pessoais — privados" : "Personal details — private"}
      </h2>
      <p className="mt-2 text-sm text-slate-500">
        {pt
          ? "Seu nome completo, e-mail de acesso, telefone e localização da conta não são publicados no perfil de vendedor. Alterar o e-mail exige nova verificação."
          : "Your full name, login email, account phone and account location are not published on your seller profile. Changing your email requires verification again."}
      </p>
      <form
        className="mt-5 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          setSaved(false);
          save.mutate();
        }}
      >
        <label className="block text-sm font-bold">
          {t("account.profile.fullName")}
          <Input
            className="mt-1"
            value={form.fullName}
            onChange={(e) => {
              setSaved(false);
              setForm({ ...form, fullName: e.target.value });
            }}
            autoComplete="name"
            required
            minLength={2}
            maxLength={160}
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-bold">
            {t("account.profile.email")}
            <Input
              className="mt-1"
              type="email"
              value={form.email}
              onChange={(e) => {
                setSaved(false);
                setForm({ ...form, email: e.target.value });
              }}
              autoComplete="email"
              required
            />
          </label>
          <div>
            <label
              htmlFor="account-phone"
              className="mb-1 block text-sm font-bold"
            >
              {pt ? "Telefone da conta (opcional)" : "Account phone (optional)"}
            </label>
            <PhoneInput
              id="account-phone"
              value={form.phone}
              onChange={(phone) => {
                setSaved(false);
                setForm({ ...form, phone });
              }}
              countryCode={form.location.countryCode || market.code}
              dialCode={phoneMarket.dialCode}
              invalid={!phoneValid}
            />
            {!phoneValid && (
              <p role="alert" className="text-sm text-rose-700">
                {pt
                  ? "Informe um telefone válido."
                  : "Enter a valid phone number."}
              </p>
            )}
          </div>
        </div>
        <fieldset className="rounded-xl border p-4">
          <legend className="px-1 text-sm font-bold">
            {pt
              ? "Localização da conta (opcional)"
              : "Account location (optional)"}
          </legend>
          <LocationFields
            value={form.location}
            onChange={(location) => {
              setSaved(false);
              setForm({ ...form, location: { ...form.location, ...location } });
            }}
            syncMarketOnCountryChange={false}
            labels={{
              region: t("search.region"),
              state: t("account.profile.state"),
              city: t("account.profile.city"),
              district: t("account.profile.district"),
            }}
          />
          {!locationValid && (
            <p role="alert" className="mt-2 text-sm text-rose-700">
              {pt
                ? "Selecione estado e cidade juntos."
                : "Select both state and city, or leave the location empty."}
            </p>
          )}
        </fieldset>
        <details className="rounded-xl border p-4">
          <summary className="cursor-pointer text-sm font-bold">
            {pt
              ? "Informações privadas adicionais"
              : "Additional private information"}
          </summary>
          <label className="mt-3 block text-sm font-bold">
            {pt ? "Sobre você (privado)" : "About you (private)"}
            <textarea
              className="mt-1 min-h-24 w-full rounded-xl border p-3 font-normal"
              value={form.bio}
              maxLength={240}
              onChange={(e) => {
                setSaved(false);
                setForm({ ...form, bio: e.target.value });
              }}
            />
          </label>
          <p className="mt-2 text-xs text-slate-500">
            {pt
              ? "Este texto não aparece no perfil de vendedor. Use a seção pública para escolher uma descrição visível aos compradores."
              : "This text is not shown on your seller profile. Use the public section to choose a description buyers can see."}
          </p>
        </details>
        {save.isError && (
          <p role="alert" className="text-sm text-rose-700">
            {userFacingError(save.error, locale)}
          </p>
        )}
        {saved && !dirty && (
          <p role="status" className="text-sm text-emerald-700">
            {pt ? "Dados pessoais salvos." : "Personal details saved."}
          </p>
        )}
        <Button
          type="submit"
          disabled={
            !dirty ||
            !phoneValid ||
            !locationValid ||
            form.fullName.trim().length < 2
          }
          loading={save.isPending}
        >
          {pt ? "Salvar dados pessoais" : "Save personal details"}
        </Button>
      </form>
    </section>
  );
}
