"use client";

import { ArrowRight, Clock, MapPin } from "lucide-react";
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
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Today&apos;s Status
          </span>
          <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums">
            {clockLabel} WAT
          </span>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold text-slate-800">
            No lectures scheduled for today.
          </p>
          {onPreviewTomorrow ? (
            <button
              type="button"
              onClick={onPreviewTomorrow}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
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
      <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-emerald-800">
            All Done for Today
          </span>
          <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums">
            {clockLabel} WAT
          </span>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-slate-700">
            All scheduled classes for today have wrapped up.
          </p>
          {onPreviewTomorrow ? (
            <button
              type="button"
              onClick={onPreviewTomorrow}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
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

  let progressPct = 0;
  if (isOngoing) {
    const start = timeToMinutes(s.startTime);
    const end = timeToMinutes(s.endTime);
    const total = Math.max(1, end - start);
    progressPct = Math.min(100, Math.max(4, Math.round(((nowMinutes - start) / total) * 100)));
  }

  return (
    <div className="rounded-2xl border-2 border-slate-900 bg-slate-900 p-4 text-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide ${
            isOngoing
              ? "bg-emerald-400 text-slate-950"
              : "bg-amber-400 text-slate-950"
          }`}
        >
          <Clock className="h-3 w-3" />
          {isOngoing
            ? `In Progress · ${formatDurationMinutes(result.minutesDelta)} left`
            : `Next Up · in ${formatDurationMinutes(result.minutesDelta)}`}
        </span>

        <span className="font-mono text-xs font-semibold text-slate-300 tabular-nums">
          {formatTime12h(s.startTime)} – {formatTime12h(s.endTime)}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-extrabold leading-tight tracking-tight">
            {s.courseCode}
            <span className="ml-2 text-sm font-medium text-slate-300">
              {s.impromptuTitle || s.courseTitle}
            </span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">{s.lecturer}</p>
        </div>

        <button
          type="button"
          onClick={() => onSelectVenue(s.venue, s.customVenueName)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-extrabold text-amber-300 transition hover:bg-white/25"
        >
          <MapPin className="h-3.5 w-3.5" />
          {s.venue?.shortCode || venueLabel}
        </button>
      </div>

      {isOngoing ? (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full rounded-full bg-emerald-400 transition-all"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      ) : null}

      {s.status !== "normal" ? (
        <div className="mt-3 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-amber-200">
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
