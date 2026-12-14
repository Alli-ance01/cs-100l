"use client";

import { Bell, BellOff, Filter, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";

interface PushAlertBarProps {
  selectedCourseIds: string[] | null;
  totalCoursesCount: number;
  onOpenFilter: () => void;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function PushAlertBar({
  selectedCourseIds,
  totalCoursesCount,
  onOpenFilter,
}: PushAlertBarProps) {
  const [status, setStatus] = useState<
    "checking" | "unsupported" | "ios_install" | "prompt" | "enabled" | "denied"
  >("checking");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function detectPushStatus() {
      if (typeof window === "undefined") return;

      const ua = window.navigator.userAgent;
      const isIOS = /iPad|iPhone|iPod/.test(ua);
      const isStandalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        ("standalone" in window.navigator &&
          (window.navigator as Navigator & { standalone?: boolean }).standalone === true);

      if (isIOS && !isStandalone) {
        if (!cancelled) setStatus("ios_install");
        return;
      }

      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        if (!cancelled) setStatus("unsupported");
        return;
      }

      if (Notification.permission === "denied") {
        if (!cancelled) setStatus("denied");
        return;
      }

      try {
        const reg = await navigator.serviceWorker.getRegistration("/");
        if (reg) {
          const sub = await reg.pushManager.getSubscription();
          if (!cancelled) setStatus(sub ? "enabled" : "prompt");
        } else {
          const registered = await navigator.serviceWorker.register("/sw.js", {
            scope: "/",
          });
          const sub = await registered.pushManager.getSubscription();
          if (!cancelled) setStatus(sub ? "enabled" : "prompt");
        }
      } catch {
        if (!cancelled) setStatus("prompt");
      }
    }

    void detectPushStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleEnable = async () => {
    setErrorMsg("");
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidKey) {
      setErrorMsg("VAPID public key is not configured yet.");
      return;
    }

    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setStatus("denied");
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
      });

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscription: subscription.toJSON(),
          courseIds: selectedCourseIds,
        }),
      });

      if (!res.ok) {
        throw new Error("Could not register push subscription.");
      }

      setStatus("enabled");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to enable alerts.");
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setStatus("prompt");
    } finally {
      setBusy(false);
    }
  };

  const filterLabel =
    selectedCourseIds === null
      ? `All Courses (${totalCoursesCount})`
      : `${selectedCourseIds.length} Selected`;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onOpenFilter}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
        >
          <Filter className="h-3.5 w-3.5 text-slate-500" />
          My Courses: <span className="text-slate-950">{filterLabel}</span>
        </button>

        {status === "prompt" ? (
          <button
            type="button"
            disabled={busy}
            onClick={handleEnable}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Bell className="h-3.5 w-3.5 text-amber-400" />
            {busy ? "Enabling..." : "Enable Instant Alerts"}
          </button>
        ) : null}

        {status === "enabled" ? (
          <button
            type="button"
            disabled={busy}
            onClick={handleDisable}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
          >
            <Bell className="h-3.5 w-3.5" />
            Alerts On
          </button>
        ) : null}

        {status === "denied" ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
            <BellOff className="h-3.5 w-3.5" />
            Notifications blocked in browser
          </span>
        ) : null}

        {status === "unsupported" ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
            <BellOff className="h-3.5 w-3.5" />
            Push unavailable (use HTTPS &amp; normal tab)
          </span>
        ) : null}
      </div>

      {status === "ios_install" ? (
        <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <Smartphone className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            On iPhone/iPad: tap <strong>Share → Add to Home Screen</strong> to enable
            instant lock-screen push alerts.
          </span>
        </div>
      ) : null}

      {errorMsg ? (
        <p className="mt-2 text-xs font-semibold text-rose-600">{errorMsg}</p>
      ) : null}
    </div>
  );
}
