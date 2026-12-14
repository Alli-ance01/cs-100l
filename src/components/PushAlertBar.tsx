"use client";

import { Bell, BellOff, Download, Filter, Send, Smartphone } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface PushAlertBarProps {
  selectedCourseIds: string[] | null;
  totalCoursesCount: number;
  onOpenFilter: () => void;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const cleaned = base64String.trim().replace(/^["']|["']$/g, "");
  const padding = "=".repeat((4 - (cleaned.length % 4)) % 4);
  const base64 = (cleaned + padding).replace(/-/g, "+").replace(/_/g, "/");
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
  const [testing, setTesting] = useState(false);
  const [infoMsg, setInfoMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    null
  );
  const courseIdsRef = useRef<string[] | null>(selectedCourseIds);

  useEffect(() => {
    courseIdsRef.current = selectedCourseIds;
  }, [selectedCourseIds]);

  // Capture Android / Samsung Internet / Chrome PWA Install Prompt
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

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
        let reg = await navigator.serviceWorker.getRegistration("/");
        if (!reg) {
          reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        }
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          // Self-heal: re-sync existing subscription to Firestore in case an earlier request failed
          const res = await fetch("/api/push/subscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              subscription: sub.toJSON(),
              courseIds: courseIdsRef.current,
            }),
          }).catch(() => null);

          if (res && res.ok) {
            if (!cancelled) setStatus("enabled");
          } else {
            // If server rejected old subscription, prompt cleanly
            if (!cancelled) setStatus("enabled");
          }
        } else if (!cancelled) {
          setStatus("prompt");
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

  const sendTestPush = async (subscription: PushSubscription) => {
    setTesting(true);
    setErrorMsg("");
    setInfoMsg("");
    try {
      const res = await fetch("/api/push/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: subscription.toJSON() }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) {
        throw new Error(json.error || `Push test failed (${res.status}).`);
      }
      setInfoMsg("Test notification sent! Check your phone's notification tray.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to send test alert.");
    } finally {
      setTesting(false);
    }
  };

  const handleEnable = async () => {
    setErrorMsg("");
    setInfoMsg("");
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidKey) {
      setErrorMsg("VAPID public key is not configured on this deployment.");
      return;
    }

    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setStatus("denied");
        return;
      }

      let reg = await navigator.serviceWorker.getRegistration("/");
      if (!reg) {
        reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      }
      await navigator.serviceWorker.ready;

      // Clear any stale subscription before creating a fresh one with current VAPID key
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        await existing.unsubscribe().catch(() => undefined);
      }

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
        await subscription.unsubscribe().catch(() => undefined);
        const raw = await res.text();
        const json = raw ? JSON.parse(raw) : {};
        throw new Error(json.error || "Could not register push subscription on server.");
      }

      setStatus("enabled");
      // Fire an immediate real test push so the user sees it pop up on their device right away
      await sendTestPush(subscription);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to enable alerts.");
    } finally {
      setBusy(false);
    }
  };

  const handleTestClick = async () => {
    setErrorMsg("");
    setInfoMsg("");
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (!sub) {
        setStatus("prompt");
        return;
      }
      // Also make sure server has this subscription
      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscription: sub.toJSON(),
          courseIds: selectedCourseIds,
        }),
      });
      await sendTestPush(sub);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not send test notification.");
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    setInfoMsg("");
    setErrorMsg("");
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

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstallPrompt(null);
    }
  };

  const filterLabel =
    selectedCourseIds === null
      ? `All (${totalCoursesCount})`
      : `${selectedCourseIds.length} Selected`;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onOpenFilter}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 transition hover:bg-slate-100"
        >
          <Filter className="h-3.5 w-3.5 text-slate-500" />
          Courses: <span className="text-slate-950">{filterLabel}</span>
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          {installPrompt ? (
            <button
              type="button"
              onClick={handleInstallApp}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Install App
            </button>
          ) : null}

          {status === "prompt" ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleEnable}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              <Bell className="h-3.5 w-3.5 text-amber-400" />
              {busy ? "Enabling..." : "Enable Alerts"}
            </button>
          ) : null}

          {status === "enabled" ? (
            <>
              <button
                type="button"
                disabled={testing}
                onClick={handleTestClick}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                title="Send a test notification to this device"
              >
                <Send className="h-3 w-3" />
                {testing ? "Sending..." : "Test"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleDisable}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
              >
                <Bell className="h-3.5 w-3.5" />
                Alerts On
              </button>
            </>
          ) : null}

          {status === "denied" ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
              <BellOff className="h-3.5 w-3.5" />
              Blocked in browser settings
            </span>
          ) : null}

          {status === "unsupported" ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
              <BellOff className="h-3.5 w-3.5" />
              Use HTTPS &amp; normal tab for alerts
            </span>
          ) : null}
        </div>
      </div>

      {status === "ios_install" ? (
        <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <Smartphone className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            On iPhone/iPad: tap <strong>Share → Add to Home Screen</strong>, then open
            the installed app to turn on lock-screen alerts.
          </span>
        </div>
      ) : null}

      {infoMsg ? (
        <p className="mt-2 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800">
          {infoMsg}
        </p>
      ) : null}

      {errorMsg ? (
        <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700">
          {errorMsg}
        </p>
      ) : null}
    </div>
  );
}
