"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { safeAuthReturnTo } from "@/lib/auth-return-to";
import { useLocale } from "@/providers/locale-provider";
import { useMarket } from "@/providers/market-provider";
import { authService } from "@/services/auth.service";

const errors: Record<string, [string, string]> = {
  cancelled: ["Google sign-in was cancelled. You can try again.", "O acesso com o Google foi cancelado. Você pode tentar novamente."],
  expired: ["Your Google sign-in expired. Please try again.", "Seu acesso com o Google expirou. Tente novamente."],
  existing_account: ["An account already uses this email. Sign in with your existing password or use password reset to recover it, and verify your email before trying Google again.", "Já existe uma conta com este e-mail. Entre com sua senha atual ou recupere-a e verifique seu e-mail antes de tentar o Google novamente."],
  admin_login_required: ["This sign-in was started in the admin console. To use Marketlift as a shopper or seller, sign in here.", "Este acesso foi iniciado no painel administrativo. Para usar o Marketlift como comprador ou vendedor, entre aqui."],
  account_unavailable: ["This account is unavailable. Contact support for help.", "Esta conta está indisponível. Entre em contato com o suporte."],
  registration_closed: ["New registrations are temporarily unavailable.", "Novos cadastros estão temporariamente indisponíveis."],
  terms_required: ["Accept the terms and privacy policy to continue.", "Aceite os termos e a política de privacidade para continuar."],
  unavailable: ["Google sign-in is temporarily unavailable. Use email or try again later.", "O acesso com o Google está temporariamente indisponível. Use seu e-mail ou tente mais tarde."],
  failed: ["Google sign-in failed. Please try again or use your email.", "Não foi possível entrar com o Google. Tente novamente ou use seu e-mail."],
};

export function GoogleSignIn({ disabled = false }: { disabled?: boolean }) {
  const params = useSearchParams();
  const { locale } = useLocale();
  const { market } = useMarket();
  const pt = locale.startsWith("pt");
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const callbackError = params.get("google_error");
  const message = error || (callbackError ? (errors[callbackError] || errors.failed)[pt ? 1 : 0] : "");

  useEffect(() => {
    let active = true;
    void authService.googleStatus().then((status) => {
      if (active) setEnabled(status.enabled === true);
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  async function continueWithGoogle() {
    setError("");
    setBusy(true);
    try {
      const result = await authService.startGoogle({
        countryCode: market.code,
        returnTo: safeAuthReturnTo(params.get("returnTo")),
        // The disclosure immediately below the button makes this click the
        // acceptance action for new Google accounts; no password/phone required.
        terms: true,
      });
      const url = new URL(result.authorizationUrl);
      if (
        url.protocol !== "https:" || url.hostname !== "accounts.google.com" ||
        (url.port && url.port !== "443") || url.username || url.password ||
        url.pathname !== "/o/oauth2/v2/auth"
      ) throw new Error("Invalid Google authorization URL");
      window.location.assign(url.href);
    } catch {
      setError(errors.unavailable[pt ? 1 : 0]);
      setBusy(false);
    }
  }

  return (
    <>
      {message && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-3 text-sm font-medium text-rose-700">{message}</p>}
      {enabled && (
        <div className="mb-5">
          <Button type="button" variant="outline" size="lg" className="w-full bg-white text-slate-700" disabled={disabled} loading={busy} loadingText={pt ? "Conectando…" : "Connecting…"} onClick={() => void continueWithGoogle()}>
            <svg aria-hidden="true" viewBox="0 0 48 48" className="size-5">
              <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5h6.6c3.9-3.6 6.1-8.8 6.1-14.9Z" />
              <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5c-1.8 1.2-4.1 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.4H5.8v5.2A20.4 20.4 0 0 0 24 44Z" />
              <path fill="#FBBC05" d="M12.6 27.6a12.2 12.2 0 0 1 0-7.2v-5.2H5.8a20 20 0 0 0 0 17.6l6.8-5.2Z" />
              <path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3.1l5.8-5.8A19.6 19.6 0 0 0 24 4 20.4 20.4 0 0 0 5.8 15.2l6.8 5.2C14.2 15.6 18.7 12 24 12Z" />
            </svg>
            {pt ? "Continuar com o Google" : "Continue with Google"}
          </Button>
          <p className="mt-2 text-center text-xs leading-5 text-slate-500">
            {pt ? "Ao continuar, você concorda com os " : "By continuing, you agree to our "}
            <Link href="/terms" className="underline">{pt ? "Termos de Uso" : "Terms"}</Link>
            {pt ? " e a " : " and "}
            <Link href="/privacy" className="underline">{pt ? "Política de Privacidade" : "Privacy Policy"}</Link>.
          </p>
          <div className="mt-5 flex items-center gap-3 text-xs text-slate-500"><span className="h-px flex-1 bg-slate-200" />{pt ? "ou use seu e-mail" : "or use your email"}<span className="h-px flex-1 bg-slate-200" /></div>
        </div>
      )}
    </>
  );
}
