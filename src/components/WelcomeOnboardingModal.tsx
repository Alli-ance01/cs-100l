"use client";

import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Share,
  Smartphone,
  Sparkles,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BrandLogo } from "@/components/BrandLogo";
import type { InstallPlatform } from "@/components/InstallAppModal";
import { usePlatform } from "@/components/PlatformProvider";
import { useToast } from "@/components/ToastProvider";
import { getFriendlyErrorMessage } from "@/lib/errors";
import {
  detectDevicePushStatus,
  detectInAppBrowserFromUA,
  detectInstallPlatformFromUA,
  getDeferredInstallPrompt,
  isRunningStandalone,
  subscribeDeviceToPush,
  subscribeInstallPrompt,
  triggerNativeInstall,
  type BeforeInstallPromptEvent,
  type PushDeviceStatus,
} from "@/lib/push-client";
import type { Course } from "@/lib/types";

const ONBOARDED_KEY = "csdesk_onboarded_v1";

interface WelcomeOnboardingModalProps {
  courses: Course[];
  selectedCourseIds: string[] | null;
  onChangeCourses: (ids: string[] | null) => void;
}

const MANUAL_STEPS: Record<InstallPlatform, { label: string; steps: string[] }> = {
  ios: {
    label: "iPhone / iPad (Safari)",
    steps: [
      "Tap the Share icon (↑) at the bottom of Safari.",
      'Scroll down and tap "Add to Home Screen", then tap Add.',
      "Open the new 2k31FOC icon from your Home Screen to activate alerts.",
    ],
  },
  samsung: {
    label: "Samsung Internet",
    steps: [
      "Tap the Menu (≡) at the bottom-right or the ↓ icon in the address bar.",
      'Tap "Add page to" → "Home screen", then confirm Add.',
    ],
  },
  android: {
    label: "Android Browser",
    steps: [
      "Tap the browser menu (⋮) in the top-right corner.",
      'Tap "Install app" or "Add to Home screen" and confirm.',
    ],
  },
  desktop: {
    label: "Desktop Browser",
    steps: [
      "Click the Install icon at the right edge of your browser address bar.",
      'Click "Install" to launch 2k31FOC like a standalone app.',
    ],
  },
};

export function WelcomeOnboardingModal({
  courses,
  selectedCourseIds,
  onChangeCourses,
}: WelcomeOnboardingModalProps) {
  const toast = useToast();
  const {
    config,
    departments,
    publicCohorts,
    multiDeptActive,
    activeCohort,
    activeDepartment,
    setSelectedCohortId,
  } = usePlatform();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [platform, setPlatform] = useState<InstallPlatform>("desktop");
  const [inAppBrowser, setInAppBrowser] = useState<string | null>(null);
  const [standalone, setStandalone] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    null
  );
  const [showManualSteps, setShowManualSteps] = useState(false);
  const [pushStatus, setPushStatus] = useState<PushDeviceStatus>("checking");
  const [installing, setInstalling] = useState(false);
  const [enablingPush, setEnablingPush] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const selectedRef = useRef<string[] | null>(selectedCourseIds);
  useEffect(() => {
    selectedRef.current = selectedCourseIds;
  }, [selectedCourseIds]);

  const finishOnboarding = useCallback(() => {
    setOpen(false);
    try {
      window.localStorage.setItem(ONBOARDED_KEY, "1");
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let openTimer: ReturnType<typeof setTimeout> | null = null;

    const unsubInstall = subscribeInstallPrompt((ev) => {
      if (!cancelled) setInstallPrompt(ev);
    });

    async function init() {
      if (typeof window === "undefined") return;
      try {
        if (window.localStorage.getItem(ONBOARDED_KEY) === "1") return;
      } catch {
        return;
      }

      const ua = window.navigator.userAgent;
      const detectedPlatform = detectInstallPlatformFromUA(ua);
      const detectedInApp = detectInAppBrowserFromUA(ua);
      const isStandaloneNow = isRunningStandalone();
      const status = await detectDevicePushStatus(selectedRef.current, false);

      if (cancelled) return;

      if (status === "enabled") {
        try {
          window.localStorage.setItem(ONBOARDED_KEY, "1");
        } catch {
          // ignore
        }
        return;
      }

      const deferred = getDeferredInstallPrompt();
      setPlatform(detectedPlatform);
      setInAppBrowser(detectedInApp);
      setStandalone(isStandaloneNow);
      setInstallPrompt(deferred);
      setPushStatus(status);
      setShowManualSteps(detectedPlatform === "ios");

      if (isStandaloneNow) {
        setStep(3);
      }

      openTimer = setTimeout(() => {
        if (!cancelled) setOpen(true);
      }, 400);
    }

    void init();

    return () => {
      cancelled = true;
      unsubInstall();
      if (openTimer) clearTimeout(openTimer);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") finishOnboarding();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, finishOnboarding]);

  const activeCourses = useMemo(
    () => courses.filter((c) => c.active),
    [courses]
  );

  const toggleCourse = (courseId: string) => {
    const allIds = activeCourses.map((c) => c.id);
    if (selectedCourseIds === null) {
      const next = allIds.filter((id) => id !== courseId);
      onChangeCourses(next.length > 0 ? next : allIds);
      return;
    }
    const exists = selectedCourseIds.includes(courseId);
    const next = exists
      ? selectedCourseIds.filter((id) => id !== courseId)
      : [...selectedCourseIds, courseId];
    if (next.length === 0 || next.length === allIds.length) {
      onChangeCourses(null);
    } else {
      onChangeCourses(next);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedUrl(true);
      toast.success("Link copied! Paste it into Chrome or Safari.");
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      toast.error("Could not copy link.");
    }
  };

  const handleInstallAction = async () => {
    if (installPrompt) {
      setInstalling(true);
      try {
        const outcome = await triggerNativeInstall();
        if (outcome === "accepted") {
          setStandalone(true);
          setInstallPrompt(null);
          toast.success(`${config.brandName || "2k31FOC"} installed to your Home Screen!`);
          setStep(3);
        }
      } finally {
        setInstalling(false);
      }
      return;
    }

    setShowManualSteps(true);
    toast.info(`Follow the quick steps below for ${MANUAL_STEPS[platform].label}.`);
  };

  const handleEnableAlerts = async () => {
    setEnablingPush(true);
    try {
      const res = await subscribeDeviceToPush(selectedCourseIds, {
        cohortId: activeCohort.id,
        facultyId: activeCohort.facultyId,
      });
      setPushStatus(res.status);
      if (res.status === "enabled") {
        toast.success("You're all set! Instant class alerts are live.");
        setTimeout(() => {
          finishOnboarding();
        }, 900);
      } else {
        toast.error("Notifications were blocked. Allow them in browser settings anytime.");
      }
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "Could not enable alerts right now."));
    } finally {
      setEnablingPush(false);
    }
  };

  if (!open || typeof document === "undefined") return null;

  const manualGuide = MANUAL_STEPS[platform];

  return createPortal(
    <div
      className="animate-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      onClick={finishOnboarding}
    >
      <div
        className="animate-modal-enter cs-surface max-h-[88vh] w-full max-w-[420px] overflow-y-auto rounded-3xl p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Progress Dots + Skip */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {([1, 2, 3] as const).map((n) => (
              <span
                key={n}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  step === n
                    ? "w-6 bg-slate-900 dark:bg-amber-400"
                    : step > n
                    ? "w-2 bg-emerald-500"
                    : "w-2 bg-slate-200 dark:bg-slate-700"
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={finishOnboarding}
            className="inline-flex items-center gap-1 rounded-xl px-2 py-1 text-xs font-semibold text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/[0.06] dark:hover:text-slate-200"
            aria-label="Skip setup"
          >
            <span>Skip</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div key={step} className="animate-page-enter mt-5">
          {/* STEP 1: WELCOME & COURSES */}
          {step === 1 ? (
            <div className="space-y-5">
              <div className="flex flex-col items-center text-center">
                <BrandLogo size="md" showSubtitle={false} />
                <h2 className="mt-4 text-xl font-bold tracking-[-0.025em] text-slate-900 dark:text-white">
                  Welcome to {config.brandName || "2k31FOC"}
                </h2>
                <p className="mt-1.5 max-w-[320px] text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {multiDeptActive
                    ? `Your live hub for UI ${activeDepartment.name} ${activeCohort.level}L — class links, PDFs, deadlines, and OpenDesk.`
                    : "Your live hub for UI Faculty of Computing 100L — virtual class links, PDFs, deadlines, and OpenDesk."}
                </p>
              </div>

              {multiDeptActive ? (
                <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/[0.07] dark:bg-white/[0.02]">
                  <div className="text-center text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Choose Your Department
                  </div>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {publicCohorts.map((coh) => {
                      const dept = departments.find((d) => d.id === coh.departmentId);
                      const active = activeCohort.id === coh.id;
                      return (
                        <button
                          key={coh.id}
                          type="button"
                          onClick={() => setSelectedCohortId(coh.id)}
                          className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11.5px] font-semibold transition active:scale-95 ${
                            active
                              ? "bg-slate-900 text-amber-400 dark:bg-amber-400 dark:text-slate-950"
                              : "border border-slate-200 bg-white text-slate-600 hover:text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300"
                          }`}
                        >
                          {active ? <Check className="h-3 w-3" /> : null}
                          <span>{dept?.name || coh.shortLabel}</span>
                          {coh.level !== 100 ? (
                            <span className="font-mono text-[10px] opacity-80">
                              {coh.level}L
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {inAppBrowser ? (
                <div className="rounded-2xl border border-amber-300/70 bg-amber-50/90 p-3.5 text-center dark:border-amber-500/30 dark:bg-amber-500/10">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-950 dark:text-amber-200">
                    <ExternalLink className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    Opened inside {inAppBrowser}
                  </div>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-amber-900/80 dark:text-amber-200/80">
                    Tap <strong>⋮</strong> (top right) →{" "}
                    <strong>Open in Chrome / Safari</strong> for 1-tap install &amp;
                    lock-screen alerts.
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 text-[11.5px] font-bold text-slate-950 transition hover:bg-amber-300 active:scale-95"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Link Copied!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Site Link
                      </>
                    )}
                  </button>
                </div>
              ) : null}

              {activeCourses.length > 0 ? (
                <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/[0.07] dark:bg-white/[0.02]">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Your 100L Courses
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeCourses(null)}
                      className="text-[11px] font-semibold text-amber-600 hover:underline dark:text-amber-400"
                    >
                      {selectedCourseIds === null ? "All selected" : "Select all"}
                    </button>
                  </div>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {activeCourses.map((course) => {
                      const active =
                        selectedCourseIds === null ||
                        selectedCourseIds.includes(course.id);
                      return (
                        <button
                          key={course.id}
                          type="button"
                          onClick={() => toggleCourse(course.id)}
                          className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 font-mono text-[11.5px] font-semibold transition active:scale-95 ${
                            active
                              ? "bg-slate-900 text-amber-400 dark:bg-amber-400 dark:text-slate-950"
                              : "border border-slate-200 bg-white text-slate-500 hover:text-slate-800 dark:border-white/10 dark:bg-slate-900 dark:text-slate-400"
                          }`}
                        >
                          {active ? <Check className="h-3 w-3" /> : null}
                          {course.code}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <button
                type="button"
                onClick={() => setStep(standalone ? 3 : 2)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 active:scale-[0.98] dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
              >
                <span>{standalone ? "Set Up Instant Alerts" : "Continue"}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : null}

          {/* STEP 2: INSTALL APP — Prominent Install button + manual steps below */}
          {step === 2 ? (
            <div className="space-y-5">
              <div className="flex flex-col items-center text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-amber-400 ring-1 ring-inset ring-white/10 dark:bg-amber-400/15">
                  {platform === "ios" ? (
                    <Share className="h-5 w-5" />
                  ) : (
                    <Smartphone className="h-5 w-5" />
                  )}
                </div>
                <h2 className="mt-3.5 text-xl font-bold tracking-[-0.025em] text-slate-900 dark:text-white">
                  Install {config.brandName || "2k31FOC"} App
                </h2>
                <p className="mt-1.5 max-w-[320px] text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {platform === "ios"
                    ? `Add ${config.brandName || "2k31FOC"} to your iPhone Home Screen so lock-screen class alerts can work.`
                    : `Pin ${config.brandName || "2k31FOC"} to your Home Screen for 1-tap launch, offline timetable & instant alerts.`}
                </p>
              </div>

              {/* Primary Install CTA — always visible, matching Step 3 */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={installing}
                  onClick={handleInstallAction}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
                >
                  <Download className="h-4 w-4 text-amber-400 dark:text-slate-950" />
                  <span>
                    {installing ? "Opening Installer..." : `Install ${config.brandName || "2k31FOC"} App`}
                  </span>
                </button>

                {/* Manual Steps Box for users whose browser doesn't support 1-tap install */}
                <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 dark:border-white/[0.07] dark:bg-white/[0.02]">
                  <button
                    type="button"
                    onClick={() => setShowManualSteps((v) => !v)}
                    className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-600 transition hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                  >
                    <span>
                      Unable to install with 1 tap? ({manualGuide.label})
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                        showManualSteps ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {showManualSteps ? (
                    <ol className="animate-page-enter space-y-2 border-t border-slate-200/70 px-3.5 pb-3.5 pt-2.5 dark:border-white/[0.06]">
                      {manualGuide.steps.map((text, idx) => (
                        <li
                          key={text}
                          className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300"
                        >
                          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-[10px] font-bold text-amber-400 dark:bg-amber-400 dark:text-slate-950">
                            {idx + 1}
                          </span>
                          <span className="leading-relaxed">{text}</span>
                        </li>
                      ))}
                    </ol>
                  ) : null}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 transition hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 transition hover:text-slate-950 dark:text-amber-400 dark:hover:text-amber-300"
                >
                  <span>Next: Instant Alerts</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : null}

          {/* STEP 3: ENABLE INSTANT PUSH ALERTS */}
          {step === 3 ? (
            <div className="space-y-5">
              <div className="flex flex-col items-center text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-amber-400 ring-1 ring-inset ring-white/10 dark:bg-amber-400/15">
                  {pushStatus === "enabled" ? (
                    <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                  ) : (
                    <BellRing className="h-5 w-5" />
                  )}
                </div>
                <h2 className="mt-3.5 text-xl font-bold tracking-[-0.025em] text-slate-900 dark:text-white">
                  {pushStatus === "enabled"
                    ? "You're All Set!"
                    : standalone
                    ? "One Last Step: Instant Alerts"
                    : "Turn On Instant Class Alerts"}
                </h2>
                <p className="mt-1.5 max-w-[320px] text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {pushStatus === "enabled"
                    ? "Lock-screen notifications are live on this device for your classes."
                    : "Get pinged the second your Course Rep posts a Zoom/LMS link, changes a venue, or cancels a class."}
                </p>
              </div>

              {pushStatus === "enabled" ? (
                <button
                  type="button"
                  onClick={finishOnboarding}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.98]"
                >
                  <Sparkles className="h-4 w-4" />
                  Open My Schedule
                </button>
              ) : pushStatus === "ios_install" ? (
                <div className="space-y-3">
                  <div className="rounded-2xl border border-amber-200/80 bg-amber-50/80 p-3.5 text-center text-xs leading-relaxed text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                    Add {config.brandName || "2k31FOC"} to your iPhone Home Screen first (Step 2). As soon as you
                    open the Home Screen icon, this button will activate lock-screen
                    alerts!
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Install Steps
                    </button>
                    <button
                      type="button"
                      onClick={finishOnboarding}
                      className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950"
                    >
                      Open Schedule
                    </button>
                  </div>
                </div>
              ) : pushStatus === "denied" || pushStatus === "unsupported" ? (
                <div className="space-y-3">
                  <p className="rounded-2xl border border-slate-200/80 bg-slate-50 p-3.5 text-center text-xs leading-relaxed text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-slate-300">
                    {pushStatus === "denied"
                      ? "Notifications are currently blocked in your browser settings. Allow them anytime and flip the Alerts switch on the Schedule page."
                      : `Open ${config.brandName || "2k31FOC"} in Chrome, Safari (Home Screen), or Samsung Internet to turn on push alerts.`}
                  </p>
                  <button
                    type="button"
                    onClick={finishOnboarding}
                    className="w-full rounded-2xl bg-slate-900 py-3 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950"
                  >
                    Open Schedule
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <button
                    type="button"
                    disabled={enablingPush}
                    onClick={handleEnableAlerts}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
                  >
                    <BellRing className="h-4 w-4 text-amber-400 dark:text-slate-950" />
                    {enablingPush ? "Activating Alerts..." : "Turn On Instant Alerts"}
                  </button>

                  <div className="flex items-center justify-between pt-1">
                    {!standalone ? (
                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Back
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={finishOnboarding}
                      className="text-xs font-semibold text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300"
                    >
                      Maybe later
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>,
    document.body
  );
}
