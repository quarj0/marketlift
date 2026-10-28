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
  const [closeConfirmation, setCloseConfirmation] = useState("");
  const [closePassword, setClosePassword] = useState("");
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
  const close = useMutation({
    mutationFn: () => graphqlRequest(
      `mutation CloseMyAccount($confirmation: String!, $password: String!) {
        closeMyAccount(confirmation: $confirmation, currentPassword: $password)
      }`,
      { confirmation: closeConfirmation, password: closePassword },
    ),
    onSuccess: async () => {
      // Account closure invalidates sessions without deleting stored personal details.
      try { await logout(); } catch { /* backend session already invalidated */ }
      finally { router.replace("/account-closed"); }
    },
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
        <h3 className="font-semibold">{pt ? "Excluir conta (recuperável)" : "Delete account (recoverable)"}</h3>
        <p id="close-description" className="mt-2 text-sm leading-6 text-slate-600">
          {pt
            ? "Isso encerra o acesso à sua conta e oculta os seus anúncios. Seus dados pessoais, anúncios, mensagens e histórico de transações permanecem armazenados para recuperação, sujeitos à legislação aplicável. Você poderá recuperar a mesma conta por código enviado ao seu e-mail verificado. Nenhuma exclusão permanente de dados é agendada automaticamente. Renovação recorrente é cancelada quando aplicável."
            : "This closes account access and hides your listings. Your profile details, listings, messages and transaction history are retained for recovery, subject to applicable law. You can recover the same account using a code sent to your verified email. No automatic permanent data deletion is scheduled. Recurring renewals are cancelled when applicable."}
        </p>
        <form className="mt-4 grid gap-3" onSubmit={(event) => {
          event.preventDefault();
          if (closeConfirmation === "DELETE") close.mutate();
        }}>
          <label className="text-sm font-semibold">
            {pt ? "Digite DELETE para confirmar" : "Type DELETE to confirm"}
            <Input className="mt-1" value={closeConfirmation} onChange={event => setCloseConfirmation(event.target.value)}
              autoComplete="off" aria-describedby="close-description" required />
          </label>
          <label className="text-sm font-semibold">
            {pt ? "Senha atual (para contas com senha)" : "Current password (for password accounts)"}
            <Input className="mt-1" type="password" autoComplete="current-password"
              value={closePassword} onChange={event => setClosePassword(event.target.value)} />
          </label>
          {close.isError && <p role="alert" className="text-sm text-rose-700">{close.error.message}</p>}
          <Button type="submit" disabled={close.isPending || closeConfirmation !== "DELETE"}
            className="bg-rose-700 hover:bg-rose-800">
            {pt ? "Excluir minha conta (recuperável)" : "Delete my account (recoverable)"}
          </Button>
        </form>
      </div>
      <div className="mt-6 border-t pt-5">
        <h3 className="font-semibold">{pt ? "Solicitar exclusão permanente dos meus dados" : "Request permanent personal-data erasure"}</h3>
        <p id="deletion-description" className="mt-2 text-sm leading-6 text-slate-600">
          {pt
            ? "Esta é uma solicitação explícita para apagar os seus dados pessoais, diferente da exclusão recuperável da conta. Seu acesso será encerrado e a revisão de privacidade terá início. Registros exigidos por lei, como pagamentos, pedidos, segurança, disputas e verificações, podem precisar ser mantidos. Para solicitar o apagamento após já ter encerrado a conta, entre em contato com o suporte."
            : "This explicitly requests erasure of your personal information, separately from recoverable account deletion. Your access will end and privacy review will begin. Records required by law, including payments, orders, security, disputes and verification, may need to be retained. If you have already closed your account, contact support to request erasure."}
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
            {pt ? "Solicitar exclusão dos meus dados" : "Request erasure of my personal data"}
          </Button>
        </form>
      </div>
    </section>
  </div>;
}
