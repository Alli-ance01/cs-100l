"use client";

import { Check, ClipboardCheck, Copy, ExternalLink, KeyRound } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/ToastProvider";

const CBT_PORTAL_URL =
  "https://giftedbrainzassessmenthub.edgeone.dev/?p=yYb2EOP0qh";
const CBT_ACCESS_PASSWORD = "ComputerScience2k31";

export function CbtPortalCard() {
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  const handleCopyPassword = async () => {
    try {
      await navigator.clipboard.writeText(CBT_ACCESS_PASSWORD);
      setCopied(true);
      toast.success("CBT access password copied!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy password.");
    }
  };

  return (
    <section className="relative overflow-hidden rounded-2xl border border-slate-800/90 bg-gradient-to-br from-[#0D1323] via-[#0A0F1D] to-[#11192C] p-4 text-white shadow-[0_12px_36px_-14px_rgba(9,13,22,0.5)] ring-1 ring-inset ring-white/[0.06] sm:p-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-amber-400/18 blur-3xl"
      />

      <div className="relative flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[10.5px] font-semibold text-amber-300 ring-1 ring-inset ring-amber-400/25">
            <ClipboardCheck className="h-3 w-3" />
            CBT Practice · Class of 2K31
          </span>
          <h2 className="mt-2 text-base font-bold tracking-[-0.02em] text-white sm:text-[17px]">
            100L Mock Tests &amp; CBT Hub
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
            Practice timed mock exams &amp; quizzes on our coursemate&apos;s GiftedBrainz
            CBT platform.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          <button
            type="button"
            onClick={handleCopyPassword}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.08] px-3 py-2 font-mono text-[11.5px] font-medium text-slate-100 ring-1 ring-inset ring-white/12 transition hover:bg-white/[0.14] active:scale-[0.97]"
            title="Copy CBT portal password"
          >
            <KeyRound className="h-3.5 w-3.5 text-amber-400" />
            <span>{CBT_ACCESS_PASSWORD}</span>
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-slate-400" />
            )}
          </button>

          <a
            href={CBT_PORTAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-xs transition hover:bg-amber-300 active:scale-[0.97]"
          >
            Take Mock Test
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </section>
  );
}
