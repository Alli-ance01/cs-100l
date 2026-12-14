import { describe, expect, it } from "vitest";
import { buildWhatsAppShareUrl, formatWhatsAppAlert } from "../whatsapp";

describe("WhatsApp alert formatter", () => {
  it("formats a venue change alert with old -> new venue and landmark", () => {
    const msg = formatWhatsAppAlert({
      type: "venue_changed",
      courseCode: "CSC 101",
      courseTitle: "Introduction to Computer Science",
      dateISO: "2026-12-14",
      startTime: "08:00",
      endTime: "10:00",
      oldVenueName: "Faculty of Science LT (SLT)",
      newVenueName: "Large Lecture Theatre (LLT)",
      venueLandmark: "Behind Chemistry block",
      mapsUrl: "https://maps.google.com/?q=LLT",
      reason: "200L using SLT",
      repName: "Tunde",
      appUrl: "https://cs100l.vercel.app",
    });

    expect(msg).toContain("🚨 *VENUE CHANGED* — *CSC 101*");
    expect(msg).toContain("~Faculty of Science LT (SLT)~ → *Large Lecture Theatre (LLT)*");
    expect(msg).toContain("Landmark: Behind Chemistry block");
    expect(msg).toContain("Updated by: Tunde (CS 100L Rep)");
    expect(buildWhatsAppShareUrl(msg)).toContain("https://wa.me/?text=");
  });

  it("formats a cancelled class alert", () => {
    const msg = formatWhatsAppAlert({
      type: "cancelled",
      courseCode: "MTH 111",
      dateISO: "2026-12-14",
      startTime: "10:00",
      endTime: "12:00",
      reason: "Lecturer in Senate meeting",
      repName: "Ada",
    });

    expect(msg).toContain("⛔ *CLASS CANCELLED* — *MTH 111*");
    expect(msg).toContain("Note: Lecturer in Senate meeting");
  });
});
