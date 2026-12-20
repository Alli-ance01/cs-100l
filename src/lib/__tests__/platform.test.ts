import { describe, expect, it } from "vitest";
import {
  canRepCollaborateOnCourse,
  canRepManageCourseSetup,
  DEFAULT_COHORTS,
  DEFAULT_DEPARTMENTS,
  DEFAULT_FACULTIES,
  DEFAULT_PLATFORM_CONFIG,
  doesAlertBelongToCohort,
  doesCohortItemBelongToCohort,
  doesCourseBelongToCohort,
  doesOpenDeskBelongToCohort,
  getEligibleCohortIdsForCourse,
  isMultiDepartmentActive,
  normalizeWhatsAppDigits,
  splitBrandWordmark,
} from "../platform";
import type { Cohort, Course, RepProfile } from "../types";

describe("multi-department platform registry & scoping", () => {
  const csc100 = DEFAULT_COHORTS.find((c) => c.id === "computing-csc-100")!;
  const sen100 = DEFAULT_COHORTS.find((c) => c.id === "computing-sen-100")!;
  const sen200: Cohort = {
    id: "computing-sen-200",
    facultyId: "computing",
    departmentId: "sen",
    level: 200,
    label: "Software Engineering · 200L",
    shortLabel: "SEN 200L",
    curriculumPoolId: null,
    enabled: true,
  };
  const allCohorts = [...DEFAULT_COHORTS, sen200];

  const legacySharedCourse: Course = {
    id: "mth-101",
    code: "MTH 101",
    title: "Elementary Mathematics I",
    units: 2,
    isElective: false,
    lecturer: "TBA",
    active: true,
  };

  const deptOnlyCourse: Course = {
    id: "sen-201",
    code: "SEN 201",
    title: "Software Engineering Foundations",
    units: 3,
    isElective: false,
    lecturer: "TBA",
    curriculumPoolId: null,
    cohortIds: ["computing-sen-200"],
    active: true,
  };

  it("stays in stealth CS-only mode by default until master toggle + 2+ depts are enabled", () => {
    expect(
      isMultiDepartmentActive(
        DEFAULT_PLATFORM_CONFIG,
        DEFAULT_FACULTIES,
        DEFAULT_DEPARTMENTS,
        DEFAULT_COHORTS
      )
    ).toBe(false);

    // Master ON, still only 1 enabled department -> still false
    expect(
      isMultiDepartmentActive(
        { ...DEFAULT_PLATFORM_CONFIG, multiDepartmentEnabled: true },
        DEFAULT_FACULTIES,
        DEFAULT_DEPARTMENTS,
        DEFAULT_COHORTS
      )
    ).toBe(false);

    // Master ON + SEN enabled -> active
    const deptsWithSen = DEFAULT_DEPARTMENTS.map((d) =>
      d.id === "sen" ? { ...d, enabled: true } : d
    );
    const cohortsWithSen = DEFAULT_COHORTS.map((c) =>
      c.id === "computing-sen-100" ? { ...c, enabled: true } : c
    );
    expect(
      isMultiDepartmentActive(
        { ...DEFAULT_PLATFORM_CONFIG, multiDepartmentEnabled: true },
        DEFAULT_FACULTIES,
        deptsWithSen,
        cohortsWithSen
      )
    ).toBe(true);
  });

  it("shares 100L pool courses across all Computing 100L cohorts while isolating 200L dept courses", () => {
    expect(doesCourseBelongToCohort(legacySharedCourse, csc100)).toBe(true);
    expect(doesCourseBelongToCohort(legacySharedCourse, sen100)).toBe(true);
    expect(doesCourseBelongToCohort(legacySharedCourse, sen200)).toBe(false);

    expect(doesCourseBelongToCohort(deptOnlyCourse, sen200)).toBe(true);
    expect(doesCourseBelongToCohort(deptOnlyCourse, sen100)).toBe(false);
    expect(doesCourseBelongToCohort(deptOnlyCourse, csc100)).toBe(false);

    expect(getEligibleCohortIdsForCourse(legacySharedCourse, allCohorts)).toEqual([
      "computing-csc-100",
      "computing-sen-100",
      "computing-cyb-100",
      "computing-dsc-100",
      "computing-ict-100",
    ]);
    expect(getEligibleCohortIdsForCourse(deptOnlyCourse, allCohorts)).toEqual([
      "computing-sen-200",
    ]);
  });

  it("allows collaborative daily updates on shared courses while locking master setup to Super Admin by default", () => {
    const senLeadRep: Pick<
      RepProfile,
      "role" | "permissions" | "cohortId" | "isSuperAdmin"
    > = {
      role: "lead_rep",
      cohortId: "computing-sen-100",
      isSuperAdmin: false,
    };
    const sen200LeadRep: Pick<
      RepProfile,
      "role" | "permissions" | "cohortId" | "isSuperAdmin"
    > = {
      role: "lead_rep",
      cohortId: "computing-sen-200",
      isSuperAdmin: false,
    };
    const superAdmin: Pick<
      RepProfile,
      "role" | "permissions" | "cohortId" | "isSuperAdmin"
    > = {
      role: "lead_rep",
      cohortId: "computing-csc-100",
      isSuperAdmin: true,
    };

    // Collaborative daily updates
    expect(canRepCollaborateOnCourse(senLeadRep, legacySharedCourse, allCohorts)).toBe(true);
    expect(canRepCollaborateOnCourse(senLeadRep, deptOnlyCourse, allCohorts)).toBe(false);

    // Master setup lock when allowSharedSetupEdits = false
    expect(
      canRepManageCourseSetup(
        senLeadRep,
        legacySharedCourse,
        { allowSharedSetupEdits: false },
        allCohorts
      )
    ).toBe(false);
    expect(
      canRepManageCourseSetup(
        superAdmin,
        legacySharedCourse,
        { allowSharedSetupEdits: false },
        allCohorts
      )
    ).toBe(true);
    // Dept-only course can always be managed by its own Lead Rep
    expect(
      canRepManageCourseSetup(
        sen200LeadRep,
        deptOnlyCourse,
        { allowSharedSetupEdits: false },
        allCohorts
      )
    ).toBe(true);
    // Unlocked shared setup allows SEN Lead Rep too
    expect(
      canRepManageCourseSetup(
        senLeadRep,
        legacySharedCourse,
        { allowSharedSetupEdits: true },
        allCohorts
      )
    ).toBe(true);
  });

  it("isolates department notices, tasks, slots & OpenDesk while delivering Faculty & multi-dept HQ notices", () => {
    const cyb100 = DEFAULT_COHORTS.find((c) => c.id === "computing-cyb-100")!;
    const cscCourses = new Set(["mth-101"]);
    const senCourses = new Set(["mth-101"]);

    // Department notice stays strictly in CSC 100L
    expect(
      doesAlertBelongToCohort(
        { scope: "cohort", cohortId: "computing-csc-100", type: "general" },
        csc100,
        cscCourses
      )
    ).toBe(true);
    expect(
      doesAlertBelongToCohort(
        { scope: "cohort", cohortId: "computing-csc-100", type: "general" },
        sen100,
        senCourses
      )
    ).toBe(false);

    // Virtual link / class update from CSC 100L stays strictly in CSC 100L (does NOT leak to SEN 100L)
    expect(
      doesAlertBelongToCohort(
        { scope: "cohort", cohortId: "computing-csc-100", courseId: "mth-101", type: "virtual_link" },
        csc100,
        cscCourses
      )
    ).toBe(true);
    expect(
      doesAlertBelongToCohort(
        { scope: "cohort", cohortId: "computing-csc-100", courseId: "mth-101", type: "virtual_link" },
        sen100,
        senCourses
      )
    ).toBe(false);

    // Faculty-wide HQ notice reaches every department in the faculty
    expect(
      doesAlertBelongToCohort(
        { scope: "faculty", facultyId: "computing", type: "general" },
        sen100,
        senCourses
      )
    ).toBe(true);
    expect(
      doesAlertBelongToCohort(
        { scope: "faculty", facultyId: "computing", type: "general" },
        cyb100,
        senCourses
      )
    ).toBe(true);

    // Selected-departments HQ notice reaches ONLY the chosen departments
    const jointNotice = {
      scope: "cohort" as const,
      cohortId: "computing-csc-100",
      targetCohortIds: ["computing-csc-100", "computing-sen-100"],
      type: "general" as const,
    };
    expect(doesAlertBelongToCohort(jointNotice, csc100)).toBe(true);
    expect(doesAlertBelongToCohort(jointNotice, sen100)).toBe(true);
    expect(doesAlertBelongToCohort(jointNotice, cyb100)).toBe(false);

    // Cohort-scoped slots, overrides, impromptu sessions, tasks & OpenDesk items stay isolated
    expect(doesCohortItemBelongToCohort({}, "computing-csc-100")).toBe(true);
    expect(doesCohortItemBelongToCohort({}, "computing-sen-100")).toBe(false);
    expect(
      doesCohortItemBelongToCohort({ cohortId: "computing-sen-100" }, "computing-sen-100")
    ).toBe(true);
    expect(doesOpenDeskBelongToCohort({}, "computing-csc-100")).toBe(true);
    expect(doesOpenDeskBelongToCohort({}, "computing-sen-100")).toBe(false);
    expect(
      doesOpenDeskBelongToCohort({ cohortId: "computing-sen-100" }, "computing-sen-100")
    ).toBe(true);
  });

  it("splits configurable brand wordmarks cleanly", () => {
    expect(splitBrandWordmark("2k31FOC")).toEqual({ prefix: "2k31", accent: "FOC" });
    expect(splitBrandWordmark("CompDesk")).toEqual({ prefix: "Comp", accent: "Desk" });
    expect(splitBrandWordmark("UI Desk")).toEqual({ prefix: "UI ", accent: "Desk" });
  });

  it("normalizes Nigerian and international phone numbers for WhatsApp links", () => {
    expect(normalizeWhatsAppDigits("0801 234 5678")).toBe("2348012345678");
    expect(normalizeWhatsAppDigits("0909-111-2222")).toBe("2349091112222");
    expect(normalizeWhatsAppDigits("+234 801 234 5678")).toBe("2348012345678");
    expect(normalizeWhatsAppDigits("2348012345678")).toBe("2348012345678");
    expect(normalizeWhatsAppDigits("   ")).toBe("");
  });
});
