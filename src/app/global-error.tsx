"use client";

import { useEffect, useRef, useState } from "react";
import * as Sentry from "@sentry/nextjs";
import { captureGlobalErrorReference, classifyGlobalError, globalErrorDiagnosticTags, retryGlobalError } from "@/lib/global-error-diagnostics";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const captured = useRef<{ error: Error; reference?: string } | undefined>(undefined);
  const [diagnostic, setDiagnostic] = useState<{ error: Error; reference?: string }>();
  useEffect(() => {
    if (captured.current?.error !== error) {
      const reference = captureGlobalErrorReference(error, () => {
        if (!Sentry.getClient()?.getOptions().dsn) return undefined;
        const tags = globalErrorDiagnosticTags({
          pathname: window.location.pathname,
          viewportWidth: window.innerWidth,
          userAgent: navigator.userAgent,
          buildId: process.env.MARKETLIFT_BUILD_ID,
          release: process.env.NEXT_PUBLIC_SENTRY_RELEASE,
          digest: error.digest,
        });
        tags.failure_kind = classifyGlobalError(error);
        return Sentry.withScope((scope) => {
          scope.setTags(tags);
          return Sentry.captureException(error);
        });
      });
      captured.current = { error, reference };
    }
    const result = captured.current;
    // This identifies an attempted report, not guaranteed Sentry ingestion.
    const timer = window.setTimeout(() => setDiagnostic(result), 0);
    return () => window.clearTimeout(timer);
  }, [error]);
  const reference = diagnostic?.error === error ? diagnostic.reference : undefined;
  return (
    <html lang="en">
      <body style={{ fontFamily: "Arial, sans-serif", padding: "2rem", color: "#071b3b", background: "#f8fafc" }}>
        <main style={{ maxWidth: "32rem", margin: "10vh auto" }}>
          <h1>This page couldn’t load</h1>
          <p>Please try again. If this continues, contact support.</p>
          {reference && <p>Reference: <code>{reference}</code></p>}
          <button type="button" onClick={() => retryGlobalError(error, reset, () => window.location.reload())} style={{ padding: ".75rem 1rem", marginRight: "1rem" }}><span>Try again</span></button>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Full navigation must work even when the root router has failed. */}
          <a href="/">Home</a>
        </main>
      </body>
    </html>
  );
}
