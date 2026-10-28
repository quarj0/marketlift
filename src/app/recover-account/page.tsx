"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api-client";
import { userFacingError } from "@/lib/api-error-messages";
import { useLocale } from "@/providers/locale-provider";

export default function RecoverAccountPage() {
  const { locale } = useLocale();
  const pt = locale === "pt-BR";
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code" | "done">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function requestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest("/api/v1/auth/account-recovery/request/", {
        method: "POST",
        json: { email: email.trim() },
      });
      setStep("code");
    } catch (reason) {
      setError(userFacingError(reason, locale, pt ? "Não foi possível enviar o código." : "Unable to request a recovery code."));
    } finally {
      setBusy(false);
    }
  }

  async function confirmCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !/^[0-9]{6}$/.test(code.trim())) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest("/api/v1/auth/account-recovery/confirm/", {
        method: "POST",
        json: { email: email.trim(), code: code.trim() },
      });
      setCode("");
      setStep("done");
    } catch (reason) {
      setError(userFacingError(reason, locale, pt ? "Código inválido ou expirado." : "Invalid or expired recovery code."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title={pt ? "Recuperar minha conta" : "Recover your account"}
      subtitle={pt
        ? "Reabra a mesma conta usando seu endereço de e-mail verificado."
        : "Reopen the same closed account with your verified email."}
    >
      {step === "done" ? (
        <div role="status" className="space-y-4">
          <p className="text-sm leading-6 text-slate-700">
            {pt
              ? "Conta recuperada. Seus dados e histórico foram preservados. Entre com as credenciais que você já usava."
              : "Account recovered. Your details and history are preserved. Sign in using your existing credentials."}
          </p>
          <Button asChild className="w-full"><Link href="/login">{pt ? "Entrar" : "Sign in"}</Link></Button>
        </div>
      ) : (
        <div className="space-y-5">
          {step === "email" ? (
            <form onSubmit={(event) => void requestCode(event)} className="space-y-4">
              <label className="block text-sm font-semibold" htmlFor="recovery-email">
                {pt ? "E-mail da conta" : "Account email"}
                <Input id="recovery-email" type="email" autoComplete="email" required
                  className="mt-2" value={email} onChange={event => setEmail(event.target.value)}
                  maxLength={254} />
              </label>
              <p className="text-sm text-slate-600">
                {pt
                  ? "Se a conta estiver elegível, enviaremos um código de uso único. Contas suspensas ou com pedido de apagamento não podem ser recuperadas por este formulário."
                  : "If eligible, we will send a one-time code. Suspended accounts and accounts with a pending personal-data erasure request cannot use self-service recovery."}
              </p>
              <Button type="submit" className="w-full" disabled={busy || !email.trim()} loading={busy}>
                {pt ? "Enviar código de recuperação" : "Send recovery code"}
              </Button>
            </form>
          ) : (
            <form onSubmit={(event) => void confirmCode(event)} className="space-y-4">
              <p role="status" className="text-sm leading-6 text-slate-700">
                {pt
                  ? "Se esta conta puder ser recuperada, enviamos um código ao endereço informado. Ele expira em 15 minutos."
                  : "If the account is eligible, a recovery code has been sent to that email. It expires in 15 minutes."}
              </p>
              <label className="block text-sm font-semibold" htmlFor="recovery-code">
                {pt ? "Código de seis dígitos" : "Six-digit code"}
                <Input id="recovery-code" className="mt-2" inputMode="numeric"
                  autoComplete="one-time-code" required pattern="[0-9]{6}"
                  maxLength={6} value={code}
                  onChange={event => setCode(event.target.value.replace(/[^0-9]/g, ""))} />
              </label>
              <Button type="submit" className="w-full" loading={busy} disabled={busy || !/^[0-9]{6}$/.test(code)}>
                {pt ? "Recuperar minha conta" : "Recover my account"}
              </Button>
              <button type="button" disabled={busy} className="text-sm font-semibold text-brand-700 underline"
                onClick={() => { setStep("email"); setCode(""); setError(""); }}>
                {pt ? "Usar outro e-mail ou pedir um novo código" : "Use another email or request a new code"}
              </button>
            </form>
          )}
          {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
          <p className="text-sm text-slate-600">
            {pt ? "Precisa de ajuda?" : "Need help?"}{" "}
            <Link href="/help/report" className="font-semibold text-brand-700 underline">
              {pt ? "Contatar suporte" : "Contact support"}
            </Link>
          </p>
        </div>
      )}
    </AuthShell>
  );
}
