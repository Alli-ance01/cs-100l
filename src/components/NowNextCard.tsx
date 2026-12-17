"use client";

import { ArrowRight, Clock, ExternalLink, MapPin, Video } from "lucide-react";
import { getPlatformLabel } from "@/lib/platforms";
import {
  formatDurationMinutes,
  formatTime12h,
  timeToMinutes,
  type NowNextResult,
} from "@/lib/time";
import type { Venue } from "@/lib/types";

interface NowNextCardProps {
  result: NowNextResult;
  nowMinutes: number;
  clockLabel: string;
  onSelectVenue: (venue: Venue | null, customVenueName?: string) => void;
  onPreviewTomorrow?: () => void;
}

export function NowNextCard({
  result,
  nowMinutes,
  clockLabel,
  onSelectVenue,
  onPreviewTomorrow,
}: NowNextCardProps) {
  if (result.kind === "empty") {
    return (
      <div className="cs-surface rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500">
            Today&apos;s Status
          </span>
          <span className="font-mono text-xs font-medium text-slate-400 tabular-nums dark:text-slate-500">
            {clockLabel} WAT
          </span>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[15px] font-semibold tracking-[-0.015em] text-slate-800 dark:text-slate-100">
            No lectures scheduled for today.
          </p>
          {onPreviewTomorrow ? (
            <button
              type="button"
              onClick={onPreviewTomorrow}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 active:scale-[0.98] dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
            >
              Preview Next Day <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  if (result.kind === "done" || !result.session) {
    return (
      <div className="cs-surface rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            All Done for Today
          </span>
          <span className="font-mono text-xs font-medium text-slate-400 tabular-nums dark:text-slate-500">
            {clockLabel} WAT
          </span>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[15px] font-semibold tracking-[-0.015em] text-slate-800 dark:text-slate-100">
            All scheduled classes for today have wrapped up.
          </p>
          {onPreviewTomorrow ? (
            <button
              type="button"
              onClick={onPreviewTomorrow}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 active:scale-[0.98] dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
            >
              Check Next Day <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  const s = result.session;
  const venueLabel = s.customVenueName || s.venue?.name || "Venue TBA";
  const isOngoing = result.kind === "ongoing";
  const isVirtual = s.deliveryMode === "virtual" || Boolean(s.meetingUrl);

  let progressPct = 0;
  if (isOngoing) {
    const start = timeToMinutes(s.startTime);
    const end = timeToMinutes(s.endTime);
    const total = Math.max(1, end - start);
    progressPct = Math.min(100, Math.max(4, Math.round(((nowMinutes - start) / total) * 100)));
  }

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-800/90 bg-gradient-to-br from-[#0D1323] via-[#0A0F1D] to-[#11192C] p-5 text-white shadow-[0_12px_36px_-14px_rgba(9,13,22,0.55)] ring-1 ring-inset ring-white/[0.06]">
      {/* Subtle top-right ambient glow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full blur-3xl ${
          isOngoing ? "bg-emerald-400/20" : "bg-amber-400/18"
        }`}
      />

      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${
            isOngoing
              ? "bg-emerald-400/95 text-slate-950"
              : "bg-amber-400/95 text-slate-950"
          }`}
        >
          <Clock className="h-3 w-3" />
          {isOngoing
            ? `In Progress · ${formatDurationMinutes(result.minutesDelta)} left`
            : `Next Up · in ${formatDurationMinutes(result.minutesDelta)}`}
        </span>

        <span className="font-mono text-xs font-medium text-slate-300/90 tabular-nums">
          {formatTime12h(s.startTime)} – {formatTime12h(s.endTime)}
        </span>
      </div>

      <div className="relative mt-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold leading-snug tracking-[-0.025em]">
            <span className="font-mono">{s.courseCode}</span>
            <span className="ml-2 text-[15px] font-medium text-slate-300">
              {s.impromptuTitle || s.courseTitle}
            </span>
          </h2>
          <p className="mt-1 text-xs font-medium text-slate-400">
            {s.lecturer}
            {isVirtual ? ` · ${getPlatformLabel(s.platform)}` : ""}
          </p>
        </div>

        {s.meetingUrl ? (
          <a
            href={s.meetingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-sky-400 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-xs transition hover:bg-sky-300 active:scale-[0.98]"
          >
            <Video className="h-3.5 w-3.5" />
            Join {getPlatformLabel(s.platform)}
            <ExternalLink className="h-3 w-3" />
          </a>
        ) : (
          <button
            type="button"
            onClick={() => onSelectVenue(s.venue, s.customVenueName)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-semibold text-amber-300 ring-1 ring-inset ring-white/15 transition hover:bg-white/15 active:scale-[0.98]"
          >
            <MapPin className="h-3.5 w-3.5" />
            {isVirtual ? getPlatformLabel(s.platform) : s.venue?.shortCode || venueLabel}
          </button>
        )}
      </div>

      {isOngoing ? (
        <div className="relative mt-4 h-1.5 w-full overflow-hidden rounded-full bg-white/12">
          <div
            className="h-full rounded-full bg-emerald-400 transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      ) : null}

      {s.meetingCode ? (
        <div className="relative mt-3 rounded-xl bg-white/[0.07] px-3 py-2 font-mono text-xs font-medium text-sky-200 ring-1 ring-inset ring-white/[0.08]">
          ID / Passcode: {s.meetingCode}
        </div>
      ) : null}

      {s.status !== "normal" && s.status !== "virtual_link" ? (
        <div className="relative mt-3 rounded-xl bg-amber-400/12 px-3 py-2 text-xs font-medium text-amber-200 ring-1 ring-inset ring-amber-400/20">
          {s.status === "venue_changed" && `Venue changed → ${venueLabel}`}
          {s.status === "cancelled" && "Class cancelled for today"}
          {s.status === "delayed" &&
            `Rescheduled from ${formatTime12h(s.originalStartTime)}`}
          {s.status === "lecturer_in_class" && "Lecturer is already in class"}
          {s.status === "impromptu" && "Impromptu session added by Course Rep"}
        </div>
      ) : null}
    </div>
  );
}
