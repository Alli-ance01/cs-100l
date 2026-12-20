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

  it("targets cohort, faculty, and eligible-cohort course scopes accurately", () => {
    const multiSubs: PushSubscriptionRecord[] = [
      {
        id: "csc-100-all",
        endpoint: "https://push.example/csc100",
        keys: { p256dh: "1", auth: "2" },
        cohortId: "computing-csc-100",
        facultyId: "computing",
        courseIds: null,
        updatedAt: "2026-12-18T00:00:00Z",
      },
      {
        id: "sen-100-all",
        endpoint: "https://push.example/sen100",
        keys: { p256dh: "3", auth: "4" },
        cohortId: "computing-sen-100",
        facultyId: "computing",
        courseIds: null,
        updatedAt: "2026-12-18T00:00:00Z",
      },
      {
        id: "sen-200-all",
        endpoint: "https://push.example/sen200",
        keys: { p256dh: "5", auth: "6" },
        cohortId: "computing-sen-200",
        facultyId: "computing",
        courseIds: null,
        updatedAt: "2026-12-18T00:00:00Z",
      },
      {
        id: "sci-phy-100",
        endpoint: "https://push.example/phy100",
        keys: { p256dh: "7", auth: "8" },
        cohortId: "science-phy-100",
        facultyId: "science",
        courseIds: null,
        updatedAt: "2026-12-18T00:00:00Z",
      },
    ];

    // Cohort-scoped notice hits ONLY SEN 100L
    expect(
      filterMatchingSubscriptions(multiSubs, {
        scope: "cohort",
        cohortId: "computing-sen-100",
      }).map((s) => s.id)
    ).toEqual(["sen-100-all"]);

    // Faculty-scoped notice hits ALL computing cohorts, not Science
    expect(
      filterMatchingSubscriptions(multiSubs, {
        scope: "faculty",
        facultyId: "computing",
      }).map((s) => s.id)
    ).toEqual(["csc-100-all", "sen-100-all", "sen-200-all"]);

    // Multi-department HQ notice targets ONLY selected cohorts
    expect(
      filterMatchingSubscriptions(multiSubs, {
        scope: "cohort",
        targetCohortIds: ["computing-csc-100", "computing-sen-100"],
      }).map((s) => s.id)
    ).toEqual(["csc-100-all", "sen-100-all"]);

    // Cohort-scoped course update respects course filter inside that single cohort only
    const cohortCourseSubs: PushSubscriptionRecord[] = [
      ...multiSubs,
      {
        id: "csc-100-bio-only",
        endpoint: "https://push.example/csc-bio",
        keys: { p256dh: "9", auth: "0" },
        cohortId: "computing-csc-100",
        facultyId: "computing",
        courseIds: ["bio-101"],
        updatedAt: "2026-12-18T00:00:00Z",
      },
    ];
    expect(
      filterMatchingSubscriptions(cohortCourseSubs, {
        scope: "cohort",
        cohortId: "computing-csc-100",
        courseId: "mth-101",
      }).map((s) => s.id)
    ).toEqual(["csc-100-all"]);

    // Shared 100L course hits CSC 100L + SEN 100L, NOT SEN 200L or Science
    expect(
      filterMatchingSubscriptions(multiSubs, {
        scope: "course",
        courseId: "mth-101",
        eligibleCohortIds: ["computing-csc-100", "computing-sen-100"],
      }).map((s) => s.id)
    ).toEqual(["csc-100-all", "sen-100-all"]);
  });
});
