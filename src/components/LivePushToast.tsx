"use client";

import { BellRing, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

interface PushMessagePayload {
  title: string;
  body: string;
  url?: string;
}

export function LivePushToast() {
  const [toast, setToast] = useState<PushMessagePayload | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    let timer: ReturnType<typeof setTimeout> | null = null;

    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type !== "CS100L_PUSH_RECEIVED") return;
      const payload = event.data.payload as PushMessagePayload;
      setToast(payload);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setToast(null), 9000);
    };

    navigator.serviceWorker.addEventListener("message", handleMessage);
    return () => {
      navigator.serviceWorker.removeEventListener("message", handleMessage);
      if (timer) clearTimeout(timer);
    };
  }, []);

  if (!toast) return null;

  return (
    <div className="fixed inset-x-3 top-3 z-50 mx-auto max-w-md animate-bounce-once">
      <div className="flex items-start gap-3 rounded-2xl border-2 border-amber-400 bg-slate-900 p-4 text-white shadow-2xl">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-slate-950">
          <BellRing className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-extrabold uppercase tracking-wide text-amber-300">
            Live Alert
          </div>
          <div className="mt-0.5 text-sm font-bold leading-snug">{toast.title}</div>
          <p className="mt-0.5 text-xs text-slate-300">{toast.body}</p>
          {toast.url ? (
            <Link
              href={toast.url}
              onClick={() => setToast(null)}
              className="mt-2 inline-block text-xs font-bold text-amber-300 underline"
            >
              View Update →
            </Link>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => setToast(null)}
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          aria-label="Dismiss live alert"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
