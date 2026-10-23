"use client";

import { useEffect } from "react";

export function PwaRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // Delay installation until after initial render to avoid competing with page load.
    const register = () => {
      void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((error) => {
        if (process.env.NODE_ENV !== "production") console.warn("Service worker registration failed", error);
      });
    };
    // A mobile device may have been offline during the first load.
    // Retry registration when connectivity returns without delaying rendering.
    if (document.readyState === "complete") {
      register();
    } else {
      window.addEventListener("load", register, { once: true });
    }
    window.addEventListener("online", register);
    return () => {
      window.removeEventListener("load", register);
      window.removeEventListener("online", register);
    };
  }, []);

  return null;
}
