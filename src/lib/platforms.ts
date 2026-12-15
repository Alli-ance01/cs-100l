import type { VirtualPlatform } from "./types";

export const PLATFORM_LABELS: Record<VirtualPlatform, string> = {
  zoom: "Zoom",
  google_meet: "Google Meet",
  ui_lms: "UI LMS Portal",
  telegram: "Telegram",
  teams: "Microsoft Teams",
  other: "Online Class",
};

export function getPlatformLabel(platform?: VirtualPlatform): string {
  if (!platform) return "Virtual Class";
  return PLATFORM_LABELS[platform] ?? "Virtual Class";
}
