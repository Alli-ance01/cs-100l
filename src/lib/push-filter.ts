import { DEFAULT_COHORT_ID, DEFAULT_FACULTY_ID } from "./platform";
import type { AlertScope, PushSubscriptionRecord } from "./types";

export interface ScopedPushTarget {
  scope: AlertScope;
  courseId?: string;
  eligibleCohortIds?: string[];
  cohortId?: string;
  targetCohortIds?: string[];
  facultyId?: string;
}

/**
 * Returns subscriptions that should receive a push alert.
 *
 * Supports both:
 * - Legacy call: `filterMatchingSubscriptions(subs, courseId)`
 * - Scoped call: `filterMatchingSubscriptions(subs, { scope, courseId, eligibleCohortIds, cohortId, targetCohortIds, facultyId })`
 *
 * Legacy subscriptions without `cohortId` or `facultyId` default to CS 100L / Faculty of Computing.
 */
export function filterMatchingSubscriptions(
  subscriptions: PushSubscriptionRecord[],
  target?: string | ScopedPushTarget
): PushSubscriptionRecord[] {
  if (!target) return subscriptions;

  if (typeof target === "string") {
    return subscriptions.filter((sub) => {
      if (!sub.courseIds || sub.courseIds.length === 0) return true;
      return sub.courseIds.includes(target);
    });
  }

  const { scope, courseId, eligibleCohortIds, cohortId, targetCohortIds, facultyId } = target;

  if (scope === "faculty") {
    const targetFaculty = facultyId || DEFAULT_FACULTY_ID;
    return subscriptions.filter(
      (sub) => (sub.facultyId || DEFAULT_FACULTY_ID) === targetFaculty
    );
  }

  if (scope === "cohort") {
    const targetSet =
      targetCohortIds && targetCohortIds.length > 0
        ? new Set(targetCohortIds)
        : new Set([cohortId || DEFAULT_COHORT_ID]);
    return subscriptions.filter((sub) => {
      const subCohort = sub.cohortId || DEFAULT_COHORT_ID;
      if (!targetSet.has(subCohort)) return false;
      if (!courseId) return true;
      if (!sub.courseIds || sub.courseIds.length === 0) return true;
      return sub.courseIds.includes(courseId);
    });
  }

  // scope === "course"
  const cohortSet =
    eligibleCohortIds && eligibleCohortIds.length > 0
      ? new Set(eligibleCohortIds)
      : null;

  return subscriptions.filter((sub) => {
    const subCohort = sub.cohortId || DEFAULT_COHORT_ID;
    if (cohortSet && !cohortSet.has(subCohort)) {
      return false;
    }
    if (!courseId) return true;
    if (!sub.courseIds || sub.courseIds.length === 0) return true;
    return sub.courseIds.includes(courseId);
  });
}
