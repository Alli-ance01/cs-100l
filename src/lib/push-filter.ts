import type { PushSubscriptionRecord } from "./types";

/**
 * Returns subscriptions that should receive an alert for `courseId`.
 * A subscription with `courseIds === null` or empty array receives all updates.
 */
export function filterMatchingSubscriptions(
  subscriptions: PushSubscriptionRecord[],
  courseId?: string
): PushSubscriptionRecord[] {
  if (!courseId) return subscriptions;
  return subscriptions.filter((sub) => {
    if (!sub.courseIds || sub.courseIds.length === 0) return true;
    return sub.courseIds.includes(courseId);
  });
}
