"use client";

import { useEffect } from "react";
import { initInstallPromptCapture } from "@/lib/push-client";

export function SwRegistrar() {
  useEffect(() => {
    initInstallPromptCapture();
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .catch((err) => console.warn("Service worker registration failed:", err));
  }, []);

  return null;
}
