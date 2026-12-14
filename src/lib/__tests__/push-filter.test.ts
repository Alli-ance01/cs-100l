import { describe, expect, it } from "vitest";
import { filterMatchingSubscriptions } from "../push-filter";
import type { PushSubscriptionRecord } from "../types";

describe("push subscription course filtering", () => {
  const subs: PushSubscriptionRecord[] = [
    {
      id: "sub-all",
      endpoint: "https://push.example/1",
      keys: { p256dh: "a", auth: "b" },
      courseIds: null,
      updatedAt: "2026-12-14T00:00:00Z",
    },
    {
      id: "sub-csc-only",
      endpoint: "https://push.example/2",
      keys: { p256dh: "c", auth: "d" },
      courseIds: ["csc-101", "csc-102"],
      updatedAt: "2026-12-14T00:00:00Z",
    },
    {
      id: "sub-bio-only",
      endpoint: "https://push.example/3",
      keys: { p256dh: "e", auth: "f" },
      courseIds: ["bio-101"],
      updatedAt: "2026-12-14T00:00:00Z",
    },
  ];

  it("matches subscribers with null courseIds or matching courseId", () => {
    const matches = filterMatchingSubscriptions(subs, "csc-101");
    expect(matches.map((m) => m.id)).toEqual(["sub-all", "sub-csc-only"]);
  });

  it("excludes subscribers who deselected an elective", () => {
    const matches = filterMatchingSubscriptions(subs, "chm-101");
    expect(matches.map((m) => m.id)).toEqual(["sub-all"]);
  });
});
