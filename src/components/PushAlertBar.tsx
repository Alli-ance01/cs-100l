"use client";

import { Bell, BellOff, Download, Filter, Smartphone } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { InstallAppModal, type InstallPlatform } from "@/components/InstallAppModal";
import { usePlatform } from "@/components/PlatformProvider";
import { useToast } from "@/components/ToastProvider";
import { Toggle } from "@/components/ui/Toggle";
import { getFriendlyErrorMessage } from "@/lib/errors";
import {
  detectDevicePushStatus,
  detectInstallPlatformFromUA,
  getDeferredInstallPrompt,
  isRunningStandalone,
  PUSH_UPDATED_EVENT,
  subscribeDeviceToPush,
  subscribeInstallPrompt,
  triggerNativeInstall,
  unsubscribeDeviceFromPush,
  type BeforeInstallPromptEvent,
  type PushDeviceStatus,
} from "@/lib/push-client";

interface PushAlertBarProps {
  selectedCourseIds: string[] | null;
  totalCoursesCount: number;
  onOpenFilter: () => void;
}

export function PushAlertBar({
  selectedCourseIds,
  totalCoursesCount,
  onOpenFilter,
}: PushAlertBarProps) {
  const toast = useToast();
  const { activeCohort, config } = usePlatform();
  const [status, setStatus] = useState<PushDeviceStatus>("checking");
  const [busy, setBusy] = useState(false);
  const [isStandalone, setIsStandalone] = useState(true);
  const [platform, setPlatform] = useState<InstallPlatform>("desktop");
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    null
  );
  const courseIdsRef = useRef<string[] | null>(selectedCourseIds);
  const scopeRef = useRef({ cohortId: activeCohort.id, facultyId: activeCohort.facultyId });

  useEffect(() => {
    courseIdsRef.current = selectedCourseIds;
  }, [selectedCourseIds]);

  useEffect(() => {
    scopeRef.current = { cohortId: activeCohort.id, facultyId: activeCohort.facultyId };
  }, [activeCohort.id, activeCohort.facultyId]);

  useEffect(() => {
    let cancelled = false;

    const refresh = async (syncExisting: boolean) => {
      if (typeof window === "undefined") return;
      const detectedPlatform = detectInstallPlatformFromUA(window.navigator.userAgent);
      const standalone = isRunningStandalone();
      if (!cancelled) {
        setPlatform(detectedPlatform);
        setIsStandalone(standalone);
        setInstallPrompt(getDeferredInstallPrompt());
      }
      const nextStatus = await detectDevicePushStatus(
        courseIdsRef.current,
        syncExisting,
        scopeRef.current
      );
      if (!cancelled) setStatus(nextStatus);
    };

    void refresh(true);

    const unsubInstall = subscribeInstallPrompt((ev) => {
      if (!cancelled) {
        setInstallPrompt(ev);
        if (!ev && isRunningStandalone()) setIsStandalone(true);
      }
    });

    const onPushUpdated = () => {
      void refresh(false);
    };
    window.addEventListener(PUSH_UPDATED_EVENT, onPushUpdated);

    return () => {
      cancelled = true;
      unsubInstall();
      window.removeEventListener(PUSH_UPDATED_EVENT, onPushUpdated);
    };
  }, [activeCohort.id]);

  const handleToggleAlerts = async (turnOn: boolean) => {
    setBusy(true);
    try {
      if (turnOn) {
        const res = await subscribeDeviceToPush(selectedCourseIds, {
          cohortId: activeCohort.id,
          facultyId: activeCohort.facultyId,
        });
        setStatus(res.status);
        if (res.status === "enabled") {
          toast.success("Instant alerts enabled on this device!");
        } else {
          toast.error("Notifications were blocked. Enable them in browser settings.");
        }
      } else {
        await unsubscribeDeviceFromPush();
        setStatus("prompt");
        toast.info("Instant alerts paused on this device.");
      }
    } catch (err) {
      toast.error(
        getFriendlyErrorMessage(
          err,
          turnOn ? "Failed to enable push alerts." : "Failed to pause push alerts."
        )
      );
    } finally {
      setBusy(false);
    }
  };

  const handleInstallClick = async () => {
    if (installPrompt) {
      const outcome = await triggerNativeInstall();
      if (outcome === "accepted") {
        setInstallPrompt(null);
        setIsStandalone(true);
        toast.success(`${config.brandName || "2k31FOC"} installed to your home screen!`);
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
      <div className="cs-surface flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5">
        <button
          type="button"
          onClick={onOpenFilter}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-[0.98] dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08]"
        >
          <Filter className="h-3.5 w-3.5 text-slate-500 dark:text-amber-400" />
          Courses:{" "}
          <span className="font-bold text-slate-950 dark:text-white">{filterLabel}</span>
        </button>

        <div className="flex items-center gap-2">
          {showInstallPill ? (
            <button
              type="button"
              onClick={handleInstallClick}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50/80 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08]"
              title={`Install ${config.brandName || "2k31FOC"} to Home Screen`}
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-300 active:scale-95"
            >
              <Smartphone className="h-3.5 w-3.5" />
              Install for Alerts
            </button>
          ) : null}

          {status === "prompt" || status === "enabled" ? (
            <div className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5 dark:border-white/10 dark:bg-white/[0.04]">
              <Bell
                className={`h-3.5 w-3.5 ${
                  status === "enabled"
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-slate-400"
                }`}
              />
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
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
