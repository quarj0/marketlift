"use client";

import Link from "next/link";
import { BellRing, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";

type SaveSearchAlertProps = {
  signedIn: boolean;
  pending: boolean;
  saved: boolean;
  failed: boolean;
  portuguese: boolean;
  returnTo: string;
  onSave: () => void;
};

const copy = (portuguese: boolean) => ({
  save: portuguese ? "Salvar busca" : "Save search",
  saving: portuguese ? "Salvando…" : "Saving…",
  saved: portuguese ? "Alerta ativo" : "Alert active",
  signIn: portuguese ? "Entrar" : "Sign in",
  createAccount: portuguese ? "Criar conta para receber alertas" : "Create account for alerts",
  failed: portuguese
    ? "Não foi possível salvar o alerta. Tente novamente."
    : "Couldn’t save the alert. Please try again.",
});

export function SaveSearchButton({
  signedIn,
  pending,
  saved,
  failed,
  portuguese,
  returnTo,
  onSave,
}: SaveSearchAlertProps) {
  const text = copy(portuguese);

  if (!signedIn) {
    return (
      <Button variant="outline" asChild>
        <Link href={`/login?returnTo=${encodeURIComponent(returnTo)}`}>
          <BellRing className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">{text.save}</span>
          <span className="sr-only sm:hidden">{text.save}</span>
        </Link>
      </Button>
    );
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={pending || saved}
        onClick={onSave}
        aria-label={saved ? text.saved : text.save}
      >
        {saved ? (
          <CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" />
        ) : (
          <BellRing className="size-4" aria-hidden="true" />
        )}
        <span className="hidden sm:inline">
          {saved ? text.saved : pending ? text.saving : text.save}
        </span>
      </Button>
      {failed && (
        <span role="alert" className="sr-only">
          {text.failed}
        </span>
      )}
    </>
  );
}

export function SaveSearchCard({
  signedIn,
  pending,
  saved,
  failed,
  portuguese,
  returnTo,
  onSave,
}: SaveSearchAlertProps) {
  const text = copy(portuguese);

  return (
    <div className="mx-auto mt-8 flex max-w-xl gap-4 rounded-2xl border border-brand-100 bg-brand-50/60 p-4 text-left sm:p-5">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-brand-700 shadow-sm">
        {saved ? (
          <CheckCircle2 className="size-5" aria-hidden="true" />
        ) : (
          <BellRing className="size-5" aria-hidden="true" />
        )}
      </span>
      <div className="min-w-0">
        <p className="font-semibold text-slate-900">
          {saved
            ? portuguese
              ? "Alerta salvo"
              : "Alert saved"
            : portuguese
              ? "Quer saber quando aparecer?"
              : "Want to know when it appears?"}
        </p>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          {saved
            ? portuguese
              ? "Avisaremos quando um novo anúncio corresponder a esta busca."
              : "We’ll notify you when a new listing matches this search."
            : portuguese
              ? "Salve esta busca e o Marketlift avisará quando um novo anúncio corresponder aos mesmos termos e filtros."
              : "Save this search and Marketlift will notify you when a new listing matches the same terms and filters."}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {signedIn ? (
            <Button type="button" disabled={pending || saved} onClick={onSave}>
              <BellRing className="size-4" aria-hidden="true" />
              {saved ? text.saved : pending ? text.saving : portuguese ? "Avise-me" : "Notify me"}
            </Button>
          ) : (
            <>
              <Button asChild>
                <Link href={`/register?returnTo=${encodeURIComponent(returnTo)}`}>
                  {text.createAccount}
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href={`/login?returnTo=${encodeURIComponent(returnTo)}`}>
                  {text.signIn}
                </Link>
              </Button>
            </>
          )}
        </div>
        {failed && (
          <p role="alert" className="mt-3 text-sm font-semibold text-rose-700">
            {text.failed}
          </p>
        )}
      </div>
    </div>
  );
}
