"use client";

import { Bell, BellOff, Download, Filter, Smartphone } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { InstallAppModal, type InstallPlatform } from "@/components/InstallAppModal";
import { useToast } from "@/components/ToastProvider";
import { Toggle } from "@/components/ui/Toggle";
import { getFriendlyErrorMessage } from "@/lib/errors";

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

function detectPlatform(): InstallPlatform {
  if (typeof window === "undefined") return "desktop";
  const ua = window.navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua)) return "ios";
  if (/SamsungBrowser/i.test(ua)) return "samsung";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

export function PushAlertBar({
  selectedCourseIds,
  totalCoursesCount,
  onOpenFilter,
}: PushAlertBarProps) {
  const toast = useToast();
  const [status, setStatus] = useState<
    "checking" | "unsupported" | "ios_install" | "prompt" | "enabled" | "denied"
  >("checking");
  const [busy, setBusy] = useState(false);
  const [isStandalone, setIsStandalone] = useState(true);
  const [platform, setPlatform] = useState<InstallPlatform>("desktop");
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    null
  );
  const courseIdsRef = useRef<string[] | null>(selectedCourseIds);

  useEffect(() => {
    courseIdsRef.current = selectedCourseIds;
  }, [selectedCourseIds]);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setInstallPrompt(null);
      setIsStandalone(true);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function detectPushStatus() {
      if (typeof window === "undefined") return;

      const detectedPlatform = detectPlatform();
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        ("standalone" in window.navigator &&
          (window.navigator as Navigator & { standalone?: boolean }).standalone === true);

      if (!cancelled) {
        setPlatform(detectedPlatform);
        setIsStandalone(standalone);
      }

      if (detectedPlatform === "ios" && !standalone) {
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
          await fetch("/api/push/subscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              subscription: sub.toJSON(),
              courseIds: courseIdsRef.current,
            }),
          }).catch(() => undefined);

          if (!cancelled) setStatus("enabled");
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

  const handleToggleAlerts = async (turnOn: boolean) => {
    if (turnOn) {
      const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!vapidKey) {
        toast.error("Push alerts are not configured on this server yet.");
        return;
      }

      setBusy(true);
      try {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          setStatus("denied");
          toast.error("Notifications were blocked. Enable them in browser settings.");
          return;
        }

        let reg = await navigator.serviceWorker.getRegistration("/");
        if (!reg) {
          reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        }
        await navigator.serviceWorker.ready;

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
          throw new Error(json.error || "Could not enable alerts on this device.");
        }

        setStatus("enabled");
        toast.success("Instant alerts enabled on this device!");
      } catch (err) {
        toast.error(getFriendlyErrorMessage(err, "Failed to enable push alerts."));
      } finally {
        setBusy(false);
      }
    } else {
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
        toast.info("Instant alerts paused on this device.");
      } catch (err) {
        toast.error(getFriendlyErrorMessage(err, "Failed to pause push alerts."));
      } finally {
        setBusy(false);
      }
    }
  };

  const handleInstallClick = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstallPrompt(null);
        setIsStandalone(true);
        toast.success("CSDesk installed to your home screen!");
      }
      return;
    }
    setInstallModalOpen(true);
  };

  const filterLabel =
    selectedCourseIds === null
      ? `All (${totalCoursesCount})`
      : `${selectedCourseIds.length} Selected`;

  const showInstallPill =
    !isStandalone &&
    status !== "ios_install" &&
    (Boolean(installPrompt) || platform === "android" || platform === "samsung");

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={onOpenFilter}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-800 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <Filter className="h-3.5 w-3.5 text-slate-500 dark:text-amber-400" />
          Courses:{" "}
          <span className="text-slate-950 dark:text-white">{filterLabel}</span>
        </button>

        <div className="flex items-center gap-2">
          {showInstallPill ? (
            <button
              type="button"
              onClick={handleInstallClick}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              title="Install CSDesk to Home Screen"
            >
              <Download className="h-3.5 w-3.5 text-amber-500" />
              <span>Install</span>
            </button>
          ) : null}

          {status === "checking" ? (
            <span className="h-7 w-24 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
          ) : null}

          {status === "ios_install" ? (
            <button
              type="button"
              onClick={() => setInstallModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 transition hover:bg-amber-300"
            >
              <Smartphone className="h-3.5 w-3.5" />
              Install for Alerts
            </button>
          ) : null}

          {status === "prompt" || status === "enabled" ? (
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800/70">
              <Bell
                className={`h-3.5 w-3.5 ${
                  status === "enabled"
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-slate-400"
                }`}
              />
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Alerts
              </span>
              <Toggle
                size="sm"
                checked={status === "enabled"}
                loading={busy}
                onChange={handleToggleAlerts}
              />
            </div>
          ) : null}

          {status === "denied" ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
              <BellOff className="h-3.5 w-3.5" />
              Blocked
            </span>
          ) : null}

          {status === "unsupported" ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <BellOff className="h-3.5 w-3.5" />
              HTTPS required
            </span>
          ) : null}
        </div>
      </div>

      <InstallAppModal
        open={installModalOpen}
        platform={platform}
        onClose={() => setInstallModalOpen(false)}
      />
    </>
  );
}
