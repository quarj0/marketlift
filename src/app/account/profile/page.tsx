"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Loader2 } from "lucide-react";
import { AccountSidebar } from "@/components/account/account-sidebar";
import { PersonalDetails } from "@/components/account/personal-details";
import { PublicSellerProfile } from "@/components/account/public-seller-profile";
import { LocalizedDate } from "@/components/i18n/t";
import { MarketplaceShell } from "@/components/layout/marketplace-shell";
import { SellerAvatar } from "@/components/seller/seller-avatar";
import { Button } from "@/components/ui/button";
import { userFacingError } from "@/lib/api-error-messages";
import { useAuth } from "@/providers/auth-provider";
import { useLocale } from "@/providers/locale-provider";
import { accountService } from "@/services/account.service";
import { verificationService } from "@/services/verification.service";

export default function ProfilePage() {
  const { user, hydrated, refreshSession } = useAuth();
  const { locale, t } = useLocale();
  const pt = locale.startsWith("pt");
  const cache = useQueryClient();
  const profile = useQuery({
    queryKey: ["account", "profile"],
    queryFn: accountService.getProfile,
    enabled: hydrated && Boolean(user),
  });
  const avatar = useMutation({
    mutationFn: (file: File) => {
      if (
        !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size <= 0 ||
        file.size > 5 * 1024 * 1024
      )
        throw new Error(
          pt
            ? "Use uma imagem JPEG, PNG ou WebP de até 5 MB."
            : "Use a JPEG, PNG or WebP image up to 5 MB.",
        );
      return accountService.updateAvatar(file);
    },
    onSuccess: async (next) => {
      cache.setQueryData(["account", "profile"], next);
      await Promise.all([
        refreshSession(),
        cache.invalidateQueries({ queryKey: ["account", "seller-profile"] }),
        cache.invalidateQueries({
          queryKey: ["seller", user?.sellerProfile?.sellerId],
        }),
      ]);
    },
  });
  return (
    <MarketplaceShell>
      <main className="mx-auto max-w-7xl px-4 py-5 pb-28 sm:px-6 sm:py-8 lg:px-8 lg:pb-10">
        <header className="mb-6">
          <h1 className="text-2xl font-black sm:text-3xl">
            {t("account.profile.title")}
          </h1>
          <p className="mt-1 text-slate-500">
            {pt
              ? "Sua conta, perfil público e verificação em um só lugar."
              : "Your account, public profile and verification in one place."}
          </p>
        </header>
        <div className="grid min-w-0 gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
          <AccountSidebar />
          <div className="min-w-0 space-y-6">
            {(!hydrated || (user && profile.isPending)) && (
              <p role="status">{t("common.loading")}</p>
            )}
            {hydrated && !user && (
              <section className="rounded-2xl border bg-white p-6">
                <Link
                  href="/login?returnTo=/account/profile"
                  className="font-bold text-brand-700 underline"
                >
                  {pt
                    ? "Entre para editar seu perfil"
                    : "Sign in to edit your profile"}
                </Link>
              </section>
            )}
            {user && profile.isError && (
              <section className="rounded-2xl border bg-white p-6">
                <p role="alert">{userFacingError(profile.error, locale)}</p>
                <Button className="mt-3" onClick={() => profile.refetch()}>
                  {t("common.tryAgain")}
                </Button>
              </section>
            )}
            {user && profile.data && (
              <>
                <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7">
                  <div className="flex flex-wrap items-center gap-5">
                    <div className="relative">
                      <SellerAvatar
                        src={profile.data.avatar || ""}
                        alt={pt ? "Foto de perfil" : "Profile photo"}
                        className="size-20 rounded-full"
                      />
                      <label className="absolute -right-1 -bottom-1 grid size-10 cursor-pointer place-items-center rounded-full border bg-white shadow focus-within:ring-2 focus-within:ring-brand-500">
                        <span className="sr-only">
                          {pt
                            ? "Alterar foto de perfil"
                            : "Change profile photo"}
                        </span>
                        {avatar.isPending ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Camera className="size-4" />
                        )}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="sr-only"
                          disabled={avatar.isPending}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) avatar.mutate(file);
                            e.currentTarget.value = "";
                          }}
                        />
                      </label>
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-xl font-black">
                        {profile.data.fullName}
                      </h2>
                      <p className="mt-1 text-sm text-slate-500">
                        {pt ? "Membro desde " : "Member since "}
                        <LocalizedDate
                          value={profile.data.memberSince}
                          dateStyle="medium"
                        />
                      </p>
                      <div className="mt-2 flex flex-wrap gap-3 text-sm">
                        <span>
                          {profile.data.emailVerified
                            ? pt
                              ? "E-mail verificado"
                              : "Email verified"
                            : pt
                              ? "E-mail não verificado"
                              : "Email not verified"}
                        </span>
                        {profile.data.phone && (
                          <span>
                            {profile.data.phoneVerified
                              ? pt
                                ? "Telefone verificado"
                                : "Phone verified"
                              : pt
                                ? "Telefone não verificado"
                                : "Phone not verified"}
                          </span>
                        )}
                      </div>
                      {!profile.data.emailVerified && (
                        <Link
                          className="mt-2 inline-block text-sm font-bold text-brand-700 underline"
                          href="/verify?channel=email&returnTo=/account/profile"
                          onClick={() =>
                            sessionStorage.setItem(
                              "marketlift-pending-user",
                              JSON.stringify({
                                id: profile.data.id,
                                email: profile.data.email,
                                name: profile.data.fullName,
                              }),
                            )
                          }
                        >
                          {pt ? "Verificar e-mail" : "Verify email"}
                        </Link>
                      )}
                    </div>
                  </div>
                  <p className="mt-4 text-xs text-slate-500">
                    {pt
                      ? "Sua foto aparece no perfil público e nas conversas."
                      : "Your photo appears on your public profile and in conversations."}
                  </p>
                  {avatar.isError && (
                    <p role="alert" className="mt-3 text-sm text-rose-700">
                      {userFacingError(avatar.error, locale)}
                    </p>
                  )}
                </section>
                <PersonalDetails key={profile.data.id} profile={profile.data} />
                {user.sellerProfile ? (
                  <>
                    <PublicSellerProfile profile={profile.data} />
                    <ProfileVerification />
                  </>
                ) : (
                  <section className="rounded-2xl border bg-white p-6">
                    <h2 className="font-black">
                      {pt ? "Quer vender?" : "Ready to sell?"}
                    </h2>
                    <p className="mt-2 text-sm text-slate-500">
                      {pt
                        ? "Ative as vendas para escolher seus dados públicos e iniciar a verificação."
                        : "Start selling to choose your public details and begin seller verification."}
                    </p>
                    <Button asChild className="mt-4">
                      <Link href="/selling/start">{t("nav.startSelling")}</Link>
                    </Button>
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </MarketplaceShell>
  );
}

function ProfileVerification() {
  const { locale } = useLocale();
  const pt = locale.startsWith("pt");
  const query = useQuery({
    queryKey: ["seller-verification-overview"],
    queryFn: verificationService.getOverview,
  });
  const status = (value?: string) =>
    ({
      verified: pt ? "Aprovado" : "Approved",
      pending: pt ? "Em andamento" : "In progress",
      review: pt ? "Em análise" : "In review",
      rejected: pt ? "Tente novamente" : "Try again",
    })[value || ""] || (pt ? "Não concluído" : "Not completed");
  return (
    <section
      id="verification"
      className="rounded-2xl border bg-white p-5 shadow-sm sm:p-7"
      aria-labelledby="verification-heading"
    >
      <h2 id="verification-heading" className="text-lg font-black">
        {pt ? "Verificação" : "Verification"}
      </h2>
      <p className="mt-2 text-sm text-slate-500">
        {pt
          ? "O acesso pelo Google verifica seu e-mail. Os pagamentos exigem a verificação de identidade e o cadastro na Stripe."
          : "Google sign-in verifies your email. Payments require identity verification and Stripe payment onboarding."}
      </p>
      {query.isPending ? (
        <p role="status" className="mt-3">
          {pt ? "Carregando situação…" : "Loading status…"}
        </p>
      ) : query.isError ? (
        <div className="mt-3">
          <p role="alert">{userFacingError(query.error, locale)}</p>
          <Button variant="outline" onClick={() => query.refetch()}>
            {pt ? "Tentar novamente" : "Try again"}
          </Button>
        </div>
      ) : (
        <>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-4">
              <dt className="font-bold">
                {pt ? "Nível 1 — Dados do vendedor" : "Tier 1 — Seller details"}
              </dt>
              <dd className="mt-1 text-sm">
                {status(query.data.tier1?.status)}
              </dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <dt className="font-bold">
                {pt
                  ? "Nível 2 — Identidade para pagamentos"
                  : "Tier 2 — Payment identity"}
              </dt>
              <dd className="mt-1 text-sm">
                {query.data.paymentIdentityVerified
                  ? status("verified")
                  : status(
                      query.data.tier2?.status === "verified"
                        ? undefined
                        : query.data.tier2?.status,
                    )}
              </dd>
            </div>
          </dl>
          {!query.data.detailsAvailable &&
            !query.data.paymentIdentityVerified && (
              <p className="mt-3 text-sm text-amber-800">
                {pt
                  ? "A verificação ainda não está disponível. Você pode continuar editando seu perfil."
                  : "Verification is not available yet. You can continue editing your profile."}
              </p>
            )}
          <Button asChild className="mt-4">
            <Link
              href={
                query.data.paymentIdentityVerified
                  ? "/selling/payments"
                  : "/selling/verification"
              }
            >
              {query.data.paymentIdentityVerified
                ? pt
                  ? "Configurar pagamentos"
                  : "Set up payments"
                : pt
                  ? "Ver etapas de verificação"
                  : "View verification steps"}
            </Link>
          </Button>
        </>
      )}
    </section>
  );
}
