"use client";

import { Clock, MapPin } from "lucide-react";
import { formatTime12h, type NowNextResult } from "@/lib/time";
import type { Venue } from "@/lib/types";

interface NowNextCardProps {
  result: NowNextResult;
  onSelectVenue: (venue: Venue | null, customVenueName?: string) => void;
}

export function NowNextCard({ result, onSelectVenue }: NowNextCardProps) {
  if (result.kind === "empty") {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Today&apos;s Status
        </div>
        <p className="mt-1 text-sm font-semibold text-slate-800">
          No lectures scheduled for today.
        </p>
      </div>
    );
  }

  if (result.kind === "done" || !result.session) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
          All Done for Today
        </div>
        <p className="mt-1 text-sm font-semibold text-slate-800">
          All scheduled classes for today have ended. Check tomorrow&apos;s tab to prep ahead.
        </p>
      </div>
    );
  }

  const s = result.session;
  const venueLabel = s.customVenueName || s.venue?.name || "Venue TBA";
  const isOngoing = result.kind === "ongoing";

  return (
    <div className="rounded-2xl border-2 border-slate-900 bg-slate-900 p-4 text-white shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
            isOngoing
              ? "bg-emerald-400 text-slate-950"
              : "bg-amber-400 text-slate-950"
          }`}
        >
          <Clock className="h-3 w-3" />
          {isOngoing
            ? `In Progress · ${result.minutesDelta}m left`
            : `Next Up · in ${result.minutesDelta}m`}
        </span>

        <span className="font-mono text-xs font-semibold text-slate-300 tabular-nums">
          {formatTime12h(s.startTime)} – {formatTime12h(s.endTime)}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight">
            {s.courseCode}
            <span className="ml-2 text-sm font-medium text-slate-300">
              {s.impromptuTitle || s.courseTitle}
            </span>
          </h2>
        </div>

        <button
          type="button"
          onClick={() => onSelectVenue(s.venue, s.customVenueName)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-amber-300 transition hover:bg-white/20"
        >
          <MapPin className="h-3.5 w-3.5" />
          {s.venue?.shortCode || venueLabel}
        </button>
      </div>

      {s.status !== "normal" ? (
        <div className="mt-2.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-amber-200">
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
