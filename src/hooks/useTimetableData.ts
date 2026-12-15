"use client";

import { collection, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { useEffect, useState } from "react";
import { getFirebaseClient, isFirebaseClientConfigured } from "@/lib/firebase-client";
import type {
  AlertItem,
  Course,
  CourseResource,
  CourseTask,
  DayOverride,
  ImpromptuSession,
  OpenDeskPublicItem,
  ScheduleSlot,
  Venue,
} from "@/lib/types";

export interface TimetableDataState {
  configured: boolean;
  loading: boolean;
  isOnline: boolean;
  courses: Course[];
  venues: Venue[];
  slots: ScheduleSlot[];
  overrides: DayOverride[];
  impromptu: ImpromptuSession[];
  tasks: CourseTask[];
  resources: CourseResource[];
  alerts: AlertItem[];
  openDeskPublic: OpenDeskPublicItem[];
}

export function useTimetableData(): TimetableDataState {
  const configured = isFirebaseClientConfigured();
  const [loading, setLoading] = useState(configured);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  const [courses, setCourses] = useState<Course[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [slots, setSlots] = useState<ScheduleSlot[]>([]);
  const [overrides, setOverrides] = useState<DayOverride[]>([]);
  const [impromptu, setImpromptu] = useState<ImpromptuSession[]>([]);
  const [tasks, setTasks] = useState<CourseTask[]>([]);
  const [resources, setResources] = useState<CourseResource[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [openDeskPublic, setOpenDeskPublic] = useState<OpenDeskPublicItem[]>([]);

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
        setCourses(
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
        setSlots(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ScheduleSlot, "id">) }))
        );
        markSettled();
      },
      onErr
    );

    const unsubOverrides = onSnapshot(
      collection(db, "dayOverrides"),
      (snap) => {
        setOverrides(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DayOverride, "id">) }))
        );
        markSettled();
      },
      onErr
    );

    const unsubImpromptu = onSnapshot(
      collection(db, "impromptuSessions"),
      (snap) => {
        setImpromptu(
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
      limit(60)
    );
    const unsubTasks = onSnapshot(
      tasksQuery,
      (snap) => {
        setTasks(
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
      limit(150)
    );
    const unsubResources = onSnapshot(
      resourcesQuery,
      (snap) => {
        setResources(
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
      limit(50)
    );
    const unsubAlerts = onSnapshot(
      alertsQuery,
      (snap) => {
        setAlerts(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AlertItem, "id">) }))
        );
      },
      onErr
    );

    const openDeskQuery = query(
      collection(db, "openDeskPublic"),
      orderBy("createdAt", "desc"),
      limit(60)
    );
    const unsubOpenDesk = onSnapshot(
      openDeskQuery,
      (snap) => {
        setOpenDeskPublic(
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

  return {
    configured,
    loading,
    isOnline,
    courses,
    venues,
    slots,
    overrides,
    impromptu,
    tasks,
    resources,
    alerts,
    openDeskPublic,
  };
}
