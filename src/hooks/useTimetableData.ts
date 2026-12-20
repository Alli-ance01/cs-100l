"use client";

import { collection, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import { usePlatform } from "@/components/PlatformProvider";
import { getFirebaseClient, isFirebaseClientConfigured } from "@/lib/firebase-client";
import {
  doesAlertBelongToCohort,
  doesCohortItemBelongToCohort,
  doesOpenDeskBelongToCohort,
  getCohortCourses,
} from "@/lib/platform";
import type {
  AlertItem,
  Cohort,
  Course,
  CourseResource,
  CourseTask,
  DayOverride,
  ImpromptuSession,
  OpenDeskPublicItem,
  ScheduleSlot,
  Venue,
} from "@/lib/types";

export interface UseTimetableDataOptions {
  cohortOverride?: Cohort | null;
  includeAll?: boolean;
}

export interface TimetableDataState {
  configured: boolean;
  loading: boolean;
  isOnline: boolean;
  courses: Course[];
  allCourses: Course[];
  venues: Venue[];
  slots: ScheduleSlot[];
  overrides: DayOverride[];
  impromptu: ImpromptuSession[];
  tasks: CourseTask[];
  resources: CourseResource[];
  alerts: AlertItem[];
  allAlerts: AlertItem[];
  openDeskPublic: OpenDeskPublicItem[];
}

export function useTimetableData(options?: UseTimetableDataOptions): TimetableDataState {
  const { activeCohort } = usePlatform();
  const targetCohort = options?.includeAll
    ? null
    : options?.cohortOverride !== undefined
    ? options.cohortOverride
    : activeCohort;

  const configured = isFirebaseClientConfigured();
  const [loading, setLoading] = useState(configured);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  const [allCourses, setAllCourses] = useState<Course[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [allSlots, setAllSlots] = useState<ScheduleSlot[]>([]);
  const [allOverrides, setAllOverrides] = useState<DayOverride[]>([]);
  const [allImpromptu, setAllImpromptu] = useState<ImpromptuSession[]>([]);
  const [allTasks, setAllTasks] = useState<CourseTask[]>([]);
  const [allResources, setAllResources] = useState<CourseResource[]>([]);
  const [allAlerts, setAllAlerts] = useState<AlertItem[]>([]);
  const [allOpenDeskPublic, setAllOpenDeskPublic] = useState<OpenDeskPublicItem[]>([]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    const client = getFirebaseClient();
    if (!client) return;

    const { db } = client;
    let settled = 0;
    const markSettled = () => {
      settled += 1;
      if (settled >= 3) setLoading(false);
    };

    const safetyTimer = setTimeout(() => setLoading(false), 4500);

    const onErr = (err: unknown) => {
      console.warn("Firestore listener error:", err);
      setLoading(false);
    };

    const unsubCourses = onSnapshot(
      collection(db, "courses"),
      (snap) => {
        setAllCourses(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Course, "id">) }))
            .sort((a, b) => a.code.localeCompare(b.code))
        );
        markSettled();
      },
      onErr
    );

    const unsubVenues = onSnapshot(
      collection(db, "venues"),
      (snap) => {
        setVenues(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Venue, "id">) }))
            .sort((a, b) => a.name.localeCompare(b.name))
        );
        markSettled();
      },
      onErr
    );

    const unsubSlots = onSnapshot(
      collection(db, "scheduleSlots"),
      (snap) => {
        setAllSlots(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ScheduleSlot, "id">) }))
        );
        markSettled();
      },
      onErr
    );

    const unsubOverrides = onSnapshot(
      collection(db, "dayOverrides"),
      (snap) => {
        setAllOverrides(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DayOverride, "id">) }))
        );
        markSettled();
      },
      onErr
    );

    const unsubImpromptu = onSnapshot(
      collection(db, "impromptuSessions"),
      (snap) => {
        setAllImpromptu(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ImpromptuSession, "id">),
          }))
        );
      },
      onErr
    );

    const tasksQuery = query(
      collection(db, "tasks"),
      orderBy("dueDate", "asc"),
      limit(100)
    );
    const unsubTasks = onSnapshot(
      tasksQuery,
      (snap) => {
        setAllTasks(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CourseTask, "id">),
          }))
        );
      },
      onErr
    );

    const resourcesQuery = query(
      collection(db, "resources"),
      orderBy("createdAt", "desc"),
      limit(1500)
    );
    const unsubResources = onSnapshot(
      resourcesQuery,
      (snap) => {
        setAllResources(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CourseResource, "id">),
          }))
        );
      },
      onErr
    );

    const alertsQuery = query(
      collection(db, "alerts"),
      orderBy("createdAt", "desc"),
      limit(80)
    );
    const unsubAlerts = onSnapshot(
      alertsQuery,
      (snap) => {
        setAllAlerts(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AlertItem, "id">) }))
        );
      },
      onErr
    );

    const openDeskQuery = query(
      collection(db, "openDeskPublic"),
      orderBy("createdAt", "desc"),
      limit(100)
    );
    const unsubOpenDesk = onSnapshot(
      openDeskQuery,
      (snap) => {
        setAllOpenDeskPublic(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<OpenDeskPublicItem, "id">),
          }))
        );
      },
      onErr
    );

    return () => {
      clearTimeout(safetyTimer);
      unsubCourses();
      unsubVenues();
      unsubSlots();
      unsubOverrides();
      unsubImpromptu();
      unsubTasks();
      unsubResources();
      unsubAlerts();
      unsubOpenDesk();
    };
  }, []);

  const courses = useMemo(
    () => (targetCohort ? getCohortCourses(allCourses, targetCohort) : allCourses),
    [allCourses, targetCohort]
  );

  const courseIdSet = useMemo(
    () => new Set(courses.map((c) => c.id)),
    [courses]
  );

  // Weekly timetable, live overrides, impromptu sessions, tasks, notices, and OpenDesk
  // are strictly department-specific (cohortId). ONLY the Library (resources) is shared
  // across cohorts via the shared 100L course pool (courseIdSet).
  const slots = useMemo(
    () =>
      targetCohort
        ? allSlots.filter((s) => doesCohortItemBelongToCohort(s, targetCohort.id))
        : allSlots,
    [allSlots, targetCohort]
  );

  const overrides = useMemo(
    () =>
      targetCohort
        ? allOverrides.filter((o) => doesCohortItemBelongToCohort(o, targetCohort.id))
        : allOverrides,
    [allOverrides, targetCohort]
  );

  const impromptu = useMemo(
    () =>
      targetCohort
        ? allImpromptu.filter((i) => doesCohortItemBelongToCohort(i, targetCohort.id))
        : allImpromptu,
    [allImpromptu, targetCohort]
  );

  const tasks = useMemo(
    () =>
      targetCohort
        ? allTasks.filter((t) => doesCohortItemBelongToCohort(t, targetCohort.id))
        : allTasks,
    [allTasks, targetCohort]
  );

  const resources = useMemo(
    () =>
      targetCohort
        ? allResources.filter((r) => courseIdSet.has(r.courseId))
        : allResources,
    [allResources, targetCohort, courseIdSet]
  );

  const alerts = useMemo(
    () =>
      targetCohort
        ? allAlerts.filter((a) => doesAlertBelongToCohort(a, targetCohort, courseIdSet))
        : allAlerts,
    [allAlerts, targetCohort, courseIdSet]
  );

  const openDeskPublic = useMemo(
    () =>
      targetCohort
        ? allOpenDeskPublic.filter((item) =>
            doesOpenDeskBelongToCohort(item, targetCohort.id)
          )
        : allOpenDeskPublic,
    [allOpenDeskPublic, targetCohort]
  );

  return {
    configured,
    loading,
    isOnline,
    courses,
    allCourses,
    venues,
    slots,
    overrides,
    impromptu,
    tasks,
    resources,
    alerts,
    allAlerts,
    openDeskPublic,
  };
}
