import { describe, expect, it } from "vitest";
import { normalizeVapidSubject } from "../web-push-server";

describe("web push server helpers", () => {
  it("normalizes VAPID_SUBJECT emails, quotes, and URLs", () => {
    expect(normalizeVapidSubject("rep@gmail.com")).toBe("mailto:rep@gmail.com");
    expect(normalizeVapidSubject('"mailto:rep@gmail.com"')).toBe("mailto:rep@gmail.com");
    expect(normalizeVapidSubject("https://2k31foc.alliancedev.online")).toBe(
      "https://2k31foc.alliancedev.online"
    );
    expect(normalizeVapidSubject("")).toBe("mailto:cs100l-rep@example.com");
  });
});
