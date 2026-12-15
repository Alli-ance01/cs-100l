"use client";

import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  MapPin,
  Megaphone,
  Share2,
  Video,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { getPlatformLabel } from "@/lib/platforms";
import { formatRelativeTime, formatTime12h } from "@/lib/time";
import type { MergedClassSession, Venue } from "@/lib/types";
import { buildWhatsAppShareUrl, formatWhatsAppAlert } from "@/lib/whatsapp";

interface ClassCardProps {
  session: MergedClassSession;
  isOngoing?: boolean;
  onSelectVenue: (venue: Venue | null, customVenueName?: string) => void;
}

export function ClassCard({
  session,
  isOngoing = false,
  onSelectVenue,
}: ClassCardProps) {
  const toast = useToast();
  const [copiedCode, setCopiedCode] = useState(false);

  const venueDisplay = session.customVenueName || session.venue?.name || "Venue TBA";
  const venueBadge = session.customVenueName || session.venue?.shortCode || venueDisplay;
  const originalVenueBadge = session.originalVenue?.shortCode || session.originalVenue?.name;

  const isCancelled = session.status === "cancelled";
  const isVirtual = session.deliveryMode === "virtual" || Boolean(session.meetingUrl);

  const statusStyles: Record<
    MergedClassSession["status"],
    { border: string; bannerBg: string; bannerText: string; label: string }
  > = {
    normal: {
      border: isOngoing ? "border-emerald-500 border-2" : "border-slate-200 border",
      bannerBg: "",
      bannerText: "",
      label: "",
    },
    virtual_link: {
      border: "border-sky-500 border-2",
      bannerBg: "bg-sky-600",
      bannerText: "text-white",
      label: `VIRTUAL LINK LIVE · ${getPlatformLabel(session.platform).toUpperCase()}`,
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
      label: isVirtual ? "VIRTUAL IMPROMPTU CLASS" : "IMPROMPTU SESSION",
    },
  };

  const style = statusStyles[session.status];

  const shareUrl =
    session.status !== "normal" || session.meetingUrl
      ? buildWhatsAppShareUrl(
          formatWhatsAppAlert({
            type: session.status === "normal" ? "virtual_link" : session.status,
            courseCode: session.courseCode,
            courseTitle: session.courseTitle,
            dateISO: session.date,
            startTime: session.startTime,
            endTime: session.endTime,
            oldVenueName: session.originalVenue?.name,
            newVenueName: venueDisplay,
            venueLandmark: session.venue?.landmarkNote,
            mapsUrl: session.venue?.mapsUrl,
            platform: session.platform,
            meetingUrl: session.meetingUrl,
            meetingCode: session.meetingCode,
            reason: session.reason,
            impromptuTitle: session.impromptuTitle,
            repName: session.updatedByName || "Course Rep",
            appUrl:
              typeof window !== "undefined" ? window.location.origin : undefined,
          })
        )
      : "";

  const handleCopyCode = async () => {
    if (!session.meetingCode) return;
    try {
      await navigator.clipboard.writeText(session.meetingCode);
      setCopiedCode(true);
      toast.success("Meeting ID / Passcode copied!");
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      toast.error("Could not copy to clipboard.");
    }
  };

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
            {session.status === "virtual_link" && <Video className="h-4 w-4" />}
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
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-xs font-bold text-slate-600 tabular-nums">
                {formatTime12h(session.startTime)} – {formatTime12h(session.endTime)}
              </span>
              {isOngoing && !isCancelled ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-emerald-800">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-600" />
                  Now
                </span>
              ) : null}
              {isVirtual ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-sky-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-sky-900">
                  <Video className="h-3 w-3" />
                  {getPlatformLabel(session.platform)}
                </span>
              ) : null}
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">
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

          {!isVirtual ? (
            <button
              type="button"
              onClick={() => onSelectVenue(session.venue, session.customVenueName)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                session.status === "venue_changed"
                  ? "border-amber-400 bg-amber-50 text-amber-950 hover:bg-amber-100"
                  : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
              }`}
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span>{venueBadge}</span>
            </button>
          ) : null}
        </div>

        {/* Virtual Class Join Strip */}
        {isVirtual && !isCancelled ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/70 p-2.5">
            {session.meetingUrl ? (
              <a
                href={session.meetingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-sky-700"
              >
                <Video className="h-3.5 w-3.5" />
                Join {getPlatformLabel(session.platform)}
                <ExternalLink className="h-3 w-3 opacity-80" />
              </a>
            ) : (
              <span className="text-xs font-semibold text-sky-900">
                Virtual link will be posted before class starts.
              </span>
            )}

            {session.meetingCode ? (
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 font-mono text-[11px] font-bold text-sky-950 hover:bg-sky-100"
              >
                {copiedCode ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3 text-sky-600" />
                    {session.meetingCode}
                  </>
                )}
              </button>
            ) : null}
          </div>
        ) : null}

        {session.reason ? (
          <p className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
            {session.reason}
          </p>
        ) : null}

        {session.updatedByName || shareUrl ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] font-medium text-slate-500">
            <span>
              {session.updatedByName ? (
                <>
                  Updated by{" "}
                  <strong className="text-slate-700">{session.updatedByName}</strong>
                  {session.updatedAt ? ` · ${formatRelativeTime(session.updatedAt)}` : ""}
                </>
              ) : (
                "Official Schedule"
              )}
            </span>

            {shareUrl ? (
              <a
                href={shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
              >
                <Share2 className="h-3 w-3" />
                Share
              </a>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}
