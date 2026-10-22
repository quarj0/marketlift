"use client";

import { useEffect } from "react";

export function PwaRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    // Network interruptions are common on mobile. Retry registration when
    // connectivity returns instead of silently leaving the PWA uninstalled.
    const register = () => {
      void navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch((error: unknown) => {
          console.warn("Marketlift service worker registration failed:", error);
        });
    };

    register();
    window.addEventListener("online", register);
    return () => window.removeEventListener("online", register);
  }, []);

  return null;
}
