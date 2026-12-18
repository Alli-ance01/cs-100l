import { getPlatformLabel } from "./platforms";
import { formatHumanDate, formatTime12h } from "./time";
import type { AlertType, VirtualPlatform } from "./types";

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
  platform?: VirtualPlatform;
  meetingUrl?: string;
  meetingCode?: string;
  reason?: string;
  impromptuTitle?: string;
  repName: string;
  repCohortLabel?: string;
  appUrl?: string;
}

const HEADERS: Record<AlertType, string> = {
  venue_changed: "🚨 *VENUE CHANGED*",
  virtual_link: "💻 *VIRTUAL CLASS LINK*",
  cancelled: "⛔ *CLASS CANCELLED*",
  delayed: "⏰ *TIME RESCHEDULED*",
  lecturer_in_class: "✅ *LECTURER IN CLASS*",
  impromptu: "📢 *IMPROMPTU CLASS / TEST*",
  reverted: "🔄 *SCHEDULE RESTORED*",
  task: "📝 *NEW TASK / ASSIGNMENT*",
  resource: "📚 *NEW STUDY MATERIAL*",
  opendesk: "💬 *OPENDESK RESPONSE*",
  general: "📣 *CLASS ANNOUNCEMENT*",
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

  if (input.meetingUrl) {
    lines.push(`Platform: *${getPlatformLabel(input.platform)}*`);
    lines.push(`Join Link: ${input.meetingUrl}`);
    if (input.meetingCode) {
      lines.push(`ID / Passcode: ${input.meetingCode}`);
    }
  } else if (input.type === "venue_changed" && input.oldVenueName && input.newVenueName) {
    lines.push(`Venue: ~${input.oldVenueName}~ → *${input.newVenueName}*`);
  } else if (input.newVenueName) {
    lines.push(`Venue: *${input.newVenueName}*`);
  }

  if (input.venueLandmark && !input.meetingUrl) {
    lines.push(`Landmark: ${input.venueLandmark}`);
  }

  if (input.mapsUrl && !input.meetingUrl) {
    lines.push(`Map: ${input.mapsUrl}`);
  }

  if (input.reason) {
    lines.push(`Note: ${input.reason}`);
  }

  lines.push(`Updated by: ${input.repName} (${input.repCohortLabel || "CS 100L"} Rep)`);

  if (input.appUrl) {
    lines.push(`Live tracker: ${input.appUrl}`);
  }

  return lines.join("\n");
}

export function buildWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
