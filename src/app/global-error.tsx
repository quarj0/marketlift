"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { Sentry.captureException(error); }, [error]);
  return (
    <html lang="en">
      <body style={{ fontFamily: "Arial, sans-serif", padding: "2rem", color: "#071b3b", background: "#f8fafc" }}>
        <main style={{ maxWidth: "32rem", margin: "10vh auto" }}>
          <h1>This page couldn’t load</h1>
          <p>Please try again. If this continues, contact support.</p>
          <button type="button" onClick={() => reset()} style={{ padding: ".75rem 1rem", marginRight: "1rem" }}><span>Try again</span></button>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- Full navigation must work even when the root router has failed. */}
          <a href="/">Home</a>
        </main>
      </body>
    </html>
  );
}
