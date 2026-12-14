"use client";

import { AlertCircle, CheckCircle2, Clock, MapPin, Megaphone, XCircle } from "lucide-react";
import { formatRelativeTime, formatTime12h } from "@/lib/time";
import type { MergedClassSession, Venue } from "@/lib/types";

interface ClassCardProps {
  session: MergedClassSession;
  onSelectVenue: (venue: Venue | null, customVenueName?: string) => void;
}

export function ClassCard({ session, onSelectVenue }: ClassCardProps) {
  const venueDisplay = session.customVenueName || session.venue?.name || "Venue TBA";
  const venueBadge = session.customVenueName || session.venue?.shortCode || venueDisplay;
  const originalVenueBadge = session.originalVenue?.shortCode || session.originalVenue?.name;

  const isCancelled = session.status === "cancelled";

  const statusStyles: Record<
    MergedClassSession["status"],
    { border: string; bannerBg: string; bannerText: string; label: string }
  > = {
    normal: {
      border: "border-slate-200",
      bannerBg: "",
      bannerText: "",
      label: "",
    },
    venue_changed: {
      border: "border-amber-400 border-2",
      bannerBg: "bg-amber-100",
      bannerText: "text-amber-950",
      label: "VENUE CHANGED",
    },
    cancelled: {
      border: "border-rose-500 border-2",
      bannerBg: "bg-rose-600",
      bannerText: "text-white",
      label: "CLASS CANCELLED",
    },
    delayed: {
      border: "border-indigo-400 border-2",
      bannerBg: "bg-indigo-100",
      bannerText: "text-indigo-950",
      label: "RESCHEDULED",
    },
    lecturer_in_class: {
      border: "border-emerald-500 border-2",
      bannerBg: "bg-emerald-600",
      bannerText: "text-white",
      label: "LECTURER IN CLASS",
    },
    impromptu: {
      border: "border-violet-400 border-2",
      bannerBg: "bg-violet-600",
      bannerText: "text-white",
      label: "IMPROMPTU SESSION",
    },
  };

  const style = statusStyles[session.status];

  return (
    <article
      className={`overflow-hidden rounded-2xl bg-white shadow-xs transition ${style.border}`}
    >
      {session.status !== "normal" ? (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs font-extrabold tracking-wide ${style.bannerBg} ${style.bannerText}`}
        >
          <span className="inline-flex items-center gap-1.5">
            {session.status === "cancelled" && <XCircle className="h-4 w-4" />}
            {session.status === "venue_changed" && <AlertCircle className="h-4 w-4" />}
            {session.status === "delayed" && <Clock className="h-4 w-4" />}
            {session.status === "lecturer_in_class" && <CheckCircle2 className="h-4 w-4" />}
            {session.status === "impromptu" && <Megaphone className="h-4 w-4" />}
            {style.label}
          </span>

          {session.status === "venue_changed" && originalVenueBadge ? (
            <span className="font-semibold">
              <span className="line-through opacity-75">{originalVenueBadge}</span> →{" "}
              <span className="underline">{venueBadge}</span>
            </span>
          ) : null}

          {session.status === "delayed" ? (
            <span className="font-mono font-semibold tabular-nums">
              <span className="line-through opacity-75">
                {formatTime12h(session.originalStartTime)}
              </span>{" "}
              → {formatTime12h(session.startTime)}
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-slate-600 tabular-nums">
                {formatTime12h(session.startTime)} – {formatTime12h(session.endTime)}
              </span>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold uppercase text-slate-600">
                {session.sessionType}
              </span>
              {session.isElective ? (
                <span className="rounded-md border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                  Elective
                </span>
              ) : null}
            </div>

            <h3
              className={`mt-1.5 text-base font-extrabold tracking-tight ${
                isCancelled ? "text-slate-400 line-through" : "text-slate-900"
              }`}
            >
              {session.courseCode}
              <span className="ml-2 text-sm font-medium text-slate-600">
                {session.impromptuTitle || session.courseTitle}
              </span>
            </h3>
            <p className="mt-0.5 text-xs font-medium text-slate-500">{session.lecturer}</p>
          </div>

          <button
            type="button"
            onClick={() => onSelectVenue(session.venue, session.customVenueName)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
              session.status === "venue_changed"
                ? "border-amber-400 bg-amber-50 text-amber-950 hover:bg-amber-100"
                : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
            }`}
          >
            <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span>{venueBadge}</span>
          </button>
        </div>

        {session.reason ? (
          <p className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
            {session.reason}
          </p>
        ) : null}

        {session.updatedByName ? (
          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] font-medium text-slate-500">
            <span>
              Updated by <strong className="text-slate-700">{session.updatedByName}</strong>
            </span>
            {session.updatedAt ? <span>{formatRelativeTime(session.updatedAt)}</span> : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}
