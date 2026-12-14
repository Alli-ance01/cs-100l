"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { AlertItem } from "@/lib/types";

const LAST_SEEN_KEY = "cs100l_last_seen_alert_v1";

export function useUnreadAlerts(alerts: AlertItem[]) {
  const [lastSeenAt, setLastSeenAt] = useState<string>("");

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        setLastSeenAt(window.localStorage.getItem(LAST_SEEN_KEY) || "");
      } catch {
        // Ignore storage errors
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const markAllSeen = useCallback(() => {
    const latest = alerts[0]?.createdAt || new Date().toISOString();
    setLastSeenAt(latest);
    try {
      window.localStorage.setItem(LAST_SEEN_KEY, latest);
    } catch {
      // Ignore storage errors
    }
  }, [alerts]);

  const unreadCount = useMemo(() => {
    if (alerts.length === 0) return 0;
    if (!lastSeenAt) return Math.min(alerts.length, 9);
    const seenMs = new Date(lastSeenAt).getTime();
    return alerts.filter((a) => new Date(a.createdAt).getTime() > seenMs).length;
  }, [alerts, lastSeenAt]);

  return { unreadCount, markAllSeen };
}
