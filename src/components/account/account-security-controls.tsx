"use client";
import Link from "next/link";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { graphqlRequest, resolveApiUrl } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";
import { useLocale } from "@/providers/locale-provider";

export function AccountSecurityControls() {
  const { locale } = useLocale();
  const pt = locale === "pt-BR";
  const { logout } = useAuth();
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const change = useMutation({
    mutationFn: () => graphqlRequest(`mutation ChangePassword($current: String!, $password: String!) { changeMyPassword(currentPassword: $current, newPassword: $password) }`, { current, password }),
    onSuccess: () => { setCurrent(""); setPassword(""); },
  });
  const deactivate = useMutation({
    mutationFn: () => graphqlRequest(`mutation DeactivateAccount { deactivateMyAccount }`),
    onSuccess: async () => { try { await logout(); } finally { router.replace("/"); } },
  });
  const requestDeletion = useMutation({
    mutationFn: () => graphqlRequest(
      `mutation RequestAccountDeletion($confirmation: String!, $password: String!) {
        requestMyAccountDeletion(confirmation: $confirmation, currentPassword: $password)
      }`,
      { confirmation: deleteConfirmation, password: deletePassword },
    ),
    onSuccess: async () => {
      // Backend invalidates the authenticated session. Also clear local auth.
      try { await logout(); } catch { /* session may already be invalid */ }
      finally { router.replace("/account-deletion-requested"); }
    },
  });
  return <div className="space-y-6">
    <section className="rounded-2xl border bg-white p-4">
      <h2 className="font-bold">{pt ? "Alterar senha" : "Change password"}</h2>
      <form className="mt-4 grid gap-4" onSubmit={(event) => { event.preventDefault(); change.mutate(); }}>
        <label className="text-sm font-semibold">{pt ? "Senha atual" : "Current password"}<Input className="mt-1" type="password" required autoComplete="current-password" value={current} onChange={(event) => setCurrent(event.target.value)} /></label>
        <label className="text-sm font-semibold">{pt ? "Nova senha" : "New password"}<Input className="mt-1" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        {change.isError && <p role="alert" className="text-sm text-rose-700">{change.error.message}</p>}
        {change.isSuccess && <p role="status" className="text-sm text-green-800">{pt ? "Senha atualizada." : "Password updated."}</p>}
        <Button type="submit" disabled={change.isPending}>{pt ? "Atualizar senha" : "Update password"}</Button>
      </form>
    </section>
    <section className="rounded-2xl border bg-white p-4">
      <h2 className="font-bold">{pt ? "Seus dados e sua conta" : "Your data and account"}</h2>
      <p className="mt-2 text-sm text-slate-600">{pt ? "Baixe seu perfil, preferências e atividade. Para solicitar outros dados, correções ou exclusão, fale com o suporte." : "Download your profile, preferences and activity. Contact support to request additional records, corrections or deletion."}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button variant="outline" asChild><a href={resolveApiUrl("/api/v1/auth/activity-export/")}>{pt ? "Baixar minha atividade" : "Download my activity"}</a></Button>
        <Button variant="outline" asChild><Link href="/help/report">{pt ? "Solicitar dados ou exclusão" : "Request data or deletion"}</Link></Button>
      </div>
      <div className="mt-6 border-t pt-5">
        <h3 className="font-semibold">{pt ? "Desativar conta" : "Deactivate account"}</h3>
        <p id="deactivate-description" className="mt-2 text-sm text-slate-600">{pt ? "Você será desconectado, seu acesso será desativado e seus anúncios deixarão de aparecer. Mensagens e registros de suporte serão mantidos. Isso não exclui seus dados. Para reativação, entre em contato com o suporte." : "You will be signed out, account access disabled and your listings hidden. Messages and support records remain. This does not erase your data. Contact support for reactivation."}</p>
        <label className="mt-4 flex items-start gap-3 text-sm"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} aria-describedby="deactivate-description" className="mt-0.5 size-4 shrink-0" />{pt ? "Entendo e quero desativar minha conta." : "I understand and want to deactivate my account."}</label>
        {deactivate.isError && <p role="alert" className="mt-3 text-sm text-rose-700">{deactivate.error.message}</p>}
        <Button className="mt-4 bg-rose-700 hover:bg-rose-800" disabled={!confirmed || deactivate.isPending} onClick={() => deactivate.mutate()}>{pt ? "Desativar minha conta" : "Deactivate my account"}</Button>
      </div>
      <div className="mt-6 border-t pt-5">
        <h3 className="font-semibold">{pt ? "Solicitar exclusão da conta" : "Request account deletion"}</h3>
        <p id="deletion-description" className="mt-2 text-sm leading-6 text-slate-600">
          {pt
            ? "Esta solicitação é diferente da desativação temporária. Seu acesso será encerrado, seu perfil público será ocultado e suas preferências de marketing serão desligadas. Registros de pagamentos, pedidos, conversas, segurança e verificação podem ser retidos para análise e obrigações legais. A análise de retenção normalmente começa após 30 dias; a solicitação não significa exclusão imediata de todos os dados. Contate o suporte para acompanhar a solicitação."
            : "This is different from temporary deactivation. Your access will end, your public profile will be hidden, and marketing will be disabled. Payment, order, conversation, security and verification records may be retained for legal obligations and review. Retention review generally begins after 30 days; this request does not immediately erase every record. Contact support for updates."}
        </p>
        <form className="mt-4 grid gap-3" onSubmit={(event) => {
          event.preventDefault();
          if (deleteConfirmation === "DELETE") requestDeletion.mutate();
        }}>
          <label className="text-sm font-semibold">
            {pt ? 'Digite DELETE para confirmar' : 'Type DELETE to confirm'}
            <Input className="mt-1" autoComplete="off" value={deleteConfirmation}
              onChange={(event) => setDeleteConfirmation(event.target.value)}
              aria-describedby="deletion-description" required />
          </label>
          <label className="text-sm font-semibold">
            {pt ? "Senha atual (obrigatória para contas com senha)" : "Current password (required for password accounts)"}
            <Input className="mt-1" type="password" autoComplete="current-password"
              value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} />
          </label>
          {requestDeletion.isError && <p role="alert" className="text-sm text-rose-700">{requestDeletion.error.message}</p>}
          <Button type="submit" className="bg-rose-700 hover:bg-rose-800"
            disabled={requestDeletion.isPending || deleteConfirmation !== "DELETE"}>
            {pt ? "Solicitar exclusão da minha conta" : "Request deletion of my account"}
          </Button>
        </form>
      </div>
    </section>
  </div>;
}
