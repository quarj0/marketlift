"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LocationFields } from "@/components/location/location-fields";
import { PhoneInput } from "@/components/forms/phone-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { userFacingError } from "@/lib/api-error-messages";
import { useAuth } from "@/providers/auth-provider";
import { useLocale } from "@/providers/locale-provider";
import { useMarket } from "@/providers/market-provider";
import { sellerService, type SellerSettings } from "@/services/seller.service";
import type { AccountProfile, Seller, SellerType } from "@/types";

type PublicData = { seller: Seller; settings: SellerSettings };
const values = ({ seller, settings }: PublicData) => ({
  displayName: seller.name,
  sellerType: seller.type || ("individual" as SellerType),
  publicPhone: seller.phone || "",
  showPhone: settings.showPhone,
  bio: seller.bio || "",
  publicLocation: {
    state: seller.location.state || "",
    stateCode: seller.location.stateCode || "",
    city: seller.location.city || "",
    district: seller.location.district || "",
  },
  storeAddress: seller.storeAddress || "",
  opensAt: seller.opensAt || "",
  closesAt: seller.closesAt || "",
});

export function PublicSellerProfile({ profile }: { profile: AccountProfile }) {
  const { locale } = useLocale();
  const pt = locale.startsWith("pt");
  const query = useQuery({
    queryKey: ["account", "seller-profile"],
    queryFn: async () => {
      const [seller, settings] = await Promise.all([
        sellerService.getMyProfile(),
        sellerService.getMySettings(),
      ]);
      return { seller, settings };
    },
  });
  if (query.isPending)
    return (
      <p role="status">
        {pt ? "Carregando perfil público…" : "Loading public profile…"}
      </p>
    );
  if (query.isError)
    return (
      <section className="rounded-2xl border bg-white p-4">
        <p role="alert">{userFacingError(query.error, locale)}</p>
        <Button variant="outline" onClick={() => query.refetch()}>
          {pt ? "Tentar novamente" : "Try again"}
        </Button>
      </section>
    );
  return (
    <PublicEditor
      key={query.data.seller.id}
      initial={query.data}
      profile={profile}
    />
  );
}

function PublicEditor({
  initial,
  profile,
}: {
  initial: PublicData;
  profile: AccountProfile;
}) {
  const { locale, t } = useLocale();
  const pt = locale.startsWith("pt");
  const { market } = useMarket();
  const { refreshSession } = useAuth();
  const cache = useQueryClient();
  const [form, setForm] = useState(() => values(initial));
  const [baseline, setBaseline] = useState(form);
  const [saved, setSaved] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);
  const hasLocation = Boolean(
    form.publicLocation.state ||
      form.publicLocation.stateCode ||
      form.publicLocation.city ||
      form.publicLocation.district,
  );
  const validLocation =
    !hasLocation ||
    Boolean(form.publicLocation.stateCode && form.publicLocation.city);
  const validPhone =
    !form.publicPhone || /^\+[1-9]\d{6,14}$/.test(form.publicPhone);
  const validHours =
    form.sellerType !== "business" ||
    Boolean(form.opensAt) === Boolean(form.closesAt);
  const save = useMutation({
    mutationFn: () =>
      sellerService.updateMyProfile({
        ...form,
        displayName: form.displayName.trim(),
        ...(form.sellerType === "individual"
          ? { storeAddress: "", opensAt: "", closesAt: "" }
          : {}),
      }),
    onSuccess: async (seller) => {
      const next = {
        seller,
        settings: { ...initial.settings, showPhone: form.showPhone },
      };
      cache.setQueryData(["account", "seller-profile"], next);
      const normalized = values(next);
      setForm(normalized);
      setBaseline(normalized);
      setSaved(true);
      await Promise.all([
        refreshSession(),
        cache.invalidateQueries({ queryKey: ["seller", seller.id] }),
        cache.invalidateQueries({ queryKey: ["seller-profile", seller.id] }),
        cache.invalidateQueries({ queryKey: ["seller", "settings"] }),
      ]);
    },
  });
  return (
    <section
      id="public-profile"
      className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7"
      aria-labelledby="public-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="public-heading" className="text-lg font-black">
          {pt ? "Perfil público de vendedor" : "Public seller profile"}
        </h2>
        <Link
          href={`/seller/${initial.seller.id}`}
          className="text-sm font-bold text-brand-700 underline"
        >
          {t("selling.profile.preview")}
        </Link>
      </div>
      <p className="mt-2 text-sm text-slate-500">
        {pt
          ? "Escolha o que os compradores podem ver. Copiar dados da conta não os publica até você salvar este perfil."
          : "Choose what buyers can see. Copying account details does not publish them until you save this profile."}
      </p>
      <form
        className="mt-5 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setSaved(false);
          save.mutate();
        }}
      >
        <label className="block text-sm font-bold">
          {t("selling.profile.displayName")}
          <Input
            className="mt-1"
            value={form.displayName}
            onChange={(e) => setForm({ ...form, displayName: e.target.value })}
            maxLength={160}
            required
          />
        </label>
        <label className="block text-sm font-bold">
          {t("selling.profile.type")}
          <select
            className="mt-1 h-11 w-full rounded-xl border bg-white px-3"
            value={form.sellerType}
            onChange={(e) =>
              setForm({ ...form, sellerType: e.target.value as SellerType })
            }
          >
            <option value="individual">
              {t("selling.profile.individual")}
            </option>
            <option value="business">{t("selling.profile.business")}</option>
          </select>
        </label>
        <fieldset className="rounded-xl border p-4">
          <legend className="px-1 text-sm font-bold">
            {pt ? "Telefone público (opcional)" : "Public phone (optional)"}
          </legend>
          <label htmlFor="public-phone" className="sr-only">
            {pt ? "Telefone público" : "Public phone"}
          </label>
          <PhoneInput
            id="public-phone"
            value={form.publicPhone}
            onChange={(publicPhone) => setForm({ ...form, publicPhone })}
            countryCode={initial.seller.countryCode || market.code}
            dialCode={market.dialCode}
            invalid={!validPhone}
          />
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            disabled={!profile.phone}
            onClick={() => setForm({ ...form, publicPhone: profile.phone })}
          >
            {pt ? "Copiar telefone da conta" : "Copy account phone"}
          </Button>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.showPhone}
              onChange={(e) =>
                setForm({ ...form, showPhone: e.target.checked })
              }
            />
            {pt
              ? "Mostrar este telefone aos compradores"
              : "Show this phone to buyers"}
          </label>
          {!validPhone && (
            <p role="alert" className="text-sm text-rose-700">
              {pt
                ? "Informe um telefone válido."
                : "Enter a valid phone number."}
            </p>
          )}
        </fieldset>
        <fieldset className="rounded-xl border p-4">
          <legend className="px-1 text-sm font-bold">
            {pt
              ? "Localização pública (opcional)"
              : "Public location (optional)"}
          </legend>
          <LocationFields
            value={{
              countryCode: initial.seller.countryCode || market.code,
              ...form.publicLocation,
            }}
            onChange={(location) =>
              setForm({
                ...form,
                publicLocation: {
                  state: location.state || "",
                  stateCode: location.stateCode,
                  city: location.city,
                  district: location.district || "",
                },
              })
            }
            countryCode={initial.seller.countryCode || market.code}
            labels={{
              region: t("search.region"),
              state: t("selling.profile.state"),
              city: t("selling.profile.city"),
              district: t("account.profile.district"),
            }}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={
                !profile.location.city ||
                Boolean(
                  profile.location.countryCode &&
                    profile.location.countryCode !== initial.seller.countryCode,
                )
              }
              onClick={() =>
                setForm({
                  ...form,
                  publicLocation: {
                    state: profile.location.state,
                    stateCode: profile.location.stateCode,
                    city: profile.location.city,
                    district: profile.location.district || "",
                  },
                })
              }
            >
              {pt ? "Copiar localização da conta" : "Copy account location"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                setForm({
                  ...form,
                  publicLocation: {
                    state: "",
                    stateCode: "",
                    city: "",
                    district: "",
                  },
                })
              }
            >
              {pt ? "Remover localização pública" : "Clear public location"}
            </Button>
          </div>
          {!validLocation && (
            <p role="alert" className="text-sm text-rose-700">
              {pt
                ? "Selecione estado e cidade juntos."
                : "Select both state and city, or clear the public location."}
            </p>
          )}
        </fieldset>
        <label className="block text-sm font-bold">
          {pt ? "Sobre você (público)" : "About you (public)"}
          <textarea
            className="mt-1 min-h-24 w-full rounded-xl border p-3 font-normal"
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
            maxLength={240}
          />
        </label>
        {form.sellerType === "business" && (
          <fieldset className="space-y-3 rounded-xl border p-4">
            <legend className="px-1 font-bold">
              {pt ? "Detalhes públicos da loja" : "Public store details"}
            </legend>
            <label className="block text-sm font-bold">
              {pt ? "Endereço da loja" : "Store address"}
              <Input
                value={form.storeAddress}
                onChange={(e) =>
                  setForm({ ...form, storeAddress: e.target.value })
                }
                maxLength={255}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm font-bold">
                {pt ? "Abre às" : "Opens at"}
                <Input
                  type="time"
                  value={form.opensAt}
                  onChange={(e) =>
                    setForm({ ...form, opensAt: e.target.value })
                  }
                />
              </label>
              <label className="text-sm font-bold">
                {pt ? "Fecha às" : "Closes at"}
                <Input
                  type="time"
                  value={form.closesAt}
                  onChange={(e) =>
                    setForm({ ...form, closesAt: e.target.value })
                  }
                />
              </label>
            </div>
            {!validHours && (
              <p role="alert" className="text-sm text-rose-700">
                {pt
                  ? "Informe os dois horários."
                  : "Provide both opening and closing times."}
              </p>
            )}
          </fieldset>
        )}
        {save.isError && (
          <p role="alert" className="text-sm text-rose-700">
            {userFacingError(save.error, locale)}
          </p>
        )}
        {saved && !dirty && (
          <p role="status" className="text-sm text-emerald-700">
            {pt ? "Perfil público salvo." : "Public profile saved."}
          </p>
        )}
        <Button
          type="submit"
          loading={save.isPending}
          disabled={
            !dirty ||
            !validPhone ||
            !validLocation ||
            !validHours ||
            !form.displayName.trim()
          }
        >
          {pt ? "Salvar perfil público" : "Save public profile"}
        </Button>
      </form>
    </section>
  );
}
