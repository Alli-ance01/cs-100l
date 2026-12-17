"use client";

import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Share,
  Smartphone,
  Sparkles,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import type { InstallPlatform } from "@/components/InstallAppModal";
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

export function WelcomeOnboardingModal({
  courses,
  selectedCourseIds,
  onChangeCourses,
}: WelcomeOnboardingModalProps) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [platform, setPlatform] = useState<InstallPlatform>("desktop");
  const [inAppBrowser, setInAppBrowser] = useState<string | null>(null);
  const [standalone, setStandalone] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    null
  );
  const [pushStatus, setPushStatus] = useState<PushDeviceStatus>("checking");
  const [installing, setInstalling] = useState(false);
  const [enablingPush, setEnablingPush] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const selectedRef = useRef<string[] | null>(selectedCourseIds);
  useEffect(() => {
    selectedRef.current = selectedCourseIds;
  }, [selectedCourseIds]);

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

      // If alerts are already enabled, no need to interrupt the student
      if (status === "enabled") {
        try {
          window.localStorage.setItem(ONBOARDED_KEY, "1");
        } catch {
          // ignore
        }
        return;
      }

      setPlatform(detectedPlatform);
      setInAppBrowser(detectedInApp);
      setStandalone(isStandaloneNow);
      setInstallPrompt(getDeferredInstallPrompt());
      setPushStatus(status);

      // If they just launched the newly installed Home Screen app (e.g. iOS), jump straight to Alerts
      if (isStandaloneNow) {
        setStep(3);
      }

      openTimer = setTimeout(() => {
        if (!cancelled) setOpen(true);
      }, 450);
    }

    void init();

    return () => {
      cancelled = true;
      unsubInstall();
      if (openTimer) clearTimeout(openTimer);
    };
  }, []);

  const finishOnboarding = useCallback(() => {
    setOpen(false);
    try {
      window.localStorage.setItem(ONBOARDED_KEY, "1");
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") finishOnboarding();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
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

  const handleNativeInstall = async () => {
    setInstalling(true);
    try {
      const outcome = await triggerNativeInstall();
      if (outcome === "accepted") {
        setStandalone(true);
        setInstallPrompt(null);
        toast.success("CSDesk installed to your Home Screen!");
        setStep(3);
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleEnableAlerts = async () => {
    setEnablingPush(true);
    try {
      const res = await subscribeDeviceToPush(selectedCourseIds);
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

  if (!open) return null;

  return (
    <div
      className="animate-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={finishOnboarding}
    >
      <div
        className="animate-modal-enter cs-surface max-h-[92vh] w-full max-w-[440px] overflow-y-auto rounded-t-3xl p-5 shadow-2xl sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Progress Bar + Dismiss */}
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

        <div key={step} className="animate-page-enter mt-4">
          {/* STEP 1: WELCOME & COURSES */}
          {step === 1 ? (
            <div className="space-y-4">
              <div className="flex flex-col items-center text-center">
                <BrandLogo size="md" showSubtitle={false} />
                <h2 className="mt-3.5 text-xl font-bold tracking-[-0.025em] text-slate-900 dark:text-white">
                  Welcome to CSDesk 2K31
                </h2>
                <p className="mt-1 text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">
                  Your live hub for UI Computer Science 100L — virtual Zoom &amp; LMS
                  links, study PDFs, deadlines, and OpenDesk.
                </p>
              </div>

              {inAppBrowser ? (
                <div className="rounded-2xl border border-amber-300/70 bg-amber-50/90 p-3 dark:border-amber-500/30 dark:bg-amber-500/10">
                  <div className="flex items-start gap-2 text-xs text-amber-950 dark:text-amber-200">
                    <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">
                        Opened inside {inAppBrowser}
                      </p>
                      <p className="mt-0.5 text-[11.5px] leading-relaxed text-amber-900/80 dark:text-amber-200/80">
                        Tap <strong>⋮</strong> (top right) →{" "}
                        <strong>Open in Chrome / Safari</strong> so you can install CSDesk
                        and receive lock-screen class alerts.
                      </p>
                      <button
                        type="button"
                        onClick={handleCopyLink}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition hover:bg-amber-300 active:scale-95"
                      >
                        {copiedUrl ? (
                          <>
                            <Check className="h-3 w-3" />
                            Link Copied!
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy Site Link
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}

              {activeCourses.length > 0 ? (
                <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/[0.07] dark:bg-white/[0.02]">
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
                  <div className="flex flex-wrap gap-1.5">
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

          {/* STEP 2: INSTALL APP */}
          {step === 2 ? (
            <div className="space-y-4">
              <div className="flex flex-col items-center text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-amber-400 ring-1 ring-inset ring-white/10 dark:bg-amber-400/15">
                  {platform === "ios" ? (
                    <Share className="h-5 w-5" />
                  ) : (
                    <Smartphone className="h-5 w-5" />
                  )}
                </div>
                <h2 className="mt-3 text-lg font-bold tracking-[-0.02em] text-slate-900 dark:text-white">
                  Install CSDesk on Your Phone
                </h2>
                <p className="mt-1 text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {platform === "ios"
                    ? "iPhone requires adding CSDesk to your Home Screen before lock-screen class alerts can work."
                    : "Launch CSDesk in 1 tap from your Home Screen with offline schedule access & instant alerts."}
                </p>
              </div>

              {installPrompt ? (
                <div className="space-y-2.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-4 text-center dark:border-emerald-500/25 dark:bg-emerald-500/10">
                  <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                    Ready for 1-tap installation (under 1 MB, no Play Store needed).
                  </p>
                  <button
                    type="button"
                    disabled={installing}
                    onClick={handleNativeInstall}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-2.5 text-sm font-bold text-slate-950 shadow-xs transition hover:bg-amber-300 active:scale-[0.98] disabled:opacity-50"
                  >
                    <Download className="h-4 w-4" />
                    {installing ? "Opening Installer..." : "Install CSDesk Now"}
                  </button>
                </div>
              ) : platform === "ios" ? (
                <ol className="space-y-2">
                  {[
                    "Tap the Share button (↑) at the bottom of Safari.",
                    'Scroll down and tap "Add to Home Screen", then Add.',
                    "Open the new CSDesk icon from your Home Screen to activate alerts.",
                  ].map((text, idx) => (
                    <li
                      key={text}
                      className="flex items-start gap-2.5 rounded-xl border border-slate-200/70 bg-slate-50/70 px-3 py-2.5 text-xs text-slate-700 dark:border-white/[0.07] dark:bg-white/[0.03] dark:text-slate-200"
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-[10.5px] font-bold text-amber-400 dark:bg-amber-400 dark:text-slate-950">
                        {idx + 1}
                      </span>
                      <span className="leading-relaxed">{text}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <ol className="space-y-2">
                  {(platform === "samsung"
                    ? [
                        "Tap the Menu (≡) icon at the bottom-right or the ↓ icon in the address bar.",
                        'Tap "Add page to" → "Home screen", then confirm Add.',
                      ]
                    : [
                        "Tap the browser menu (⋮) in the top-right corner.",
                        'Tap "Install app" or "Add to Home screen" to pin CSDesk.',
                      ]
                  ).map((text, idx) => (
                    <li
                      key={text}
                      className="flex items-start gap-2.5 rounded-xl border border-slate-200/70 bg-slate-50/70 px-3 py-2.5 text-xs text-slate-700 dark:border-white/[0.07] dark:bg-white/[0.03] dark:text-slate-200"
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-[10.5px] font-bold text-amber-400 dark:bg-amber-400 dark:text-slate-950">
                        {idx + 1}
                      </span>
                      <span className="leading-relaxed">{text}</span>
                    </li>
                  ))}
                </ol>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 px-3.5 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.06]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 active:scale-[0.98] dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
                >
                  <span>{installPrompt ? "Skip for now" : "Next: Turn On Alerts"}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : null}

          {/* STEP 3: ENABLE INSTANT PUSH ALERTS */}
          {step === 3 ? (
            <div className="space-y-4">
              <div className="flex flex-col items-center text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-amber-400 ring-1 ring-inset ring-white/10 dark:bg-amber-400/15">
                  {pushStatus === "enabled" ? (
                    <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                  ) : (
                    <BellRing className="h-5 w-5" />
                  )}
                </div>
                <h2 className="mt-3 text-lg font-bold tracking-[-0.02em] text-slate-900 dark:text-white">
                  {pushStatus === "enabled"
                    ? "You're All Set!"
                    : standalone
                    ? "One Last Step: Instant Alerts"
                    : "Never Miss a Class Link or Venue Change"}
                </h2>
                <p className="mt-1 text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {pushStatus === "enabled"
                    ? "Lock-screen notifications are active on this device for your 100L CS classes."
                    : "Get pinged the second your Course Rep posts a Zoom/LMS link, changes a venue, or cancels a lecture."}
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
                    Add CSDesk to your iPhone Home Screen first (Step 2). As soon as you
                    open the Home Screen icon, this button will activate lock-screen
                    alerts!
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 px-3.5 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.06]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Steps
                    </button>
                    <button
                      type="button"
                      onClick={finishOnboarding}
                      className="flex-1 rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950"
                    >
                      Got it, Open Schedule
                    </button>
                  </div>
                </div>
              ) : pushStatus === "denied" || pushStatus === "unsupported" ? (
                <div className="space-y-3">
                  <p className="rounded-2xl border border-slate-200/80 bg-slate-50 p-3.5 text-center text-xs text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-slate-300">
                    {pushStatus === "denied"
                      ? "Notifications are currently blocked in your browser settings. You can allow them anytime and flip the Alerts switch on the Schedule page."
                      : "Open CSDesk in Chrome, Safari (Home Screen), or Samsung Internet to turn on push alerts."}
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
                <div className="space-y-2.5">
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
    </div>
  );
}
