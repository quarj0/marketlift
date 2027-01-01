"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/providers/locale-provider";

// Keep a stale tab usable. Network failures, offline HTML and missing endpoints
// on older deployments are not evidence of a newer version.
export function useDeploymentUpdate(enabled = true) {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    const current = process.env.MARKETLIFT_BUILD_ID;
    if (!enabled || !current) return;
    let request: AbortController | undefined;

    async function check() {
      if (request || document.visibilityState !== "visible" || !navigator.onLine) return;
      request = new AbortController();
      try {
        const response = await fetch("/app-version", {
          cache: "no-store",
          signal: request.signal,
        });
        if (!response.ok || !response.headers.get("content-type")?.startsWith("text/plain")) return;
        const version = (await response.text()).trim();
        if (!request.signal.aborted && /^[a-f0-9-]{36}$/i.test(version)) {
          setAvailable(version !== current);
        }
      } catch {
        // Retry on the next foreground check.
      } finally {
        request = undefined;
      }
    }

    void check();
    const interval = window.setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    window.addEventListener("focus", check);
    return () => {
      request?.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
      window.removeEventListener("focus", check);
    };
  }, [enabled]);

  return enabled && available;
}

export function DeploymentUpdate({
  onUpdate, disabled, error,
}: {
  onUpdate?: () => void;
  disabled?: boolean;
  error?: string;
}) {
  const { locale } = useLocale();
  const pt = locale === "pt-BR";

  return (
    <aside className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber-50 px-4 py-2 text-sm text-amber-950">
      <span role="status">
        {pt ? "Uma nova versão do Marketlift está disponível." : "A new version of Marketlift is available."}
        {!onUpdate && (pt ? " Termine a edição antes de atualizar." : " Finish editing before updating.")}
      </span>
      {onUpdate && (
        <button type="button" className="font-semibold underline disabled:opacity-50" onClick={onUpdate} disabled={disabled}>
          {pt ? "Atualizar agora" : "Update now"}
        </button>
      )}
      {error && <span role="alert">{error}</span>}
    </aside>
  );
}
