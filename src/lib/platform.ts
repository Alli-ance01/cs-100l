import { resolveRepPermissions } from "./rep-permissions";
import type {
  AlertItem,
  Cohort,
  Course,
  Department,
  Faculty,
  OpenDeskPublicItem,
  OpenDeskSubmission,
  PlatformConfig,
  RepProfile,
} from "./types";

export const DEFAULT_FACULTY_ID = "computing";
export const DEFAULT_DEPARTMENT_ID = "csc";
export const DEFAULT_COHORT_ID = "computing-csc-100";
export const DEFAULT_CURRICULUM_POOL_ID = "computing-100";

export const DEFAULT_PLATFORM_CONFIG: PlatformConfig = {
  multiDepartmentEnabled: false,
  brandName: "2k31FOC",
  brandTagline: "UI Faculty of Computing · WAT",
  defaultCohortId: DEFAULT_COHORT_ID,
  allowSharedSetupEdits: false,
  showRepContacts: false,
};

export const DEFAULT_FACULTIES: Faculty[] = [
  {
    id: DEFAULT_FACULTY_ID,
    name: "Faculty of Computing",
    shortName: "Computing",
    enabled: true,
    order: 1,
  },
];

export const DEFAULT_DEPARTMENTS: Department[] = [
  {
    id: "csc",
    facultyId: DEFAULT_FACULTY_ID,
    name: "Computer Science",
    code: "CSC",
    enabled: true,
    order: 1,
  },
  {
    id: "sen",
    facultyId: DEFAULT_FACULTY_ID,
    name: "Software Engineering",
    code: "SEN",
    enabled: false,
    order: 2,
  },
  {
    id: "cyb",
    facultyId: DEFAULT_FACULTY_ID,
    name: "Cybersecurity",
    code: "CYB",
    enabled: false,
    order: 3,
  },
  {
    id: "dsc",
    facultyId: DEFAULT_FACULTY_ID,
    name: "Data Science",
    code: "DSC",
    enabled: false,
    order: 4,
  },
  {
    id: "ict",
    facultyId: DEFAULT_FACULTY_ID,
    name: "Information & Communication Technology",
    code: "ICT",
    enabled: false,
    order: 5,
  },
];

export const DEFAULT_COHORTS: Cohort[] = [
  {
    id: "computing-csc-100",
    facultyId: DEFAULT_FACULTY_ID,
    departmentId: "csc",
    level: 100,
    label: "Computer Science · 100L",
    shortLabel: "CSC 100L",
    curriculumPoolId: DEFAULT_CURRICULUM_POOL_ID,
    enabled: true,
  },
  {
    id: "computing-sen-100",
    facultyId: DEFAULT_FACULTY_ID,
    departmentId: "sen",
    level: 100,
    label: "Software Engineering · 100L",
    shortLabel: "SEN 100L",
    curriculumPoolId: DEFAULT_CURRICULUM_POOL_ID,
    enabled: false,
  },
  {
    id: "computing-cyb-100",
    facultyId: DEFAULT_FACULTY_ID,
    departmentId: "cyb",
    level: 100,
    label: "Cybersecurity · 100L",
    shortLabel: "CYB 100L",
    curriculumPoolId: DEFAULT_CURRICULUM_POOL_ID,
    enabled: false,
  },
  {
    id: "computing-dsc-100",
    facultyId: DEFAULT_FACULTY_ID,
    departmentId: "dsc",
    level: 100,
    label: "Data Science · 100L",
    shortLabel: "DSC 100L",
    curriculumPoolId: DEFAULT_CURRICULUM_POOL_ID,
    enabled: false,
  },
  {
    id: "computing-ict-100",
    facultyId: DEFAULT_FACULTY_ID,
    departmentId: "ict",
    level: 100,
    label: "ICT · 100L",
    shortLabel: "ICT 100L",
    curriculumPoolId: DEFAULT_CURRICULUM_POOL_ID,
    enabled: false,
  },
];

export function slugifyPlatformId(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function isCohortPubliclyEnabled(
  cohort: Cohort,
  faculties: Faculty[],
  departments: Department[]
): boolean {
  if (!cohort.enabled) return false;
  const dept = departments.find((d) => d.id === cohort.departmentId);
  if (!dept || !dept.enabled) return false;
  const faculty = faculties.find((f) => f.id === cohort.facultyId);
  if (!faculty || !faculty.enabled) return false;
  return true;
}

export function getPublicCohorts(
  faculties: Faculty[],
  departments: Department[],
  cohorts: Cohort[]
): Cohort[] {
  const facOrder = new Map(faculties.map((f) => [f.id, f.order ?? 99]));
  const deptOrder = new Map(departments.map((d) => [d.id, d.order ?? 99]));

  return cohorts
    .filter((c) => isCohortPubliclyEnabled(c, faculties, departments))
    .sort((a, b) => {
      const fDiff = (facOrder.get(a.facultyId) ?? 99) - (facOrder.get(b.facultyId) ?? 99);
      if (fDiff !== 0) return fDiff;
      const dDiff = (deptOrder.get(a.departmentId) ?? 99) - (deptOrder.get(b.departmentId) ?? 99);
      if (dDiff !== 0) return dDiff;
      return a.level - b.level;
    });
}

export function isMultiDepartmentActive(
  config: PlatformConfig,
  faculties: Faculty[],
  departments: Department[],
  cohorts: Cohort[]
): boolean {
  if (!config.multiDepartmentEnabled) return false;
  return getPublicCohorts(faculties, departments, cohorts).length > 1;
}

/**
 * Resolves a course's effective curriculumPoolId for backward compatibility.
 * Legacy CS 100L courses without curriculumPoolId or cohortIds belong to "computing-100".
 */
export function getCourseEffectivePoolId(course: Pick<Course, "curriculumPoolId" | "cohortIds">): string | null {
  if (course.curriculumPoolId) return course.curriculumPoolId;
  if (course.cohortIds && course.cohortIds.length > 0) return null;
  if (course.curriculumPoolId === null) return null;
  return DEFAULT_CURRICULUM_POOL_ID;
}

export function doesCourseBelongToCohort(
  course: Pick<Course, "curriculumPoolId" | "cohortIds">,
  cohort: Pick<Cohort, "id" | "curriculumPoolId"> | null | undefined
): boolean {
  if (!cohort) return true;
  if (course.cohortIds && course.cohortIds.includes(cohort.id)) {
    return true;
  }
  const coursePool = getCourseEffectivePoolId(course);
  if (coursePool && cohort.curriculumPoolId && coursePool === cohort.curriculumPoolId) {
    return true;
  }
  return false;
}

export function getCohortCourses(
  courses: Course[],
  cohort: Pick<Cohort, "id" | "curriculumPoolId"> | null | undefined
): Course[] {
  if (!cohort) return courses;
  return courses.filter((c) => doesCourseBelongToCohort(c, cohort));
}

export function getEligibleCohortIdsForCourse(
  course: Pick<Course, "curriculumPoolId" | "cohortIds">,
  cohorts: Cohort[]
): string[] {
  const matched = cohorts
    .filter((cohort) => doesCourseBelongToCohort(course, cohort))
    .map((cohort) => cohort.id);
  if (matched.length === 0) {
    return [DEFAULT_COHORT_ID];
  }
  return matched;
}

export function doesAlertBelongToCohort(
  alert: Pick<AlertItem, "scope" | "cohortId" | "targetCohortIds" | "facultyId" | "courseId" | "type">,
  cohort: Pick<Cohort, "id" | "facultyId"> | null | undefined,
  // Kept optional for backward compatibility with callers; department notices & class alerts are cohort-scoped.
  _cohortCourseIds?: Set<string>
): boolean {
  void _cohortCourseIds;
  if (!cohort) return true;

  if (alert.scope === "faculty") {
    return (alert.facultyId || DEFAULT_FACULTY_ID) === cohort.facultyId;
  }

  if (alert.targetCohortIds && alert.targetCohortIds.length > 0) {
    return alert.targetCohortIds.includes(cohort.id);
  }

  // Department-specific notices, live class alerts, and task alerts (legacy docs default to CSC 100L)
  return (alert.cohortId || DEFAULT_COHORT_ID) === cohort.id;
}

export function doesCohortItemBelongToCohort(
  item: { cohortId?: string },
  cohortId: string
): boolean {
  return (item.cohortId || DEFAULT_COHORT_ID) === cohortId;
}

export function doesOpenDeskBelongToCohort(
  item: Pick<OpenDeskSubmission | OpenDeskPublicItem, "cohortId">,
  cohortId: string
): boolean {
  return doesCohortItemBelongToCohort(item, cohortId);
}

export function getEffectiveRepCohortId(
  rep: Pick<RepProfile, "cohortId"> | null | undefined
): string {
  return rep?.cohortId || DEFAULT_COHORT_ID;
}

export function getRepCohortBadge(
  rep: Pick<RepProfile, "cohortId" | "cohortLabel" | "departmentCode"> | null | undefined,
  cohorts: Cohort[] = DEFAULT_COHORTS
): string {
  if (!rep) return "CSC 100L";
  if (rep.cohortLabel?.trim()) return rep.cohortLabel.trim();
  const cohortId = getEffectiveRepCohortId(rep);
  const cohort = cohorts.find((c) => c.id === cohortId);
  if (cohort?.shortLabel) return cohort.shortLabel;
  if (rep.departmentCode) return `${rep.departmentCode} 100L`;
  return "CSC 100L";
}

/**
 * Any active rep whose cohort offers a course (or Super Admin) can collaboratively post
 * daily overrides, virtual links, impromptu sessions, tasks, and library materials for it.
 */
export function canRepCollaborateOnCourse(
  rep: Pick<RepProfile, "cohortId" | "isSuperAdmin">,
  course: Pick<Course, "curriculumPoolId" | "cohortIds">,
  cohorts: Cohort[]
): boolean {
  if (rep.isSuperAdmin) return true;
  const repCohort = cohorts.find((c) => c.id === getEffectiveRepCohortId(rep));
  if (!repCohort) return false;
  return doesCourseBelongToCohort(course, repCohort);
}

/**
 * Editing or deleting master shared course/timetable definitions is restricted to Super Admin
 * unless `config.allowSharedSetupEdits` is explicitly enabled in `/hq`.
 * Department-only courses can always be edited by that department's reps with `canManageSetup`.
 */
export function canRepManageCourseSetup(
  rep: Pick<RepProfile, "role" | "permissions" | "cohortId" | "isSuperAdmin">,
  course: Pick<Course, "curriculumPoolId" | "cohortIds"> | null,
  config: Pick<PlatformConfig, "allowSharedSetupEdits">,
  cohorts: Cohort[]
): boolean {
  if (rep.isSuperAdmin) return true;
  if (!resolveRepPermissions(rep).canManageSetup) return false;

  const repCohort = cohorts.find((c) => c.id === getEffectiveRepCohortId(rep));
  if (!repCohort) return false;

  // Creating a brand-new course: allowed for own dept; shared pool needs allowSharedSetupEdits
  if (!course) {
    return true;
  }

  if (!doesCourseBelongToCohort(course, repCohort)) {
    return false;
  }

  const sharedPoolId = getCourseEffectivePoolId(course);
  if (sharedPoolId) {
    return Boolean(config.allowSharedSetupEdits);
  }
  return true;
}

export function normalizeWhatsAppDigits(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, "");
  if (!digits) return "";
  // Auto-convert Nigerian 11-digit local mobile numbers (e.g. 080..., 090..., 070...) to 234...
  if (digits.length === 11 && digits.startsWith("0")) {
    return `234${digits.slice(1)}`;
  }
  return digits;
}

export function splitBrandWordmark(brandName: string): { prefix: string; accent: string } {
  const cleaned = brandName.trim() || "2k31FOC";
  // e.g. "2k31FOC" -> prefix: "2k31", accent: "FOC"
  const suffixAcronymMatch = cleaned.match(/^(\d+[a-zA-Z]*\d+)([A-Z]{2,})$/);
  if (suffixAcronymMatch) {
    return { prefix: suffixAcronymMatch[1]!, accent: suffixAcronymMatch[2]! };
  }
  const deskMatch = cleaned.match(/^(.+?)(Desk)$/i);
  if (deskMatch) {
    return { prefix: deskMatch[1]!, accent: deskMatch[2]! };
  }
  const spaceIdx = cleaned.indexOf(" ");
  if (spaceIdx > 0) {
    return {
      prefix: cleaned.slice(0, spaceIdx + 1),
      accent: cleaned.slice(spaceIdx + 1),
    };
  }
  if (cleaned.length <= 3) {
    return { prefix: cleaned, accent: "" };
  }
  return { prefix: cleaned.slice(0, 2), accent: cleaned.slice(2) };
}
