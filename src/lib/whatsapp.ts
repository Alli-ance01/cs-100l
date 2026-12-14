import { formatHumanDate, formatTime12h } from "./time";
import type { AlertType } from "./types";

export interface WhatsAppAlertInput {
  type: AlertType;
  courseCode: string;
  courseTitle?: string;
  dateISO: string;
  startTime: string;
  endTime: string;
  oldVenueName?: string;
  newVenueName?: string;
  venueLandmark?: string;
  mapsUrl?: string;
  reason?: string;
  impromptuTitle?: string;
  repName: string;
  appUrl?: string;
}

const HEADERS: Record<AlertType, string> = {
  venue_changed: "🚨 *VENUE CHANGED*",
  cancelled: "⛔ *CLASS CANCELLED*",
  delayed: "⏰ *TIME RESCHEDULED*",
  lecturer_in_class: "✅ *LECTURER IN CLASS*",
  impromptu: "📢 *IMPROMPTU CLASS / TEST*",
  reverted: "🔄 *SCHEDULE RESTORED*",
  general: "📣 *CLASS UPDATE*",
};

export function formatWhatsAppAlert(input: WhatsAppAlertInput): string {
  const lines: string[] = [];
  const header = HEADERS[input.type] ?? HEADERS.general;

  lines.push(`${header} — *${input.courseCode}*`);
  if (input.impromptuTitle) {
    lines.push(`Topic: ${input.impromptuTitle}`);
  } else if (input.courseTitle) {
    lines.push(`Course: ${input.courseTitle}`);
  }

  lines.push(
    `Date & Time: ${formatHumanDate(input.dateISO)} · ${formatTime12h(
      input.startTime
    )} – ${formatTime12h(input.endTime)}`
  );

  if (input.type === "venue_changed" && input.oldVenueName && input.newVenueName) {
    lines.push(`Venue: ~${input.oldVenueName}~ → *${input.newVenueName}*`);
  } else if (input.newVenueName) {
    lines.push(`Venue: *${input.newVenueName}*`);
  }

  if (input.venueLandmark) {
    lines.push(`Landmark: ${input.venueLandmark}`);
  }

  if (input.mapsUrl) {
    lines.push(`Map: ${input.mapsUrl}`);
  }

  if (input.reason) {
    lines.push(`Note: ${input.reason}`);
  }

  lines.push(`Updated by: ${input.repName} (CS 100L Rep)`);

  if (input.appUrl) {
    lines.push(`Live tracker: ${input.appUrl}`);
  }

  return lines.join("\n");
}

export function buildWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
