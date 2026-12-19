"use client";

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import {
  BarChart3,
  BellRing,
  Building2,
  Contact,
  Download,
  Eye,
  GraduationCap,
  KeyRound,
  Laptop,
  Layers,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Shield,
  Sliders,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { FirebaseSetupBanner } from "@/components/FirebaseSetupBanner";
import { usePlatform } from "@/components/PlatformProvider";
import { useToast } from "@/components/ToastProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { SkeletonList } from "@/components/ui/SkeletonList";
import { Toggle } from "@/components/ui/Toggle";
import { getFriendlyErrorMessage } from "@/lib/errors";
import { getFirebaseClient, isFirebaseClientConfigured } from "@/lib/firebase-client";
import { getPublicCohorts, isMultiDepartmentActive } from "@/lib/platform";
import { formatRelativeTime } from "@/lib/time";
import type {
  Cohort,
  Department,
  Faculty,
  PlatformConfig,
  RepContact,
  RepProfile,
  RepRole,
} from "@/lib/types";

type HqTab = "overview" | "analytics" | "faculties" | "reps";
type DeviceFilter = "all" | "installed" | "push" | "browser_only";

interface TelemetryDeviceItem {
  deviceId: string;
  deviceName: string;
  deviceType: string;
  os: string;
  browser: string;
  installed: boolean;
  pushEnabled: boolean;
  cohortId: string;
  cohortLabel: string;
  visits: number;
  firstSeenAt: string;
  lastSeenAt: string;
}

interface HqPayload {
  currentRep: RepProfile;
  config: PlatformConfig;
  faculties: Faculty[];
  departments: Department[];
  cohorts: Cohort[];
  reps: RepProfile[];
  repContacts?: RepContact[];
  stats: {
    totalSubscribers: number;
    totalCourses: number;
    subscribersByCohort: Record<string, number>;
    openDeskPendingByCohort: Record<string, number>;
  };
  analytics?: {
    uniqueDevices: number;
    activeLast24h: number;
    installedCount: number;
    pushSubscribedCount: number;
    pushEnabledDevices: number;
    byOs: Record<string, number>;
    byDeviceType: Record<string, number>;
    recentDevices: TelemetryDeviceItem[];
  };
}

const INPUT_CLS =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400";

export default function FounderHqPage() {
  const router = useRouter();
  const toast = useToast();
  const { startPreviewCohort } = usePlatform();
  const configured = isFirebaseClientConfigured();

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(() => Boolean(getFirebaseClient()));
  const [hqData, setHqData] = useState<HqPayload | null>(null);
  const [denied, setDenied] = useState(false);
  const [loadingHq, setLoadingHq] = useState(false);

  // Sign-in form
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState("");

  // Active HQ tab & action busy key
  const [tab, setTab] = useState<HqTab>("overview");
  const [deviceFilter, setDeviceFilter] = useState<DeviceFilter>("all");
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Branding & Config drafts
  const [brandName, setBrandName] = useState("CSDesk");
  const [brandTagline, setBrandTagline] = useState("UI Computer Science · WAT");
  const [defaultCohortId, setDefaultCohortId] = useState("computing-csc-100");

  // Add Faculty form
  const [newFacName, setNewFacName] = useState("");
  const [newFacShort, setNewFacShort] = useState("");

  // Add Department form
  const [newDeptFacId, setNewDeptFacId] = useState("computing");
  const [newDeptName, setNewDeptName] = useState("");
  const [newDeptCode, setNewDeptCode] = useState("");
  const [newDeptPool, setNewDeptPool] = useState("computing-100");

  // Add Cohort / Level form
  const [newCohDeptId, setNewCohDeptId] = useState("csc");
  const [newCohLevel, setNewCohLevel] = useState("200");
  const [newCohPool, setNewCohPool] = useState("");

  // Assign Rep form
  const [repEmail, setRepEmail] = useState("");
  const [repName, setRepName] = useState("");
  const [repRole, setRepRole] = useState<RepRole>("lead_rep");
  const [repCohortId, setRepCohortId] = useState("computing-sen-100");
  const [repPassword, setRepPassword] = useState("");
  const [repTitle, setRepTitle] = useState("");
  const [confirmDeleteRepUid, setConfirmDeleteRepUid] = useState<string | null>(null);

  // Public Rep Contact Card form
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [contactCohortId, setContactCohortId] = useState("computing-csc-100");
  const [contactName, setContactName] = useState("");
  const [contactRoleTitle, setContactRoleTitle] = useState("Course Rep");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactNote, setContactNote] = useState("");
  const [contactEnabled, setContactEnabled] = useState(true);
  const [confirmDeleteContactId, setConfirmDeleteContactId] = useState<string | null>(null);

  const resetContactForm = () => {
    setEditingContactId(null);
    setContactName("");
    setContactRoleTitle("Course Rep");
    setContactPhone("");
    setContactEmail("");
    setContactNote("");
    setContactEnabled(true);
  };

  const startEditContact = (c: RepContact) => {
    setEditingContactId(c.id);
    setContactCohortId(c.cohortId);
    setContactName(c.name);
    setContactRoleTitle(c.roleTitle);
    setContactPhone(c.phone || "");
    setContactEmail(c.email || "");
    setContactNote(c.note || "");
    setContactEnabled(c.enabled);
  };

  const quickFillContactFromRep = (r: RepProfile) => {
    setEditingContactId(null);
    setContactCohortId(r.cohortId || "computing-csc-100");
    setContactName(r.name);
    setContactRoleTitle(
      r.title || (r.role === "lead_rep" ? "Course Rep" : "Assistant Course Rep")
    );
    setContactPhone(r.phone || "");
    setContactEmail(r.email || "");
    setContactNote(r.bio || "");
    setContactEnabled(true);
  };

  const loadHq = useCallback(async (user: User) => {
    setLoadingHq(true);
    setDenied(false);
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/hq", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 403 || res.status === 404) {
        setHqData(null);
        setDenied(true);
        return;
      }
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) throw new Error(json.error || "Failed to load HQ.");
      const payload = json as HqPayload;
      setHqData(payload);
      setBrandName(payload.config.brandName || "CSDesk");
      setBrandTagline(payload.config.brandTagline || "UI Computer Science · WAT");
      setDefaultCohortId(payload.config.defaultCohortId || "computing-csc-100");
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "Failed to load HQ console."));
    } finally {
      setLoadingHq(false);
    }
  }, [toast]);

  useEffect(() => {
    const client = getFirebaseClient();
    if (!client) return;
    const unsub = onAuthStateChanged(client.auth, async (user) => {
      setAuthUser(user);
      if (user) {
        await loadHq(user);
      } else {
        setHqData(null);
        setDenied(false);
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, [loadHq]);

  const sendHqAction = async (key: string, payload: Record<string, unknown>, successMsg: string) => {
    if (!authUser) return false;
    setBusyKey(key);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch("/api/hq", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) throw new Error(json.error || "Action failed.");
      toast.success(successMsg);
      await loadHq(authUser);
      return true;
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "HQ update failed."));
      return false;
    } finally {
      setBusyKey(null);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = getFirebaseClient();
    if (!client) return;
    setAuthError("");
    setSigningIn(true);
    try {
      await signInWithEmailAndPassword(client.auth, email.trim(), password);
    } catch (err) {
      const msg = getFriendlyErrorMessage(err, "Sign-in failed.");
      setAuthError(msg);
      toast.error(msg);
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    const client = getFirebaseClient();
    if (!client) return;
    await signOut(client.auth);
    toast.info("Signed out.");
  };

  const publicCohorts = useMemo(
    () =>
      hqData
        ? getPublicCohorts(hqData.faculties, hqData.departments, hqData.cohorts)
        : [],
    [hqData]
  );

  const multiLive = useMemo(
    () =>
      hqData
        ? isMultiDepartmentActive(
            hqData.config,
            hqData.faculties,
            hqData.departments,
            hqData.cohorts
          )
        : false,
    [hqData]
  );

  const facultyOptions = useMemo(
    () =>
      (hqData?.faculties || []).map((f) => ({
        value: f.id,
        label: f.name,
        sublabel: f.enabled ? "Enabled" : "Hidden",
      })),
    [hqData]
  );

  const departmentOptions = useMemo(
    () =>
      (hqData?.departments || []).map((d) => ({
        value: d.id,
        label: `${d.code} — ${d.name}`,
        sublabel: d.enabled ? "Enabled" : "Hidden",
      })),
    [hqData]
  );

  const cohortOptions = useMemo(
    () =>
      (hqData?.cohorts || []).map((c) => ({
        value: c.id,
        label: c.shortLabel,
        sublabel: `${c.label}${c.enabled ? "" : " (Hidden)"}`,
      })),
    [hqData]
  );

  const cohortShortLabelMap = useMemo(
    () => new Map((hqData?.cohorts || []).map((c) => [c.id, c.shortLabel])),
    [hqData]
  );

  const levelOptions = useMemo(
    () => [
      { value: "100", label: "100 Level" },
      { value: "200", label: "200 Level" },
      { value: "300", label: "300 Level" },
      { value: "400", label: "400 Level" },
      { value: "500", label: "500 Level" },
    ],
    []
  );

  const roleOptions = useMemo(
    () => [
      { value: "lead_rep", label: "Lead Course Rep", sublabel: "Manages department & assistant rep" },
      { value: "assistant_rep", label: "Assistant Course Rep", sublabel: "Helps with updates & tasks" },
    ],
    []
  );

  const filteredDevices = useMemo(() => {
    const list = hqData?.analytics?.recentDevices || [];
    if (deviceFilter === "installed") return list.filter((d) => d.installed);
    if (deviceFilter === "push") return list.filter((d) => d.pushEnabled);
    if (deviceFilter === "browser_only") return list.filter((d) => !d.installed);
    return list;
  }, [hqData, deviceFilter]);

  if (!configured) {
    return (
      <AppShell>
        <FirebaseSetupBanner />
      </AppShell>
    );
  }

  return (
    <AppShell>
      {authLoading || loadingHq ? (
        <div className="mx-auto max-w-2xl">
          <SkeletonList count={3} />
        </div>
      ) : denied ? (
        <div className="mx-auto flex min-h-[58vh] max-w-md flex-col items-center justify-center text-center">
          <div className="cs-surface w-full rounded-3xl p-8">
            <p className="font-mono text-3xl font-bold text-slate-300 dark:text-slate-700">
              404
            </p>
            <h1 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
              Page not found
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              The page you requested does not exist.
            </p>
            <Link
              href="/"
              className="mt-5 inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950"
            >
              Return Home
            </Link>
          </div>
        </div>
      ) : !authUser || !hqData ? (
        <div className="mx-auto flex min-h-[60vh] max-w-md flex-col justify-center">
          <div className="cs-surface rounded-3xl p-6 sm:p-7">
            <div className="flex flex-col items-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-amber-400 ring-1 ring-inset ring-white/10 dark:bg-amber-400/15">
                <Lock className="h-5 w-5" />
              </div>
              <h1 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
                Restricted Access
              </h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Sign in with an authorized account to continue.
              </p>
            </div>

            {authError ? (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
                {authError}
              </div>
            ) : null}

            <form onSubmit={handleSignIn} className="mt-5 space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Email
                </label>
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={`${INPUT_CLS} mt-1`}
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Password
                </label>
                <div className="mt-1">
                  <PasswordInput
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={setPassword}
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={signingIn}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950"
              >
                {signingIn ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {signingIn ? "Verifying..." : "Sign In"}
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-3xl space-y-4">
          {/* Founder HQ Header */}
          <div className="cs-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 sm:px-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-amber-400 ring-1 ring-inset ring-white/10 dark:bg-amber-400/15">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-[15.5px] font-bold tracking-[-0.02em] text-slate-900 dark:text-white">
                    Founder Control Panel
                  </h1>
                  <span className="rounded-md bg-amber-400/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-700 dark:text-amber-300">
                    SUPER ADMIN
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {hqData.currentRep.name} · {hqData.currentRep.email}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/rep"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]"
              >
                Rep Console
              </Link>
              <button
                type="button"
                onClick={() => void loadHq(authUser)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/80 text-slate-600 transition hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.06]"
                title="Refresh HQ data"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>

          {/* HQ Sub-Tabs */}
          <div className="cs-surface grid grid-cols-2 gap-1 rounded-2xl p-1.5 sm:grid-cols-4">
            {(
              [
                { id: "overview", label: "Launch & Brand", icon: Sliders },
                { id: "analytics", label: "Analytics", icon: BarChart3 },
                { id: "faculties", label: "Faculties & Depts", icon: Building2 },
                { id: "reps", label: "Dept Reps", icon: Users },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition active:scale-[0.98] ${
                    active
                      ? "bg-slate-900 text-white shadow-xs dark:bg-amber-400 dark:text-slate-950"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.06]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: LAUNCH & BRANDING */}
          {tab === "overview" ? (
            <div className="animate-page-enter space-y-4">
              {/* Quick Stats */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <button
                  type="button"
                  onClick={() => setTab("analytics")}
                  className="cs-surface rounded-2xl p-3.5 text-left transition hover:border-amber-400/50"
                >
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Unique Devices
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white">
                    <span>{hqData.analytics?.uniqueDevices ?? 0}</span>
                    <span className="text-[10.5px] font-medium text-emerald-600 dark:text-emerald-400">
                      {hqData.analytics?.activeLast24h ?? 0} today
                    </span>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeviceFilter("installed");
                    setTab("analytics");
                  }}
                  className="cs-surface rounded-2xl p-3.5 text-left transition hover:border-amber-400/50"
                >
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    App Installs
                  </div>
                  <div className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white">
                    {hqData.analytics?.installedCount ?? 0}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeviceFilter("push");
                    setTab("analytics");
                  }}
                  className="cs-surface rounded-2xl p-3.5 text-left transition hover:border-amber-400/50"
                >
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Push Alerts ON
                  </div>
                  <div className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white">
                    {hqData.stats.totalSubscribers}
                  </div>
                </button>
                <div className="cs-surface rounded-2xl p-3.5">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Public Cohorts
                  </div>
                  <div className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white">
                    {publicCohorts.length}
                    <span className="text-xs font-normal text-slate-400">
                      /{hqData.cohorts.length}
                    </span>
                  </div>
                </div>
              </div>

              {/* Master Launch Switches */}
              <div className="cs-surface space-y-4 rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Multi-Department Mode
                      </h2>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          multiLive
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                        }`}
                      >
                        {multiLive
                          ? `LIVE (${publicCohorts.length} cohorts)`
                          : hqData.config.multiDepartmentEnabled
                          ? "ON — enable 2+ depts to show picker"
                          : "STEALTH (CS 100L Only)"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Keep OFF while preparing other departments privately. Turn ON once 2+
                      departments are enabled to unlock the student department picker.
                    </p>
                  </div>
                  <Toggle
                    checked={hqData.config.multiDepartmentEnabled}
                    disabled={busyKey === "cfg_multi"}
                    onChange={(val) =>
                      void sendHqAction(
                        "cfg_multi",
                        { action: "update_config", multiDepartmentEnabled: val },
                        val
                          ? "Multi-Department Mode turned ON!"
                          : "Multi-Department Mode set to Stealth (CS 100L only)."
                      )
                    }
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-white/[0.06]">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Allow Lead Reps to Edit Shared Curriculum Setup
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Even when OFF, every Computing 100L rep can still post live links,
                      venue changes, tasks &amp; PDFs collaboratively. This only gates
                      editing/deleting master shared courses &amp; weekly slots.
                    </p>
                  </div>
                  <Toggle
                    checked={hqData.config.allowSharedSetupEdits}
                    disabled={busyKey === "cfg_shared"}
                    onChange={(val) =>
                      void sendHqAction(
                        "cfg_shared",
                        { action: "update_config", allowSharedSetupEdits: val },
                        val
                          ? "Department Lead Reps can now edit shared setup."
                          : "Master shared curriculum setup locked to Super Admin."
                      )
                    }
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-white/[0.06]">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Show Rep Contact Card to Students
                      </h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          hqData.config.showRepContacts
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                        }`}
                      >
                        {hqData.config.showRepContacts
                          ? `LIVE (${(hqData.repContacts || []).filter((c) => c.enabled).length} active)`
                          : "OFF"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Shows your curated Course Rep WhatsApp, Call &amp; Email contact card on
                      OpenDesk and Notices. Add or edit contacts in the{" "}
                      <button
                        type="button"
                        onClick={() => setTab("reps")}
                        className="font-semibold text-amber-600 underline-offset-2 hover:underline dark:text-amber-400"
                      >
                        Dept Reps
                      </button>{" "}
                      tab.
                    </p>
                  </div>
                  <Toggle
                    checked={Boolean(hqData.config.showRepContacts)}
                    disabled={busyKey === "cfg_contacts"}
                    onChange={(val) =>
                      void sendHqAction(
                        "cfg_contacts",
                        { action: "update_config", showRepContacts: val },
                        val
                          ? "Course Rep Contact Card is now visible to students."
                          : "Course Rep Contact Card hidden from students."
                      )
                    }
                  />
                </div>
              </div>

              {/* Configurable Branding */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendHqAction(
                    "cfg_brand",
                    {
                      action: "update_config",
                      brandName,
                      brandTagline,
                      defaultCohortId,
                    },
                    "Platform branding updated live!"
                  );
                }}
                className="cs-surface space-y-4 rounded-2xl p-5"
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-amber-500" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Live Branding &amp; Default Cohort
                  </h2>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Brand Name
                    </label>
                    <input
                      type="text"
                      required
                      value={brandName}
                      onChange={(e) => setBrandName(e.target.value)}
                      placeholder="CSDesk or CompDesk"
                      className={`${INPUT_CLS} mt-1`}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Default Subtitle (CS-only mode)
                    </label>
                    <input
                      type="text"
                      required
                      value={brandTagline}
                      onChange={(e) => setBrandTagline(e.target.value)}
                      placeholder="UI Computer Science · WAT"
                      className={`${INPUT_CLS} mt-1`}
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Default Student Cohort
                  </label>
                  <div className="mt-1">
                    <CustomSelect
                      value={defaultCohortId}
                      onChange={setDefaultCohortId}
                      options={cohortOptions}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busyKey === "cfg_brand"}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950"
                >
                  {busyKey === "cfg_brand" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Save Branding
                </button>
              </form>
            </div>
          ) : null}

          {/* TAB 2: DEVICE & ADOPTION ANALYTICS */}
          {tab === "analytics" ? (
            <div className="animate-page-enter space-y-4">
              {(() => {
                const a = hqData.analytics;
                const unique = a?.uniqueDevices ?? 0;
                const installed = a?.installedCount ?? 0;
                const pushCount = Math.max(
                  hqData.stats.totalSubscribers,
                  a?.pushEnabledDevices ?? 0
                );
                const installPct = unique > 0 ? Math.round((installed / unique) * 100) : 0;
                const pushPct = unique > 0 ? Math.round((pushCount / unique) * 100) : 0;
                const osEntries = Object.entries(a?.byOs || {}).sort((x, y) => y[1] - x[1]);

                return (
                  <>
                    {/* Top KPI Cards */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="cs-surface rounded-2xl p-4">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                          <span>Unique Devices Checked</span>
                          <Smartphone className="h-4 w-4 text-sky-500" />
                        </div>
                        <div className="mt-2 font-mono text-3xl font-bold text-slate-900 dark:text-white">
                          {unique}
                        </div>
                        <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                          {a?.activeLast24h ?? 0} active in the last 24h
                        </p>
                      </div>

                      <div className="cs-surface rounded-2xl p-4">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                          <span>Installed App (PWA)</span>
                          <Download className="h-4 w-4 text-amber-500" />
                        </div>
                        <div className="mt-2 flex items-baseline gap-2">
                          <span className="font-mono text-3xl font-bold text-slate-900 dark:text-white">
                            {installed}
                          </span>
                          <span className="rounded-md bg-amber-400/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-700 dark:text-amber-300">
                            {installPct}%
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                          <div
                            className="h-full rounded-full bg-amber-400 transition-all"
                            style={{ width: `${Math.min(100, installPct)}%` }}
                          />
                        </div>
                      </div>

                      <div className="cs-surface rounded-2xl p-4">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                          <span>Push Alerts Enabled</span>
                          <BellRing className="h-4 w-4 text-emerald-500" />
                        </div>
                        <div className="mt-2 flex items-baseline gap-2">
                          <span className="font-mono text-3xl font-bold text-slate-900 dark:text-white">
                            {pushCount}
                          </span>
                          <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                            {Math.min(100, pushPct)}%
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
                          <div
                            className="h-full rounded-full bg-emerald-500 transition-all"
                            style={{ width: `${Math.min(100, pushPct)}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Platform & OS Breakdown */}
                    {osEntries.length > 0 ? (
                      <div className="cs-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          Platform Mix
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {osEntries.map(([osName, count]) => (
                            <span
                              key={osName}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/80 px-2.5 py-1 text-[11.5px] font-semibold text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
                            >
                              <span>{osName}</span>
                              <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                                {count}
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {/* Unique Devices List */}
                    <div className="cs-surface overflow-hidden rounded-2xl">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-white/[0.06]">
                        <div>
                          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                            Checked Devices ({filteredDevices.length})
                          </h2>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Best-effort device model reported by browser · zero personal data stored.
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-1">
                          {(
                            [
                              { id: "all", label: "All" },
                              { id: "installed", label: "Installed" },
                              { id: "push", label: "Push ON" },
                              { id: "browser_only", label: "Not Installed" },
                            ] as const
                          ).map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => setDeviceFilter(f.id)}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                                deviceFilter === f.id
                                  ? "bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950"
                                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-white/[0.05] dark:text-slate-300"
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {filteredDevices.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                          No devices logged for this filter yet. Devices appear automatically
                          as soon as coursemates open the site.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                          {filteredDevices.map((dev) => (
                            <div
                              key={dev.deviceId}
                              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-white/[0.06] dark:text-slate-300">
                                  {dev.deviceType === "desktop" ? (
                                    <Laptop className="h-4 w-4" />
                                  ) : dev.deviceType === "tablet" ? (
                                    <Tablet className="h-4 w-4" />
                                  ) : (
                                    <Smartphone className="h-4 w-4" />
                                  )}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
                                      {dev.deviceName}
                                    </span>
                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                                      {dev.cohortLabel}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                    {dev.os} · {dev.visits} {dev.visits === 1 ? "visit" : "visits"} ·
                                    Last seen {formatRelativeTime(dev.lastSeenAt)}
                                  </p>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-1.5">
                                {dev.installed ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10.5px] font-bold text-amber-800 dark:text-amber-300">
                                    <Download className="h-3 w-3" />
                                    Installed
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-500 dark:bg-white/[0.06] dark:text-slate-400">
                                    Browser
                                  </span>
                                )}
                                {dev.pushEnabled ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                                    <BellRing className="h-3 w-3" />
                                    Push ON
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-400 dark:bg-white/[0.04] dark:text-slate-500">
                                    No Push
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                );
              })()}
            </div>
          ) : null}

          {/* TAB 3: FACULTIES, DEPARTMENTS & COHORTS */}
          {tab === "faculties" ? (
            <div className="animate-page-enter space-y-4">
              {hqData.faculties.map((fac) => {
                const facDepts = hqData.departments.filter((d) => d.facultyId === fac.id);
                return (
                  <div key={fac.id} className="cs-surface overflow-hidden rounded-2xl">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3.5 dark:border-white/[0.06] dark:bg-white/[0.02]">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-amber-400 dark:bg-amber-400/15">
                          <Building2 className="h-4 w-4" />
                        </span>
                        <div>
                          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                            {fac.name}
                          </h2>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {facDepts.filter((d) => d.enabled).length} of {facDepts.length}{" "}
                            departments enabled
                          </p>
                        </div>
                      </div>
                      <Toggle
                        size="sm"
                        checked={fac.enabled}
                        label={fac.enabled ? "Faculty ON" : "Faculty OFF"}
                        disabled={busyKey === `fac_${fac.id}`}
                        onChange={(val) =>
                          void sendHqAction(
                            `fac_${fac.id}`,
                            {
                              action: "upsert_faculty",
                              id: fac.id,
                              name: fac.name,
                              shortName: fac.shortName,
                              enabled: val,
                              order: fac.order,
                            },
                            `${fac.name} turned ${val ? "ON" : "OFF"}.`
                          )
                        }
                      />
                    </div>

                    <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                      {facDepts.map((dept) => {
                        const deptCohorts = hqData.cohorts
                          .filter((c) => c.departmentId === dept.id)
                          .sort((a, b) => a.level - b.level);

                        return (
                          <div key={dept.id} className="space-y-2.5 p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[10.5px] font-bold text-amber-400 dark:bg-amber-400/15 dark:text-amber-300">
                                  {dept.code}
                                </span>
                                <span className="text-sm font-bold text-slate-900 dark:text-white">
                                  {dept.name}
                                </span>
                              </div>
                              <Toggle
                                size="sm"
                                checked={dept.enabled}
                                label={dept.enabled ? "ON" : "Hidden"}
                                disabled={busyKey === `dept_${dept.id}`}
                                onChange={(val) =>
                                  void sendHqAction(
                                    `dept_${dept.id}`,
                                    {
                                      action: "upsert_department",
                                      id: dept.id,
                                      facultyId: dept.facultyId,
                                      name: dept.name,
                                      code: dept.code,
                                      enabled: val,
                                      order: dept.order,
                                    },
                                    `${dept.name} turned ${val ? "ON" : "OFF"}.`
                                  )
                                }
                              />
                            </div>

                            {deptCohorts.length > 0 ? (
                              <div className="flex flex-wrap gap-2">
                                {deptCohorts.map((coh) => {
                                  const subs = hqData.stats.subscribersByCohort[coh.id] || 0;
                                  const desk = hqData.stats.openDeskPendingByCohort[coh.id] || 0;
                                  return (
                                    <div
                                      key={coh.id}
                                      className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-1.5 text-xs dark:border-white/10 dark:bg-white/[0.03]"
                                    >
                                      <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                                        {coh.level}L
                                      </span>
                                      <span className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-white/10 dark:text-slate-300">
                                        {coh.curriculumPoolId
                                          ? `Pool: ${coh.curriculumPoolId}`
                                          : "Dept-only"}
                                      </span>
                                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                        {subs} dev{subs === 1 ? "" : "s"}
                                        {desk > 0 ? ` · ${desk} desk` : ""}
                                      </span>
                                      <Toggle
                                        size="sm"
                                        checked={coh.enabled}
                                        disabled={busyKey === `coh_${coh.id}`}
                                        onChange={(val) =>
                                          void sendHqAction(
                                            `coh_${coh.id}`,
                                            {
                                              action: "upsert_cohort",
                                              id: coh.id,
                                              facultyId: coh.facultyId,
                                              departmentId: coh.departmentId,
                                              level: coh.level,
                                              label: coh.label,
                                              shortLabel: coh.shortLabel,
                                              curriculumPoolId: coh.curriculumPoolId ?? null,
                                              enabled: val,
                                            },
                                            `${coh.shortLabel} turned ${val ? "ON" : "OFF"}.`
                                          )
                                        }
                                      />
                                      <button
                                        type="button"
                                        onClick={() => {
                                          startPreviewCohort(coh.id);
                                          router.push("/");
                                        }}
                                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2 py-0.5 text-[10.5px] font-semibold text-amber-300 hover:bg-slate-800 dark:bg-amber-400/20 dark:text-amber-300"
                                        title={`Preview app as ${coh.shortLabel}`}
                                      >
                                        <Eye className="h-3 w-3" />
                                        Preview
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Add Faculty / Department / Level Forms */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const ok = await sendHqAction(
                      "add_fac",
                      {
                        action: "upsert_faculty",
                        name: newFacName,
                        shortName: newFacShort,
                        enabled: false,
                      },
                      "New faculty added (hidden by default)."
                    );
                    if (ok) {
                      setNewFacName("");
                      setNewFacShort("");
                    }
                  }}
                  className="cs-surface space-y-3 rounded-2xl p-4"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                    <Plus className="h-3.5 w-3.5 text-amber-500" />
                    Add Faculty
                  </div>
                  <input
                    type="text"
                    required
                    value={newFacName}
                    onChange={(e) => setNewFacName(e.target.value)}
                    placeholder="e.g. Faculty of Science"
                    className={INPUT_CLS}
                  />
                  <input
                    type="text"
                    required
                    value={newFacShort}
                    onChange={(e) => setNewFacShort(e.target.value)}
                    placeholder="Short name (e.g. Science)"
                    className={INPUT_CLS}
                  />
                  <button
                    type="submit"
                    disabled={busyKey === "add_fac"}
                    className="w-full rounded-xl bg-slate-900 py-2 text-xs font-bold text-white disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950"
                  >
                    Create Faculty (Hidden)
                  </button>
                </form>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const ok = await sendHqAction(
                      "add_dept",
                      {
                        action: "upsert_department",
                        facultyId: newDeptFacId,
                        name: newDeptName,
                        code: newDeptCode,
                        enabled: false,
                        autoCreate100LCohort: true,
                        curriculumPoolId: newDeptPool.trim() || null,
                      },
                      "Department + 100L cohort created (hidden by default)."
                    );
                    if (ok) {
                      setNewDeptName("");
                      setNewDeptCode("");
                    }
                  }}
                  className="cs-surface space-y-3 rounded-2xl p-4"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                    <GraduationCap className="h-3.5 w-3.5 text-amber-500" />
                    Add Department
                  </div>
                  <CustomSelect
                    value={newDeptFacId}
                    onChange={setNewDeptFacId}
                    options={facultyOptions}
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      required
                      value={newDeptCode}
                      onChange={(e) => setNewDeptCode(e.target.value)}
                      placeholder="Code (PHY)"
                      className={INPUT_CLS}
                    />
                    <input
                      type="text"
                      required
                      value={newDeptName}
                      onChange={(e) => setNewDeptName(e.target.value)}
                      placeholder="Department name"
                      className={`${INPUT_CLS} col-span-2`}
                    />
                  </div>
                  <input
                    type="text"
                    value={newDeptPool}
                    onChange={(e) => setNewDeptPool(e.target.value)}
                    placeholder="Shared 100L pool (optional, e.g. computing-100)"
                    className={INPUT_CLS}
                  />
                  <button
                    type="submit"
                    disabled={busyKey === "add_dept"}
                    className="w-full rounded-xl bg-slate-900 py-2 text-xs font-bold text-white disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950"
                  >
                    Create Department (Hidden)
                  </button>
                </form>
              </div>

              {/* Add Level / Cohort (e.g. 200L split later) */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const dept = hqData.departments.find((d) => d.id === newCohDeptId);
                  if (!dept) return;
                  const ok = await sendHqAction(
                    "add_coh",
                    {
                      action: "upsert_cohort",
                      facultyId: dept.facultyId,
                      departmentId: dept.id,
                      level: Number(newCohLevel),
                      curriculumPoolId: newCohPool.trim() || null,
                      enabled: false,
                    },
                    `Added ${dept.code} ${newCohLevel}L cohort (hidden by default).`
                  );
                  if (ok) setNewCohPool("");
                }}
                className="cs-surface space-y-3 rounded-2xl p-4"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                  <Layers className="h-3.5 w-3.5 text-amber-500" />
                  Add Level / Cohort (for 200L+ Department Split)
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <CustomSelect
                    value={newCohDeptId}
                    onChange={setNewCohDeptId}
                    options={departmentOptions}
                  />
                  <CustomSelect
                    value={newCohLevel}
                    onChange={setNewCohLevel}
                    options={levelOptions}
                  />
                  <input
                    type="text"
                    value={newCohPool}
                    onChange={(e) => setNewCohPool(e.target.value)}
                    placeholder="Pool ID (blank = dept-only)"
                    className={INPUT_CLS}
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyKey === "add_coh"}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Level Cohort
                </button>
              </form>
            </div>
          ) : null}

          {/* TAB 4: CROSS-DEPARTMENT REPS & PUBLIC CONTACT CARDS */}
          {tab === "reps" ? (
            <div className="animate-page-enter space-y-4">
              {/* Public Rep Contact Cards Manager */}
              <div className="cs-surface space-y-4 rounded-2xl p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Contact className="h-4 w-4 text-amber-500" />
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Public Rep Contact Cards
                      </h2>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          hqData.config.showRepContacts
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                        }`}
                      >
                        {hqData.config.showRepContacts ? "VISIBLE" : "HIDDEN"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Students only see enabled contacts for their active department on OpenDesk
                      &amp; Notices when the master switch is ON. Private rep login emails are
                      never exposed unless you add them here.
                    </p>
                  </div>
                  <Toggle
                    size="sm"
                    checked={Boolean(hqData.config.showRepContacts)}
                    label={hqData.config.showRepContacts ? "Card ON" : "Card OFF"}
                    disabled={busyKey === "cfg_contacts"}
                    onChange={(val) =>
                      void sendHqAction(
                        "cfg_contacts",
                        { action: "update_config", showRepContacts: val },
                        val
                          ? "Course Rep Contact Card turned ON for students."
                          : "Course Rep Contact Card turned OFF."
                      )
                    }
                  />
                </div>

                {/* Quick-fill from registered reps */}
                {hqData.reps.length > 0 && !editingContactId ? (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-50/80 px-3 py-2 dark:bg-white/[0.03]">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Quick-fill from rep:
                    </span>
                    {hqData.reps.map((r) => (
                      <button
                        key={r.uid}
                        type="button"
                        onClick={() => quickFillContactFromRep(r)}
                        className="rounded-lg border border-slate-200/80 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 transition hover:border-amber-400/60 hover:text-amber-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:text-amber-300"
                      >
                        {r.name}
                      </button>
                    ))}
                  </div>
                ) : null}

                {/* Add / Edit Rep Contact Form */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!contactPhone.trim() && !contactEmail.trim()) {
                      toast.error("Add at least a WhatsApp/phone number or an email address.");
                      return;
                    }
                    const ok = await sendHqAction(
                      "save_contact",
                      {
                        action: "upsert_rep_contact",
                        ...(editingContactId ? { id: editingContactId } : {}),
                        cohortId: contactCohortId,
                        name: contactName,
                        roleTitle: contactRoleTitle,
                        phone: contactPhone.trim() || undefined,
                        email: contactEmail.trim() || "",
                        note: contactNote.trim() || undefined,
                        enabled: contactEnabled,
                      },
                      editingContactId
                        ? "Rep contact card updated!"
                        : "Rep contact card added!"
                    );
                    if (ok) resetContactForm();
                  }}
                  className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 dark:border-white/[0.08] dark:bg-white/[0.02]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      {editingContactId ? "Edit Rep Contact" : "Add Public Rep Contact"}
                    </span>
                    {editingContactId ? (
                      <button
                        type="button"
                        onClick={resetContactForm}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold text-slate-500 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:bg-white/10"
                      >
                        <X className="h-3 w-3" />
                        Cancel edit
                      </button>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Display name (e.g. Timileyin)"
                      className={INPUT_CLS}
                    />
                    <input
                      type="text"
                      required
                      value={contactRoleTitle}
                      onChange={(e) => setContactRoleTitle(e.target.value)}
                      placeholder="Role label (e.g. Course Rep, Assistant Rep)"
                      className={INPUT_CLS}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <CustomSelect
                      value={contactCohortId}
                      onChange={setContactCohortId}
                      options={cohortOptions}
                      placeholder="Department Cohort"
                    />
                    <input
                      type="tel"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="WhatsApp / Phone (e.g. 08012345678)"
                      className={INPUT_CLS}
                    />
                    <input
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="Public Email (optional)"
                      className={INPUT_CLS}
                    />
                  </div>

                  <input
                    type="text"
                    maxLength={140}
                    value={contactNote}
                    onChange={(e) => setContactNote(e.target.value)}
                    placeholder="Short note (optional, e.g. Reach out for timetable or course registration help)"
                    className={INPUT_CLS}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <Toggle
                      size="sm"
                      checked={contactEnabled}
                      onChange={setContactEnabled}
                      label={contactEnabled ? "Enabled on card" : "Saved as hidden"}
                    />
                    <button
                      type="submit"
                      disabled={busyKey === "save_contact"}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950"
                    >
                      {busyKey === "save_contact" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : editingContactId ? (
                        <Save className="h-3.5 w-3.5" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      {editingContactId ? "Save Changes" : "Add Contact"}
                    </button>
                  </div>
                </form>

                {/* Saved Rep Contacts List */}
                {(hqData.repContacts || []).length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 px-4 py-4 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
                    No public rep contacts added yet. Add yourself or an assistant above, then
                    flip the card switch ON when ready.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 dark:divide-white/[0.06] dark:border-white/[0.08]">
                    {(hqData.repContacts || []).map((contact) => (
                      <div
                        key={contact.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-slate-900 dark:text-white">
                              {contact.name}
                            </span>
                            <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-400 dark:bg-amber-400/15 dark:text-amber-300">
                              {cohortShortLabelMap.get(contact.cohortId) || contact.cohortId}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                              {contact.roleTitle}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                            {contact.phone ? (
                              <span className="inline-flex items-center gap-1">
                                <MessageCircle className="h-3 w-3 text-emerald-500" />
                                <Phone className="h-3 w-3" />
                                {contact.phone}
                              </span>
                            ) : null}
                            {contact.email ? (
                              <span className="inline-flex items-center gap-1">
                                <Mail className="h-3 w-3" />
                                {contact.email}
                              </span>
                            ) : null}
                          </div>
                          {contact.note ? (
                            <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                              {contact.note}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <Toggle
                            size="sm"
                            checked={contact.enabled}
                            label={contact.enabled ? "ON" : "Hidden"}
                            disabled={busyKey === `contact_tog_${contact.id}`}
                            onChange={(val) =>
                              void sendHqAction(
                                `contact_tog_${contact.id}`,
                                {
                                  action: "upsert_rep_contact",
                                  id: contact.id,
                                  cohortId: contact.cohortId,
                                  name: contact.name,
                                  roleTitle: contact.roleTitle,
                                  phone: contact.phone,
                                  email: contact.email || "",
                                  note: contact.note,
                                  enabled: val,
                                  order: contact.order,
                                },
                                val
                                  ? `${contact.name} enabled on contact card.`
                                  : `${contact.name} hidden from contact card.`
                              )
                            }
                          />
                          <button
                            type="button"
                            onClick={() => startEditContact(contact)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.06]"
                            title={`Edit ${contact.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (confirmDeleteContactId !== contact.id) {
                                setConfirmDeleteContactId(contact.id);
                                setTimeout(
                                  () =>
                                    setConfirmDeleteContactId((c) =>
                                      c === contact.id ? null : c
                                    ),
                                  3500
                                );
                                return;
                              }
                              setConfirmDeleteContactId(null);
                              if (editingContactId === contact.id) resetContactForm();
                              void sendHqAction(
                                `contact_del_${contact.id}`,
                                { action: "delete_rep_contact", id: contact.id },
                                `Removed ${contact.name} from contact card.`
                              );
                            }}
                            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                              confirmDeleteContactId === contact.id
                                ? "bg-rose-600 text-white"
                                : "border border-slate-200 text-slate-500 hover:text-rose-600 dark:border-white/10 dark:text-slate-400"
                            }`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {confirmDeleteContactId === contact.id ? "Confirm" : ""}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await sendHqAction(
                    "assign_rep",
                    {
                      action: "assign_rep",
                      email: repEmail,
                      name: repName,
                      role: repRole,
                      cohortId: repCohortId,
                      password: repPassword || undefined,
                      title: repTitle || undefined,
                    },
                    "Department rep assigned!"
                  );
                  if (ok) {
                    setRepEmail("");
                    setRepName("");
                    setRepPassword("");
                    setRepTitle("");
                  }
                }}
                className="cs-surface space-y-3 rounded-2xl p-5"
              >
                <div className="flex items-center gap-2">
                  <UserPlus className="h-4 w-4 text-amber-500" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Assign Department Course Rep
                  </h2>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={repName}
                    onChange={(e) => setRepName(e.target.value)}
                    placeholder="Full name"
                    className={INPUT_CLS}
                  />
                  <input
                    type="email"
                    required
                    value={repEmail}
                    onChange={(e) => setRepEmail(e.target.value)}
                    placeholder="Email address"
                    className={INPUT_CLS}
                  />
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <CustomSelect
                    value={repCohortId}
                    onChange={setRepCohortId}
                    options={cohortOptions}
                    placeholder="Department Cohort"
                  />
                  <CustomSelect
                    value={repRole}
                    onChange={(v) => setRepRole(v as RepRole)}
                    options={roleOptions}
                  />
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <PasswordInput
                    value={repPassword}
                    onChange={setRepPassword}
                    placeholder="Initial password (min 6 chars)"
                  />
                  <input
                    type="text"
                    value={repTitle}
                    onChange={(e) => setRepTitle(e.target.value)}
                    placeholder="Title (optional, e.g. SEN 100L Course Rep)"
                    className={INPUT_CLS}
                  />
                </div>

                <button
                  type="submit"
                  disabled={busyKey === "assign_rep"}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950"
                >
                  {busyKey === "assign_rep" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <KeyRound className="h-3.5 w-3.5" />
                  )}
                  Assign Rep
                </button>
              </form>

              <div className="cs-surface divide-y divide-slate-100 rounded-2xl dark:divide-white/[0.06]">
                {hqData.reps.map((r) => (
                  <div
                    key={r.uid}
                    className="flex flex-wrap items-center justify-between gap-3 p-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {r.name}
                        </span>
                        <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-400 dark:bg-amber-400/15 dark:text-amber-300">
                          {r.cohortLabel || r.cohortId || "CSC 100L"}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                          {r.isSuperAdmin
                            ? "Super Admin"
                            : r.role === "lead_rep"
                            ? "Lead Rep"
                            : "Assistant"}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                        {r.email}
                      </p>
                    </div>

                    {!r.isSuperAdmin ? (
                      <div className="flex items-center gap-2">
                        <Toggle
                          size="sm"
                          checked={r.active}
                          label={r.active ? "Active" : "Paused"}
                          disabled={busyKey === `rep_act_${r.uid}`}
                          onChange={(val) =>
                            void sendHqAction(
                              `rep_act_${r.uid}`,
                              { action: "update_rep", uid: r.uid, active: val },
                              val ? `${r.name} reactivated.` : `${r.name} paused.`
                            )
                          }
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (confirmDeleteRepUid !== r.uid) {
                              setConfirmDeleteRepUid(r.uid);
                              setTimeout(
                                () =>
                                  setConfirmDeleteRepUid((c) => (c === r.uid ? null : c)),
                                3500
                              );
                              return;
                            }
                            setConfirmDeleteRepUid(null);
                            void sendHqAction(
                              `rep_del_${r.uid}`,
                              { action: "delete_rep", uid: r.uid },
                              `Removed ${r.name}.`
                            );
                          }}
                          className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                            confirmDeleteRepUid === r.uid
                              ? "bg-rose-600 text-white"
                              : "border border-slate-200 text-slate-500 hover:text-rose-600 dark:border-white/10 dark:text-slate-400"
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {confirmDeleteRepUid === r.uid ? "Confirm" : ""}
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </AppShell>
  );
}
