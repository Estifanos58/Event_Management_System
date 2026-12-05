"use client";

import { useEffect } from "react";
import { OfflineIndicator } from "@/components/pwa/offline-indicator";

export function PwaProvider() {
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      process.env.NODE_ENV === "test"
    ) {
      return;
    }

    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .catch(() => undefined);
  }, []);

  return <OfflineIndicator />;
}
