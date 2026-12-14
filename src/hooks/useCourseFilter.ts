"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "cs100l_selected_courses_v1";

/**
 * Per-device course filter stored in localStorage.
 * `null` means "show all courses" (default for zero-friction first visit).
 */
export function useCourseFilter() {
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[] | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            setSelectedCourseIds(parsed);
          }
        }
      } catch {
        // Ignore malformed storage
      } finally {
        setHydrated(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const syncPushSubscriptionFilter = useCallback(async (nextFilter: string[] | null) => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (!sub) return;
      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscription: sub.toJSON(),
          courseIds: nextFilter,
        }),
      });
    } catch {
      // Best-effort sync
    }
  }, []);

  const updateFilter = useCallback(
    (next: string[] | null) => {
      setSelectedCourseIds(next);
      try {
        if (next === null) {
          window.localStorage.removeItem(STORAGE_KEY);
        } else {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        }
      } catch {
        // Ignore storage quota errors
      }
      void syncPushSubscriptionFilter(next);
    },
    [syncPushSubscriptionFilter]
  );

  return {
    selectedCourseIds,
    hydrated,
    updateFilter,
  };
}
