"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { DeploymentUpdate, useDeploymentUpdate } from "@/components/deployment-update";

export function PwaRegister() {
  const pathname = usePathname();
  const available = useDeploymentUpdate(pathname?.replace(/\/$/, "") !== "/selling/listings/new");
  const editingListing = /^\/selling\/listings\/[^/]+\/edit\/?$/.test(pathname ?? "");
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // Delay installation until after initial render to avoid competing with page load.
    const register = () => {
      void navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch((error) => {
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

  if (!available) return null;
  return <DeploymentUpdate onUpdate={editingListing ? undefined : () => window.location.reload()} />;
}
