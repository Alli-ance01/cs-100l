"use client";

import { BellRing, Download, Share, Smartphone, X } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";

export type InstallPlatform = "ios" | "samsung" | "android" | "desktop";

interface InstallAppModalProps {
  open: boolean;
  platform: InstallPlatform;
  onClose: () => void;
}

const STEPS_BY_PLATFORM: Record<
  InstallPlatform,
  { subtitle: string; steps: { title: string; detail: string }[] }
> = {
  ios: {
    subtitle: "iPhone & iPad require Home Screen installation for instant lock-screen alerts.",
    steps: [
      {
        title: "Tap the Share icon in Safari",
        detail: "Look for the square with an upward arrow at the bottom toolbar.",
      },
      {
        title: 'Choose "Add to Home Screen"',
        detail: "Scroll down the share sheet, tap Add to Home Screen, then tap Add.",
      },
      {
        title: "Open 2k31FOC from your Home Screen",
        detail: "Launch the new 2k31FOC icon, then flip on the Alerts toggle.",
      },
    ],
  },
  samsung: {
    subtitle: "Install 2k31FOC on Samsung Internet for fast full-screen access & push alerts.",
    steps: [
      {
        title: "Tap the Menu (≡) or Install icon",
        detail: "Check the address bar download arrow or bottom-right menu button.",
      },
      {
        title: 'Tap "Add page to" → "Home screen"',
        detail: "Confirm the 2k31FOC name and tap Add.",
      },
      {
        title: "Enable Instant Alerts",
        detail: "Open 2k31FOC from your home screen and turn on the Alerts toggle.",
      },
    ],
  },
  android: {
    subtitle: "Add 2k31FOC to your phone like a lightweight app — zero Play Store download.",
    steps: [
      {
        title: "Open browser menu (⋮)",
        detail: "Tap the three dots in the top-right corner of Chrome or your browser.",
      },
      {
        title: 'Tap "Install app" or "Add to Home screen"',
        detail: "Confirm by tapping Install.",
      },
      {
        title: "Turn on Alerts",
        detail: "Open 2k31FOC from your home screen to receive instant venue & link pushes.",
      },
    ],
  },
  desktop: {
    subtitle: "Pin 2k31FOC as a standalone desktop app for 1-click access to classes & PDFs.",
    steps: [
      {
        title: "Click the Install icon in the address bar",
        detail: "Look at the right edge of your Chrome or Edge URL bar.",
      },
      {
        title: 'Click "Install 2k31FOC"',
        detail: "2k31FOC opens in its own clean window without browser tabs.",
      },
      {
        title: "Enable Alerts",
        detail: "Flip on the Alerts switch to receive class updates while studying.",
      },
    ],
  },
};

export function InstallAppModal({ open, platform, onClose }: InstallAppModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  const content = STEPS_BY_PLATFORM[platform];

  return createPortal(
    <div
      className="animate-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="animate-modal-enter cs-surface w-full max-w-md rounded-3xl p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-amber-400 dark:bg-amber-400/15">
              {platform === "ios" ? (
                <Share className="h-5 w-5" />
              ) : platform === "desktop" ? (
                <Download className="h-5 w-5" />
              ) : (
                <Smartphone className="h-5 w-5" />
              )}
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Install 2k31FOC App
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {content.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close install guide"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <ol className="mt-4 space-y-2.5">
          {content.steps.map((step, i) => (
            <li
              key={step.title}
              className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950/70"
            >
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-[11px] font-extrabold text-amber-400 dark:bg-amber-400 dark:text-slate-950">
                {i + 1}
              </span>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                  {step.title}
                </div>
                <div className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {step.detail}
                </div>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-[11px] font-semibold text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          <div className="flex items-center gap-1.5">
            <BellRing className="h-3.5 w-3.5 shrink-0" />
            <span>Works offline &amp; delivers instant class alerts.</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-xl bg-slate-900 py-2.5 text-xs font-extrabold text-white transition hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
        >
          Got it
        </button>
      </div>
    </div>,
    document.body
  );
}
