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
    { accent: string; bannerBg: string; bannerText: string; label: string }
  > = {
    normal: {
      accent: isOngoing ? "border-l-[3.5px] border-l-emerald-500" : "",
      bannerBg: "",
      bannerText: "",
      label: "",
    },
    virtual_link: {
      accent: "border-l-[3.5px] border-l-sky-500",
      bannerBg: "bg-sky-500/[0.09] dark:bg-sky-400/12",
      bannerText: "text-sky-800 dark:text-sky-300",
      label: `Virtual Link Live · ${getPlatformLabel(session.platform)}`,
    },
    venue_changed: {
      accent: "border-l-[3.5px] border-l-amber-400",
      bannerBg: "bg-amber-400/15 dark:bg-amber-400/12",
      bannerText: "text-amber-900 dark:text-amber-300",
      label: "Venue Changed",
    },
    cancelled: {
      accent: "border-l-[3.5px] border-l-rose-500",
      bannerBg: "bg-rose-500/10 dark:bg-rose-500/15",
      bannerText: "text-rose-700 dark:text-rose-300",
      label: "Class Cancelled",
    },
    delayed: {
      accent: "border-l-[3.5px] border-l-indigo-500",
      bannerBg: "bg-indigo-500/10 dark:bg-indigo-400/15",
      bannerText: "text-indigo-800 dark:text-indigo-300",
      label: "Rescheduled",
    },
    lecturer_in_class: {
      accent: "border-l-[3.5px] border-l-emerald-500",
      bannerBg: "bg-emerald-500/10 dark:bg-emerald-500/15",
      bannerText: "text-emerald-800 dark:text-emerald-300",
      label: "Lecturer in Class",
    },
    impromptu: {
      accent: "border-l-[3.5px] border-l-violet-500",
      bannerBg: "bg-violet-500/10 dark:bg-violet-400/15",
      bannerText: "text-violet-800 dark:text-violet-300",
      label: isVirtual ? "Virtual Impromptu Class" : "Impromptu Session",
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
            repCohortLabel: session.updatedByCohortLabel,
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
      className={`cs-surface overflow-hidden rounded-2xl transition-all duration-200 hover:border-slate-300/90 dark:hover:border-white/15 ${style.accent}`}
    >
      {session.status !== "normal" ? (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b border-slate-100/80 px-4 py-2 text-xs font-semibold dark:border-white/[0.06] ${style.bannerBg} ${style.bannerText}`}
        >
          <span className="inline-flex items-center gap-1.5">
            {session.status === "cancelled" && <XCircle className="h-3.5 w-3.5" />}
            {session.status === "venue_changed" && <AlertCircle className="h-3.5 w-3.5" />}
            {session.status === "virtual_link" && <Video className="h-3.5 w-3.5" />}
            {session.status === "delayed" && <Clock className="h-3.5 w-3.5" />}
            {session.status === "lecturer_in_class" && <CheckCircle2 className="h-3.5 w-3.5" />}
            {session.status === "impromptu" && <Megaphone className="h-3.5 w-3.5" />}
            {style.label}
          </span>

          {session.status === "venue_changed" && originalVenueBadge ? (
            <span className="text-[11px] font-medium">
              <span className="line-through opacity-70">{originalVenueBadge}</span> →{" "}
              <span className="font-semibold">{venueBadge}</span>
            </span>
          ) : null}

          {session.status === "delayed" ? (
            <span className="font-mono text-[11px] font-medium tabular-nums">
              <span className="line-through opacity-70">
                {formatTime12h(session.originalStartTime)}
              </span>{" "}
              → {formatTime12h(session.startTime)}
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                {formatTime12h(session.startTime)} – {formatTime12h(session.endTime)}
              </span>
              {isOngoing && !isCancelled ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  Now
                </span>
              ) : null}
              {isVirtual ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/10 px-2 py-0.5 text-[10.5px] font-semibold text-sky-800 dark:text-sky-300">
                  <Video className="h-3 w-3" />
                  {getPlatformLabel(session.platform)}
                </span>
              ) : null}
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10.5px] font-medium capitalize text-slate-600 dark:bg-white/[0.06] dark:text-slate-300">
                {session.sessionType}
              </span>
              {session.isElective ? (
                <span className="rounded-md border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:border-white/10 dark:text-slate-400">
                  Elective
                </span>
              ) : null}
            </div>

            <h3
              className={`mt-2 text-[16px] font-bold leading-snug tracking-[-0.02em] ${
                isCancelled
                  ? "text-slate-400 line-through dark:text-slate-600"
                  : "text-slate-900 dark:text-white"
              }`}
            >
              <span className="font-mono">{session.courseCode}</span>
              <span className="ml-2 text-[14px] font-medium text-slate-600 dark:text-slate-300">
                {session.impromptuTitle || session.courseTitle}
              </span>
            </h3>
            <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              {session.lecturer}
            </p>
          </div>

          {!isVirtual ? (
            <button
              type="button"
              onClick={() => onSelectVenue(session.venue, session.customVenueName)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition active:scale-[0.97] ${
                session.status === "venue_changed"
                  ? "border-amber-400/70 bg-amber-50 text-amber-950 hover:bg-amber-100 dark:bg-amber-400/15 dark:text-amber-200"
                  : "border-slate-200/80 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08]"
              }`}
            >
              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-amber-400" />
              <span>{venueBadge}</span>
            </button>
          ) : null}
        </div>

        {/* Virtual Class Join Strip */}
        {isVirtual && !isCancelled ? (
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200/70 bg-sky-50/60 p-2.5 dark:border-sky-500/20 dark:bg-sky-500/[0.08]">
            {session.meetingUrl ? (
              <a
                href={session.meetingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-sky-700 active:scale-[0.98] dark:bg-sky-400 dark:text-slate-950 dark:hover:bg-sky-300"
              >
                <Video className="h-3.5 w-3.5" />
                Join {getPlatformLabel(session.platform)}
                <ExternalLink className="h-3 w-3 opacity-80" />
              </a>
            ) : (
              <span className="text-xs font-medium text-sky-900 dark:text-sky-200">
                Virtual link will be posted before class starts.
              </span>
            )}

            {session.meetingCode ? (
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200/80 bg-white px-2.5 py-1.5 font-mono text-[11px] font-semibold text-sky-950 transition hover:bg-sky-100 active:scale-[0.97] dark:border-sky-500/25 dark:bg-slate-900 dark:text-sky-200 dark:hover:bg-slate-800"
              >
                {copiedCode ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-500" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3 text-sky-500" />
                    {session.meetingCode}
                  </>
                )}
              </button>
            ) : null}
          </div>
        ) : null}

        {session.reason ? (
          <p className="mt-3 rounded-xl border border-slate-200/70 bg-slate-50/80 px-3 py-2 text-xs font-medium leading-relaxed text-slate-600 dark:border-white/[0.06] dark:bg-white/[0.03] dark:text-slate-300">
            {session.reason}
          </p>
        ) : null}

        {session.updatedByName || shareUrl ? (
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] font-medium text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
            <span>
              {session.updatedByName ? (
                <>
                  Updated by{" "}
                  <strong className="font-semibold text-slate-700 dark:text-slate-200">
                    {session.updatedByName}
                  </strong>
                  {session.updatedByCohortLabel ? (
                    <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                      {session.updatedByCohortLabel}
                    </span>
                  ) : null}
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
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-500/15 active:scale-95 dark:text-emerald-300"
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
