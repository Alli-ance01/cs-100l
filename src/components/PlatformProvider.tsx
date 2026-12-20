"use client";

import { collection, doc, onSnapshot } from "firebase/firestore";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { sendDeviceTelemetryPing } from "@/lib/device-telemetry";
import { getFirebaseClient } from "@/lib/firebase-client";
import {
  DEFAULT_COHORTS,
  DEFAULT_COHORT_ID,
  DEFAULT_DEPARTMENTS,
  DEFAULT_FACULTIES,
  DEFAULT_PLATFORM_CONFIG,
  getPublicCohorts,
  isMultiDepartmentActive,
} from "@/lib/platform";
import { detectDevicePushStatus, PUSH_UPDATED_EVENT } from "@/lib/push-client";
import type {
  Cohort,
  Department,
  Faculty,
  PlatformConfig,
  RepContact,
} from "@/lib/types";

const SELECTED_COHORT_KEY = "csdesk_cohort_v1";
const PREVIEW_COHORT_KEY = "csdesk_preview_cohort_v1";

interface PlatformContextValue {
  config: PlatformConfig;
  faculties: Faculty[];
  departments: Department[];
  cohorts: Cohort[];
  publicCohorts: Cohort[];
  multiDeptActive: boolean;
  activeCohort: Cohort;
  activeDepartment: Department;
  activeFaculty: Faculty;
  repContacts: RepContact[];
  activeRepContacts: RepContact[];
  showRepContacts: boolean;
  isPreviewMode: boolean;
  previewCohortId: string | null;
  setSelectedCohortId: (cohortId: string) => void;
  startPreviewCohort: (cohortId: string) => void;
  exitPreviewMode: () => void;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

export function PlatformProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<PlatformConfig>(DEFAULT_PLATFORM_CONFIG);
  const [faculties, setFaculties] = useState<Faculty[]>(DEFAULT_FACULTIES);
  const [departments, setDepartments] = useState<Department[]>(DEFAULT_DEPARTMENTS);
  const [cohorts, setCohorts] = useState<Cohort[]>(DEFAULT_COHORTS);
  const [repContacts, setRepContacts] = useState<RepContact[]>([]);

  const [storedCohortId, setStoredCohortId] = useState<string>(() => {
    if (typeof window === "undefined") return DEFAULT_COHORT_ID;
    try {
      return window.localStorage.getItem(SELECTED_COHORT_KEY) || DEFAULT_COHORT_ID;
    } catch {
      return DEFAULT_COHORT_ID;
    }
  });

  const [previewCohortId, setPreviewCohortId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      return window.sessionStorage.getItem(PREVIEW_COHORT_KEY) || null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const client = getFirebaseClient();
    if (!client) return;
    const { db } = client;

    const onErr = (err: unknown) => {
      console.warn("Platform registry listener error:", err);
    };

    const unsubConfig = onSnapshot(
      doc(db, "platformConfig", "main"),
      (snap) => {
        if (snap.exists()) {
          setConfig({
            ...DEFAULT_PLATFORM_CONFIG,
            ...(snap.data() as Partial<PlatformConfig>),
          });
        } else {
          setConfig(DEFAULT_PLATFORM_CONFIG);
        }
      },
      onErr
    );

    const unsubFaculties = onSnapshot(
      collection(db, "faculties"),
      (snap) => {
        if (snap.size > 0) {
          setFaculties(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<Faculty, "id">) }))
              .sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
          );
        }
      },
      onErr
    );

    const unsubDepartments = onSnapshot(
      collection(db, "departments"),
      (snap) => {
        if (snap.size > 0) {
          setDepartments(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<Department, "id">) }))
              .sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
          );
        }
      },
      onErr
    );

    const unsubCohorts = onSnapshot(
      collection(db, "cohorts"),
      (snap) => {
        if (snap.size > 0) {
          setCohorts(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Cohort, "id">) }))
          );
        }
      },
      onErr
    );

    const unsubContacts = onSnapshot(
      collection(db, "repContacts"),
      (snap) => {
        setRepContacts(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<RepContact, "id">) }))
            .sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
        );
      },
      onErr
    );

    return () => {
      unsubConfig();
      unsubFaculties();
      unsubDepartments();
      unsubCohorts();
      unsubContacts();
    };
  }, []);

  const publicCohorts = useMemo(
    () => getPublicCohorts(faculties, departments, cohorts),
    [faculties, departments, cohorts]
  );

  const multiDeptActive = useMemo(
    () => isMultiDepartmentActive(config, faculties, departments, cohorts),
    [config, faculties, departments, cohorts]
  );

  const activeCohort = useMemo(() => {
    if (previewCohortId) {
      const preview = cohorts.find((c) => c.id === previewCohortId);
      if (preview) return preview;
    }

    if (multiDeptActive) {
      const savedPublic = publicCohorts.find((c) => c.id === storedCohortId);
      if (savedPublic) return savedPublic;
    }

    const defaultCohort =
      publicCohorts.find((c) => c.id === config.defaultCohortId) ||
      cohorts.find((c) => c.id === config.defaultCohortId) ||
      publicCohorts[0] ||
      cohorts[0] ||
      DEFAULT_COHORTS[0]!;

    return defaultCohort;
  }, [previewCohortId, multiDeptActive, publicCohorts, storedCohortId, config.defaultCohortId, cohorts]);

  const activeDepartment = useMemo(() => {
    return (
      departments.find((d) => d.id === activeCohort.departmentId) ||
      DEFAULT_DEPARTMENTS[0]!
    );
  }, [departments, activeCohort]);

  const activeFaculty = useMemo(() => {
    return (
      faculties.find((f) => f.id === activeCohort.facultyId) ||
      DEFAULT_FACULTIES[0]!
    );
  }, [faculties, activeCohort]);

  const activeRepContacts = useMemo(
    () =>
      repContacts.filter(
        (c) => c.enabled && c.cohortId === activeCohort.id
      ),
    [repContacts, activeCohort.id]
  );

  const showRepContacts = Boolean(config.showRepContacts);

  const isPreviewMode = Boolean(previewCohortId && cohorts.some((c) => c.id === previewCohortId));

  useEffect(() => {
    if (typeof document === "undefined") return;
    const brand = config.brandName?.trim() || "2k31FOC";
    document.title = multiDeptActive || isPreviewMode
      ? `${brand} — UI ${activeDepartment.name} (${activeCohort.level}L)`
      : `${brand} — UI Faculty of Computing (2K31)`;
  }, [config.brandName, multiDeptActive, isPreviewMode, activeDepartment.name, activeCohort.level]);

  // Lightweight unique-device telemetry (tracks unique visits, best-effort device name, installs, and push status)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const timer = setTimeout(() => {
      void sendDeviceTelemetryPing({ cohortId: activeCohort.id });
    }, 900);

    const onInstalled = () => {
      void sendDeviceTelemetryPing({ cohortId: activeCohort.id, forceInstalled: true });
    };
    const onPushChange = () => {
      void sendDeviceTelemetryPing({ cohortId: activeCohort.id });
    };

    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener(PUSH_UPDATED_EVENT, onPushChange);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener(PUSH_UPDATED_EVENT, onPushChange);
    };
  }, [activeCohort.id]);

  const setSelectedCohortId = useCallback(
    (cohortId: string) => {
      setStoredCohortId(cohortId);
      try {
        window.localStorage.setItem(SELECTED_COHORT_KEY, cohortId);
      } catch {
        // ignore storage errors
      }
      const nextCohort = cohorts.find((c) => c.id === cohortId);
      if (nextCohort) {
        let savedCourses: string[] | null = null;
        try {
          const raw = window.localStorage.getItem("cs100l_selected_courses_v1");
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) savedCourses = parsed;
          }
        } catch {
          // ignore
        }
        void detectDevicePushStatus(savedCourses, true, {
          cohortId: nextCohort.id,
          facultyId: nextCohort.facultyId,
        });
      }
    },
    [cohorts]
  );

  const startPreviewCohort = useCallback((cohortId: string) => {
    setPreviewCohortId(cohortId);
    try {
      window.sessionStorage.setItem(PREVIEW_COHORT_KEY, cohortId);
    } catch {
      // ignore
    }
  }, []);

  const exitPreviewMode = useCallback(() => {
    setPreviewCohortId(null);
    try {
      window.sessionStorage.removeItem(PREVIEW_COHORT_KEY);
    } catch {
      // ignore
    }
  }, []);

  const value = useMemo<PlatformContextValue>(
    () => ({
      config,
      faculties,
      departments,
      cohorts,
      publicCohorts,
      multiDeptActive,
      activeCohort,
      activeDepartment,
      activeFaculty,
      repContacts,
      activeRepContacts,
      showRepContacts,
      isPreviewMode,
      previewCohortId,
      setSelectedCohortId,
      startPreviewCohort,
      exitPreviewMode,
    }),
    [
      config,
      faculties,
      departments,
      cohorts,
      publicCohorts,
      multiDeptActive,
      activeCohort,
      activeDepartment,
      activeFaculty,
      repContacts,
      activeRepContacts,
      showRepContacts,
      isPreviewMode,
      previewCohortId,
      setSelectedCohortId,
      startPreviewCohort,
      exitPreviewMode,
    ]
  );

  return <PlatformContext.Provider value={value}>{children}</PlatformContext.Provider>;
}

export function usePlatform(): PlatformContextValue {
  const ctx = useContext(PlatformContext);
  if (!ctx) {
    return {
      config: DEFAULT_PLATFORM_CONFIG,
      faculties: DEFAULT_FACULTIES,
      departments: DEFAULT_DEPARTMENTS,
      cohorts: DEFAULT_COHORTS,
      publicCohorts: DEFAULT_COHORTS.slice(0, 1),
      multiDeptActive: false,
      activeCohort: DEFAULT_COHORTS[0]!,
      activeDepartment: DEFAULT_DEPARTMENTS[0]!,
      activeFaculty: DEFAULT_FACULTIES[0]!,
      repContacts: [],
      activeRepContacts: [],
      showRepContacts: false,
      isPreviewMode: false,
      previewCohortId: null,
      setSelectedCohortId: () => undefined,
      startPreviewCohort: () => undefined,
      exitPreviewMode: () => undefined,
    };
  }
  return ctx;
}
