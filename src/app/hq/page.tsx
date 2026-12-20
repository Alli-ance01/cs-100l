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
  Check,
  ChevronDown,
  Contact,
  Copy,
  Download,
  Eye,
  KeyRound,
  Laptop,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  MessageCircle,
  Pencil,
  Phone,
  Pin,
  Plus,
  RefreshCw,
  Save,
  Send,
  Shield,
  Sliders,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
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
  AlertItem,
  Cohort,
  Department,
  Faculty,
  PlatformConfig,
  RepContact,
  RepProfile,
  RepRole,
} from "@/lib/types";

type HqTab = "overview" | "notices" | "departments" | "reps" | "analytics";
type DeviceFilter = "all" | "installed" | "push" | "browser_only";
type CreateEntityMode = "department" | "level" | "faculty";
type RepsSubView = "accounts" | "contacts";
type NoticeAudience = "faculty" | "departments";
type AssignRoleChoice = RepRole | "faculty_assistant";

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
  hqNotices?: AlertItem[];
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
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400";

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

  // Navigation & progressive disclosure states
  const [tab, setTab] = useState<HqTab>("overview");
  const [deviceFilter, setDeviceFilter] = useState<DeviceFilter>("all");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [addDeptOpen, setAddDeptOpen] = useState(false);
  const [createMode, setCreateMode] = useState<CreateEntityMode>("department");
  const [repsSubView, setRepsSubView] = useState<RepsSubView>("accounts");
  const [addRepOpen, setAddRepOpen] = useState(false);
  const [contactFormOpen, setContactFormOpen] = useState(false);

  // Branding & Config drafts
  const [brandName, setBrandName] = useState("2k31FOC");
  const [brandTagline, setBrandTagline] = useState("UI Faculty of Computing · WAT");
  const [defaultCohortId, setDefaultCohortId] = useState("computing-csc-100");

  // Faculty / Multi-Department Notice Composer
  const [noticeAudience, setNoticeAudience] = useState<NoticeAudience>("faculty");
  const [noticeFacultyId, setNoticeFacultyId] = useState("computing");
  const [selectedNoticeCohorts, setSelectedNoticeCohorts] = useState<string[]>([
    "computing-csc-100",
  ]);
  const [noticeHeadline, setNoticeHeadline] = useState("");
  const [noticeDetails, setNoticeDetails] = useState("");
  const [noticeLinkOpen, setNoticeLinkOpen] = useState(false);
  const [noticeLinkUrl, setNoticeLinkUrl] = useState("");
  const [noticeLinkLabel, setNoticeLinkLabel] = useState("");
  const [noticePinned, setNoticePinned] = useState(false);
  const [noticeSendPush, setNoticeSendPush] = useState(true);
  const [lastSentNotice, setLastSentNotice] = useState<{
    pushSentCount: number;
    pushWarning?: string;
    whatsappText: string;
  } | null>(null);
  const [confirmDeleteNoticeId, setConfirmDeleteNoticeId] = useState<string | null>(null);

  // Add Faculty / Dept / Level forms
  const [newFacName, setNewFacName] = useState("");
  const [newFacShort, setNewFacShort] = useState("");
  const [newDeptFacId, setNewDeptFacId] = useState("computing");
  const [newDeptName, setNewDeptName] = useState("");
  const [newDeptCode, setNewDeptCode] = useState("");
  const [newDeptPool, setNewDeptPool] = useState("computing-100");
  const [newCohDeptId, setNewCohDeptId] = useState("csc");
  const [newCohLevel, setNewCohLevel] = useState("200");
  const [newCohPool, setNewCohPool] = useState("");

  // Assign Rep form
  const [repEmail, setRepEmail] = useState("");
  const [repName, setRepName] = useState("");
  const [repRole, setRepRole] = useState<AssignRoleChoice>("lead_rep");
  const [repCohortId, setRepCohortId] = useState("computing-csc-100");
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
    setContactFormOpen(false);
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
    setContactFormOpen(true);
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

  const loadHq = useCallback(
    async (user: User) => {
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
        setBrandName(payload.config.brandName || "2k31FOC");
        setBrandTagline(payload.config.brandTagline || "UI Faculty of Computing · WAT");
        setDefaultCohortId(payload.config.defaultCohortId || "computing-csc-100");
      } catch (err) {
        toast.error(getFriendlyErrorMessage(err, "Failed to load HQ console."));
      } finally {
        setLoadingHq(false);
      }
    },
    [toast]
  );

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

  const sendHqAction = async (
    key: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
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

  const handlePublishHqNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;
    if (noticeAudience === "departments" && selectedNoticeCohorts.length === 0) {
      toast.error("Select at least one department to receive this notice.");
      return;
    }

    setBusyKey("send_notice");
    setLastSentNotice(null);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch("/api/alerts/publish", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode: "general",
          headline: noticeHeadline.trim(),
          details: noticeDetails.trim(),
          scope: noticeAudience === "faculty" ? "faculty" : "cohort",
          ...(noticeAudience === "faculty"
            ? { targetFacultyId: noticeFacultyId }
            : { targetCohortIds: selectedNoticeCohorts }),
          pinned: noticePinned,
          linkUrl: noticeLinkUrl.trim() || undefined,
          linkLabel: noticeLinkLabel.trim() || undefined,
          sendPush: noticeSendPush,
        }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) throw new Error(json.error || "Failed to send notice.");

      setNoticeHeadline("");
      setNoticeDetails("");
      setNoticeLinkUrl("");
      setNoticeLinkLabel("");
      setNoticeLinkOpen(false);
      setNoticePinned(false);
      setLastSentNotice({
        pushSentCount: json.pushSentCount ?? 0,
        pushWarning: json.pushWarning,
        whatsappText: json.whatsappText ?? "",
      });
      toast.success(
        noticeAudience === "faculty"
          ? "Faculty notice sent!"
          : `Notice sent to ${selectedNoticeCohorts.length} ${
              selectedNoticeCohorts.length === 1 ? "department" : "departments"
            }!`
      );
      await loadHq(authUser);
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "Could not publish notice."));
    } finally {
      setBusyKey(null);
    }
  };

  const handleTogglePinNotice = async (notice: AlertItem) => {
    if (!authUser) return;
    setBusyKey(`pin_n_${notice.id}`);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch("/api/alerts/publish", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: notice.id, pinned: !notice.pinned }),
      });
      if (!res.ok) throw new Error("Failed to update pin.");
      toast.success(notice.pinned ? "Notice unpinned." : "Notice pinned.");
      await loadHq(authUser);
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "Failed to update notice."));
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteNotice = async (id: string) => {
    if (!authUser) return;
    if (confirmDeleteNoticeId !== id) {
      setConfirmDeleteNoticeId(id);
      setTimeout(() => setConfirmDeleteNoticeId((c) => (c === id ? null : c)), 3500);
      return;
    }
    setConfirmDeleteNoticeId(null);
    setBusyKey(`del_n_${id}`);
    try {
      const token = await authUser.getIdToken();
      const res = await fetch("/api/alerts/publish", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error("Failed to delete notice.");
      toast.success("Notice deleted.");
      await loadHq(authUser);
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "Failed to delete notice."));
    } finally {
      setBusyKey(null);
    }
  };

  const toggleNoticeCohort = (cohortId: string) => {
    setSelectedNoticeCohorts((prev) =>
      prev.includes(cohortId) ? prev.filter((id) => id !== cohortId) : [...prev, cohortId]
    );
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
      { value: "lead_rep", label: "Lead Course Rep", sublabel: "Manages department & assistant" },
      { value: "assistant_rep", label: "Assistant Course Rep", sublabel: "Helps post updates & tasks" },
      {
        value: "faculty_assistant",
        label: "Assistant Faculty Rep",
        sublabel: "Can send Faculty & departmental notices",
      },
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

  const activeContactCount = (hqData?.repContacts || []).filter((c) => c.enabled).length;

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
        <div className="mx-auto max-w-3xl space-y-5">
          {/* Clean HQ Header */}
          <div className="cs-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-amber-400 dark:bg-amber-400/15">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-[15.5px] font-bold tracking-[-0.02em] text-slate-900 dark:text-white">
                    Faculty HQ
                  </h1>
                  <span className="rounded-md bg-amber-400/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-700 dark:text-amber-300">
                    FACULTY REP
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {hqData.currentRep.name}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/rep"
                className="rounded-xl border border-slate-200/80 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]"
              >
                Rep Console
              </Link>
              <button
                type="button"
                onClick={() => void loadHq(authUser)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/80 text-slate-600 transition hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.06]"
                title="Refresh"
                aria-label="Refresh HQ"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/80 text-slate-600 transition hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.06]"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Clean 5-Tab Bar */}
          <div className="cs-surface no-scrollbar flex gap-1 overflow-x-auto rounded-2xl p-1.5 sm:grid sm:grid-cols-5">
            {(
              [
                { id: "overview", label: "Overview", icon: Sliders },
                { id: "notices", label: "Notices", icon: Megaphone },
                { id: "departments", label: "Depts", icon: Building2 },
                { id: "reps", label: "Reps", icon: Users },
                { id: "analytics", label: "Analytics", icon: BarChart3 },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition active:scale-[0.98] sm:px-2 ${
                    active
                      ? "bg-slate-900 text-white shadow-xs dark:bg-amber-400 dark:text-slate-950"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.06]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: OVERVIEW (Simple, airy switches + collapsible advanced settings) */}
          {tab === "overview" ? (
            <div className="animate-page-enter space-y-4">
              {/* Compact 4-Stat Strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <button
                  type="button"
                  onClick={() => setTab("analytics")}
                  className="cs-surface rounded-2xl p-4 text-left transition hover:border-amber-400/50"
                >
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Devices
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
                  className="cs-surface rounded-2xl p-4 text-left transition hover:border-amber-400/50"
                >
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Installs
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
                  className="cs-surface rounded-2xl p-4 text-left transition hover:border-amber-400/50"
                >
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Push ON
                  </div>
                  <div className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white">
                    {hqData.stats.totalSubscribers}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setTab("departments")}
                  className="cs-surface rounded-2xl p-4 text-left transition hover:border-amber-400/50"
                >
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Live Depts
                  </div>
                  <div className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white">
                    {publicCohorts.length}
                    <span className="text-xs font-normal text-slate-400">
                      /{hqData.cohorts.length}
                    </span>
                  </div>
                </button>
              </div>

              {/* Essential Controls */}
              <div className="cs-surface divide-y divide-slate-100 rounded-2xl dark:divide-white/[0.06]">
                <div className="flex items-center justify-between gap-4 p-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Multi-Department Mode
                      </h2>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          multiLive
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                            : hqData.config.multiDepartmentEnabled
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-300"
                            : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                        }`}
                      >
                        {multiLive
                          ? `LIVE · ${publicCohorts.length} depts`
                          : hqData.config.multiDepartmentEnabled
                          ? "ON · Enable 2+ depts"
                          : "STEALTH"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Only the Library is shared across 100L departments. Schedules, tasks,
                      notices &amp; OpenDesk stay separate per department.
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
                          : "Multi-Department Mode set to Stealth."
                      )
                    }
                  />
                </div>

                <div className="flex items-center justify-between gap-4 p-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Rep Contact Card
                      </h2>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          hqData.config.showRepContacts
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                        }`}
                      >
                        {hqData.config.showRepContacts
                          ? `ON · ${activeContactCount} active`
                          : "OFF"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Shows your curated WhatsApp &amp; Call card on OpenDesk &amp; Notices.{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setRepsSubView("contacts");
                          setTab("reps");
                        }}
                        className="font-semibold text-amber-600 hover:underline dark:text-amber-400"
                      >
                        Manage contacts →
                      </button>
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
                          ? "Rep Contact Card is now visible to students."
                          : "Rep Contact Card hidden."
                      )
                    }
                  />
                </div>
              </div>

              {/* Quick Action Shortcut to Faculty Notice */}
              <button
                type="button"
                onClick={() => setTab("notices")}
                className="cs-surface flex w-full items-center justify-between gap-3 rounded-2xl p-4 text-left transition hover:border-amber-400/50"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/15 text-amber-600 dark:text-amber-400">
                    <Megaphone className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      Send Faculty or Multi-Dept Notice
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Broadcast to all Computing students or pick specific departments.
                    </p>
                  </div>
                </div>
                <span className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white dark:bg-amber-400 dark:text-slate-950">
                  Compose
                </span>
              </button>

              {/* Collapsible Branding & Advanced Settings */}
              <div className="cs-surface overflow-hidden rounded-2xl">
                <button
                  type="button"
                  onClick={() => setAdvancedOpen((v) => !v)}
                  className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
                >
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-amber-500" />
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      Branding &amp; Advanced Settings
                    </span>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-400 transition-transform ${
                      advancedOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {advancedOpen ? (
                  <div className="space-y-4 border-t border-slate-100 p-5 dark:border-white/[0.06]">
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
                          "Branding updated live!"
                        );
                      }}
                      className="space-y-3"
                    >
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
                            placeholder="2k31FOC"
                            className={`${INPUT_CLS} mt-1`}
                          />
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                            Stealth Subtitle
                          </label>
                          <input
                            type="text"
                            required
                            value={brandTagline}
                            onChange={(e) => setBrandTagline(e.target.value)}
                            placeholder="UI Faculty of Computing · WAT"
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
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950"
                      >
                        {busyKey === "cfg_brand" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Save className="h-3.5 w-3.5" />
                        )}
                        Save Branding
                      </button>
                    </form>

                    <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4 dark:border-white/[0.06]">
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Allow Dept Reps to Edit Shared 100L Courses
                        </div>
                        <p className="mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                          Off by default. Dept reps can always edit their own weekly timetable
                          slots regardless.
                        </p>
                      </div>
                      <Toggle
                        size="sm"
                        checked={hqData.config.allowSharedSetupEdits}
                        disabled={busyKey === "cfg_shared"}
                        onChange={(val) =>
                          void sendHqAction(
                            "cfg_shared",
                            { action: "update_config", allowSharedSetupEdits: val },
                            val
                              ? "Shared 100L course edits unlocked for dept reps."
                              : "Shared 100L course catalog locked to HQ."
                          )
                        }
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* TAB 2: FACULTY & SELECTED-DEPARTMENT NOTICES */}
          {tab === "notices" ? (
            <div className="animate-page-enter space-y-5">
              <form
                onSubmit={handlePublishHqNotice}
                className="cs-surface space-y-4 rounded-2xl p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Megaphone className="h-4 w-4 text-amber-500" />
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Broadcast Notice
                    </h2>
                  </div>

                  {/* Clean Audience Switcher */}
                  <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-semibold dark:bg-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => setNoticeAudience("faculty")}
                      className={`rounded-lg px-3 py-1 transition ${
                        noticeAudience === "faculty"
                          ? "bg-slate-900 text-white shadow-xs dark:bg-amber-400 dark:text-slate-950"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      Entire Faculty
                    </button>
                    <button
                      type="button"
                      onClick={() => setNoticeAudience("departments")}
                      className={`rounded-lg px-3 py-1 transition ${
                        noticeAudience === "departments"
                          ? "bg-slate-900 text-white shadow-xs dark:bg-amber-400 dark:text-slate-950"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      Select Depts
                    </button>
                  </div>
                </div>

                {/* Audience Target Picker */}
                {noticeAudience === "faculty" ? (
                  hqData.faculties.length > 1 ? (
                    <CustomSelect
                      value={noticeFacultyId}
                      onChange={setNoticeFacultyId}
                      options={facultyOptions}
                    />
                  ) : (
                    <div className="flex items-center justify-between rounded-xl bg-indigo-50/80 px-3.5 py-2.5 text-xs font-semibold text-indigo-900 dark:bg-indigo-500/15 dark:text-indigo-200">
                      <span>
                        Target: All departments in{" "}
                        <strong>
                          {hqData.faculties[0]?.name || "Faculty of Computing"}
                        </strong>
                      </span>
                      <span className="font-mono text-[11px] opacity-80">
                        {hqData.stats.totalSubscribers} push devices
                      </span>
                    </div>
                  )
                ) : (
                  <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/[0.08] dark:bg-white/[0.02]">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      <span>
                        Tap departments to include ({selectedNoticeCohorts.length} selected)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedNoticeCohorts(hqData.cohorts.map((c) => c.id))
                          }
                          className="text-amber-600 hover:underline dark:text-amber-400"
                        >
                          All
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedNoticeCohorts([])}
                          className="hover:underline"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {hqData.cohorts.map((c) => {
                        const picked = selectedNoticeCohorts.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => toggleNoticeCohort(c.id)}
                            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition active:scale-95 ${
                              picked
                                ? "bg-slate-900 text-amber-400 dark:bg-amber-400 dark:text-slate-950"
                                : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300"
                            }`}
                          >
                            {picked ? <Check className="h-3 w-3" /> : null}
                            <span>{c.shortLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <input
                  type="text"
                  required
                  minLength={3}
                  value={noticeHeadline}
                  onChange={(e) => setNoticeHeadline(e.target.value)}
                  placeholder="Headline (e.g. Faculty Orientation Schedule)"
                  className={INPUT_CLS}
                />

                <textarea
                  rows={4}
                  required
                  minLength={3}
                  value={noticeDetails}
                  onChange={(e) => setNoticeDetails(e.target.value)}
                  placeholder="Write your notice message..."
                  className={INPUT_CLS}
                />

                {noticeLinkOpen ? (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <input
                      type="url"
                      value={noticeLinkUrl}
                      onChange={(e) => setNoticeLinkUrl(e.target.value)}
                      placeholder="https://..."
                      className={`${INPUT_CLS} sm:col-span-2`}
                    />
                    <input
                      type="text"
                      value={noticeLinkLabel}
                      onChange={(e) => setNoticeLinkLabel(e.target.value)}
                      placeholder="Button label"
                      className={INPUT_CLS}
                    />
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-3.5">
                    <Toggle
                      size="sm"
                      checked={noticeSendPush}
                      onChange={setNoticeSendPush}
                      label="Push"
                    />
                    <Toggle
                      size="sm"
                      checked={noticePinned}
                      onChange={setNoticePinned}
                      label="Pin"
                    />
                    <button
                      type="button"
                      onClick={() => setNoticeLinkOpen((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      {noticeLinkOpen ? "Hide link" : "Add link"}
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={busyKey === "send_notice"}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950"
                  >
                    {busyKey === "send_notice" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    {busyKey === "send_notice" ? "Sending..." : "Send Notice"}
                  </button>
                </div>

                {lastSentNotice ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/80 px-3.5 py-2.5 text-xs dark:border-emerald-500/30 dark:bg-emerald-500/10">
                    <span className="font-semibold text-emerald-900 dark:text-emerald-200">
                      Published · Push delivered to {lastSentNotice.pushSentCount}{" "}
                      {lastSentNotice.pushSentCount === 1 ? "phone" : "phones"}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(lastSentNotice.whatsappText);
                        toast.success("Copied for WhatsApp!");
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                    >
                      <Copy className="h-3 w-3" />
                      Copy for WhatsApp
                    </button>
                  </div>
                ) : null}
              </form>

              {/* Recent HQ & General Notices */}
              <div className="space-y-2.5">
                <h3 className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Recent Notices ({(hqData.hqNotices || []).length})
                </h3>

                {(hqData.hqNotices || []).length === 0 ? (
                  <div className="cs-surface rounded-2xl p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    No notices broadcast yet.
                  </div>
                ) : (
                  <div className="cs-surface divide-y divide-slate-100 rounded-2xl dark:divide-white/[0.06]">
                    {(hqData.hqNotices || []).slice(0, 20).map((notice) => {
                      const audienceLabel =
                        notice.scope === "faculty"
                          ? "All Faculty"
                          : notice.targetCohortIds && notice.targetCohortIds.length > 0
                          ? notice.targetCohortIds
                              .map((id) => cohortShortLabelMap.get(id) || id)
                              .join(" · ")
                          : cohortShortLabelMap.get(notice.cohortId || "") ||
                            notice.courseCode ||
                            "Department";

                      return (
                        <div
                          key={notice.id}
                          className="flex items-start justify-between gap-3 p-4"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                  notice.scope === "faculty"
                                    ? "bg-indigo-600 text-white"
                                    : "bg-slate-900 text-amber-400 dark:bg-amber-400/15 dark:text-amber-300"
                                }`}
                              >
                                {audienceLabel}
                              </span>
                              {notice.pinned ? (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-400/20 dark:text-amber-300">
                                  Pinned
                                </span>
                              ) : null}
                            </div>
                            <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                              {notice.headline}
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                              {notice.details}
                            </p>
                            <div className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                              {notice.createdByName} · {formatRelativeTime(notice.createdAt)} ·
                              Push: {notice.pushSentCount}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              disabled={busyKey === `pin_n_${notice.id}`}
                              onClick={() => void handleTogglePinNotice(notice)}
                              className={`rounded-lg p-1.5 transition ${
                                notice.pinned
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-300"
                                  : "text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                              }`}
                              title={notice.pinned ? "Unpin" : "Pin"}
                            >
                              <Pin className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === `del_n_${notice.id}`}
                              onClick={() => void handleDeleteNotice(notice.id)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                                confirmDeleteNoticeId === notice.id
                                  ? "bg-rose-600 text-white"
                                  : "text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15"
                              }`}
                              title="Delete notice"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              {confirmDeleteNoticeId === notice.id ? "Confirm" : ""}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {/* TAB 3: DEPARTMENTS & FACULTIES (Clean list + single collapsible + Add drawer) */}
          {tab === "departments" ? (
            <div className="animate-page-enter space-y-4">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Faculties &amp; Departments
                </span>
                <button
                  type="button"
                  onClick={() => setAddDeptOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950"
                >
                  {addDeptOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  {addDeptOpen ? "Close" : "Add New"}
                </button>
              </div>

              {addDeptOpen ? (
                <div className="cs-surface space-y-4 rounded-2xl p-5">
                  <div className="flex gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold dark:bg-white/[0.06]">
                    {(
                      [
                        { id: "department", label: "Department" },
                        { id: "level", label: "200L+ Level" },
                        { id: "faculty", label: "Faculty" },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setCreateMode(m.id)}
                        className={`flex-1 rounded-lg py-1.5 transition ${
                          createMode === m.id
                            ? "bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950"
                            : "text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {createMode === "department" ? (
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
                          "Department added (hidden until you turn it ON)."
                        );
                        if (ok) {
                          setNewDeptName("");
                          setNewDeptCode("");
                          setAddDeptOpen(false);
                        }
                      }}
                      className="space-y-3"
                    >
                      <CustomSelect
                        value={newDeptFacId}
                        onChange={setNewDeptFacId}
                        options={facultyOptions}
                      />
                      <div className="grid grid-cols-3 gap-2.5">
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
                        placeholder="Shared Library pool (optional, e.g. computing-100)"
                        className={INPUT_CLS}
                      />
                      <button
                        type="submit"
                        disabled={busyKey === "add_dept"}
                        className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950"
                      >
                        Create Department
                      </button>
                    </form>
                  ) : createMode === "level" ? (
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
                          `Added ${dept.code} ${newCohLevel}L cohort.`
                        );
                        if (ok) {
                          setNewCohPool("");
                          setAddDeptOpen(false);
                        }
                      }}
                      className="space-y-3"
                    >
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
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
                      </div>
                      <input
                        type="text"
                        value={newCohPool}
                        onChange={(e) => setNewCohPool(e.target.value)}
                        placeholder="Shared Library pool ID (blank = dept-only)"
                        className={INPUT_CLS}
                      />
                      <button
                        type="submit"
                        disabled={busyKey === "add_coh"}
                        className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950"
                      >
                        Add Level Cohort
                      </button>
                    </form>
                  ) : (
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
                          "Faculty added (hidden until enabled)."
                        );
                        if (ok) {
                          setNewFacName("");
                          setNewFacShort("");
                          setAddDeptOpen(false);
                        }
                      }}
                      className="space-y-3"
                    >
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
                        className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950"
                      >
                        Create Faculty
                      </button>
                    </form>
                  )}
                </div>
              ) : null}

              {hqData.faculties.map((fac) => {
                const facDepts = hqData.departments.filter((d) => d.facultyId === fac.id);
                return (
                  <div key={fac.id} className="cs-surface overflow-hidden rounded-2xl">
                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5 dark:border-white/[0.06] dark:bg-white/[0.02]">
                      <div>
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                          {fac.name}
                        </h2>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {facDepts.filter((d) => d.enabled).length} of {facDepts.length} live
                        </p>
                      </div>
                      <Toggle
                        size="sm"
                        checked={fac.enabled}
                        label={fac.enabled ? "ON" : "OFF"}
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
                          <div key={dept.id} className="space-y-3 px-5 py-4">
                            <div className="flex items-center justify-between gap-2">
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
                                  return (
                                    <div
                                      key={coh.id}
                                      className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-1.5 text-xs dark:border-white/10 dark:bg-white/[0.03]"
                                    >
                                      <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                                        {coh.level}L
                                      </span>
                                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                        {subs} push
                                      </span>
                                      {deptCohorts.length > 1 || coh.enabled !== dept.enabled ? (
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
                                      ) : null}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          startPreviewCohort(coh.id);
                                          router.push("/");
                                        }}
                                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2 py-0.5 text-[10.5px] font-semibold text-amber-300 hover:bg-slate-800 dark:bg-amber-400/20 dark:text-amber-300"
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
            </div>
          ) : null}

          {/* TAB 4: REPS & PUBLIC CONTACT CARD (Clean 2-way segmented sub-view) */}
          {tab === "reps" ? (
            <div className="animate-page-enter space-y-4">
              {/* Segmented Sub-Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-semibold dark:bg-white/[0.06]">
                  <button
                    type="button"
                    onClick={() => setRepsSubView("accounts")}
                    className={`rounded-lg px-3.5 py-1.5 transition ${
                      repsSubView === "accounts"
                        ? "bg-slate-900 text-white shadow-xs dark:bg-amber-400 dark:text-slate-950"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Course Reps ({hqData.reps.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRepsSubView("contacts")}
                    className={`rounded-lg px-3.5 py-1.5 transition ${
                      repsSubView === "contacts"
                        ? "bg-slate-900 text-white shadow-xs dark:bg-amber-400 dark:text-slate-950"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Contact Card ({(hqData.repContacts || []).length})
                  </button>
                </div>

                {repsSubView === "accounts" ? (
                  <button
                    type="button"
                    onClick={() => setAddRepOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950"
                  >
                    {addRepOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                    {addRepOpen ? "Close" : "Assign Rep"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (contactFormOpen) resetContactForm();
                      else setContactFormOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950"
                  >
                    {contactFormOpen ? (
                      <X className="h-3.5 w-3.5" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                    {contactFormOpen ? "Close" : "Add Contact"}
                  </button>
                )}
              </div>

              {/* SUB-VIEW A: DEPARTMENT COURSE REP ACCOUNTS */}
              {repsSubView === "accounts" ? (
                <div className="space-y-4">
                  {addRepOpen ? (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const isFacAsst = repRole === "faculty_assistant";
                        const ok = await sendHqAction(
                          "assign_rep",
                          {
                            action: "assign_rep",
                            email: repEmail,
                            name: repName,
                            role: isFacAsst ? "assistant_rep" : repRole,
                            isFacultyAssistant: isFacAsst,
                            cohortId: repCohortId,
                            password: repPassword || undefined,
                            title: repTitle || (isFacAsst ? "Assistant Faculty Rep" : undefined),
                          },
                          isFacAsst
                            ? "Assistant Faculty Rep added!"
                            : "Department rep assigned!"
                        );
                        if (ok) {
                          setRepEmail("");
                          setRepName("");
                          setRepPassword("");
                          setRepTitle("");
                          setAddRepOpen(false);
                        }
                      }}
                      className="cs-surface space-y-3 rounded-2xl p-5"
                    >
                      <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                        Assign Department Course Rep
                      </h2>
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
                          onChange={(v) => setRepRole(v as AssignRoleChoice)}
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
                          placeholder="Title (optional)"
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
                        Save Rep Account
                      </button>
                    </form>
                  ) : null}

                  <div className="cs-surface divide-y divide-slate-100 rounded-2xl dark:divide-white/[0.06]">
                    {hqData.reps.map((r) => (
                      <div
                        key={r.uid}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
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
                                ? "Faculty Rep"
                                : r.role === "lead_rep"
                                ? "Lead Rep"
                                : "Assistant"}
                            </span>
                            {r.isFacultyAssistant && !r.isSuperAdmin ? (
                              <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                Asst Faculty Rep
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                            {r.email}
                          </p>
                        </div>

                        {!r.isSuperAdmin ? (
                          <div className="flex flex-wrap items-center gap-2.5">
                            <Toggle
                              size="sm"
                              checked={Boolean(r.isFacultyAssistant)}
                              label="Faculty Notices"
                              disabled={busyKey === `rep_fac_${r.uid}`}
                              onChange={(val) =>
                                void sendHqAction(
                                  `rep_fac_${r.uid}`,
                                  { action: "update_rep", uid: r.uid, isFacultyAssistant: val },
                                  val
                                    ? `${r.name} can now send Faculty & departmental notices.`
                                    : `Removed Assistant Faculty Rep role from ${r.name}.`
                                )
                              }
                            />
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
              ) : (
                /* SUB-VIEW B: PUBLIC REP CONTACT CARD */
                <div className="space-y-4">
                  <div className="cs-surface flex items-center justify-between gap-3 rounded-2xl px-5 py-4">
                    <div className="flex items-center gap-2.5">
                      <Contact className="h-4 w-4 text-amber-500" />
                      <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          Show Contact Card to Students
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Visible on OpenDesk &amp; Notices per department when ON.
                        </p>
                      </div>
                    </div>
                    <Toggle
                      size="sm"
                      checked={Boolean(hqData.config.showRepContacts)}
                      label={hqData.config.showRepContacts ? "ON" : "OFF"}
                      disabled={busyKey === "cfg_contacts"}
                      onChange={(val) =>
                        void sendHqAction(
                          "cfg_contacts",
                          { action: "update_config", showRepContacts: val },
                          val ? "Rep Contact Card turned ON." : "Rep Contact Card turned OFF."
                        )
                      }
                    />
                  </div>

                  {contactFormOpen ? (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!contactPhone.trim() && !contactEmail.trim()) {
                          toast.error("Add a WhatsApp/phone number or email address.");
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
                          editingContactId ? "Contact updated!" : "Contact added!"
                        );
                        if (ok) resetContactForm();
                      }}
                      className="cs-surface space-y-3 rounded-2xl p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {editingContactId ? "Edit Contact" : "New Public Contact"}
                        </h3>
                        {hqData.reps.length > 0 && !editingContactId ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] text-slate-400">Quick-fill:</span>
                            {hqData.reps.map((r) => (
                              <button
                                key={r.uid}
                                type="button"
                                onClick={() => quickFillContactFromRep(r)}
                                className="rounded-lg border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:border-amber-400/60 dark:border-white/10 dark:text-slate-300"
                              >
                                {r.name}
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <input
                          type="text"
                          required
                          value={contactName}
                          onChange={(e) => setContactName(e.target.value)}
                          placeholder="Name"
                          className={INPUT_CLS}
                        />
                        <input
                          type="text"
                          required
                          value={contactRoleTitle}
                          onChange={(e) => setContactRoleTitle(e.target.value)}
                          placeholder="Role (e.g. Course Rep)"
                          className={INPUT_CLS}
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        <CustomSelect
                          value={contactCohortId}
                          onChange={setContactCohortId}
                          options={cohortOptions}
                          placeholder="Department"
                        />
                        <input
                          type="tel"
                          value={contactPhone}
                          onChange={(e) => setContactPhone(e.target.value)}
                          placeholder="WhatsApp / Phone"
                          className={INPUT_CLS}
                        />
                        <input
                          type="email"
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          placeholder="Email (optional)"
                          className={INPUT_CLS}
                        />
                      </div>

                      <input
                        type="text"
                        maxLength={140}
                        value={contactNote}
                        onChange={(e) => setContactNote(e.target.value)}
                        placeholder="Short note (optional)"
                        className={INPUT_CLS}
                      />

                      <div className="flex items-center justify-between gap-3 pt-1">
                        <Toggle
                          size="sm"
                          checked={contactEnabled}
                          onChange={setContactEnabled}
                          label={contactEnabled ? "Enabled" : "Hidden"}
                        />
                        <button
                          type="submit"
                          disabled={busyKey === "save_contact"}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950"
                        >
                          {busyKey === "save_contact" ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Save className="h-3.5 w-3.5" />
                          )}
                          {editingContactId ? "Save Changes" : "Save Contact"}
                        </button>
                      </div>
                    </form>
                  ) : null}

                  {(hqData.repContacts || []).length === 0 ? (
                    <div className="cs-surface rounded-2xl p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      No contacts added yet. Tap <strong>Add Contact</strong> above.
                    </div>
                  ) : (
                    <div className="cs-surface divide-y divide-slate-100 rounded-2xl dark:divide-white/[0.06]">
                      {(hqData.repContacts || []).map((contact) => (
                        <div
                          key={contact.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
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
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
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
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <Toggle
                              size="sm"
                              checked={contact.enabled}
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
                                  val ? `${contact.name} enabled.` : `${contact.name} hidden.`
                                )
                              }
                            />
                            <button
                              type="button"
                              onClick={() => startEditContact(contact)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.06]"
                              title="Edit"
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
                                  `Removed ${contact.name}.`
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
              )}
            </div>
          ) : null}

          {/* TAB 5: DEVICE & ADOPTION ANALYTICS */}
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
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="cs-surface rounded-2xl p-4">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                          <span>Unique Devices</span>
                          <Smartphone className="h-4 w-4 text-sky-500" />
                        </div>
                        <div className="mt-2 font-mono text-3xl font-bold text-slate-900 dark:text-white">
                          {unique}
                        </div>
                        <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                          {a?.activeLast24h ?? 0} active today
                        </p>
                      </div>

                      <div className="cs-surface rounded-2xl p-4">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                          <span>App Installs</span>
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
                          <span>Push Alerts ON</span>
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

                    {osEntries.length > 0 ? (
                      <div className="cs-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          Platforms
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

                    <div className="cs-surface overflow-hidden rounded-2xl">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5 dark:border-white/[0.06]">
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                          Devices ({filteredDevices.length})
                        </h2>
                        <div className="flex flex-wrap gap-1">
                          {(
                            [
                              { id: "all", label: "All" },
                              { id: "installed", label: "Installed" },
                              { id: "push", label: "Push ON" },
                              { id: "browser_only", label: "Browser" },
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
                          No devices logged for this filter yet.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                          {filteredDevices.map((dev) => (
                            <div
                              key={dev.deviceId}
                              className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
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
                                    {dev.os} · {dev.visits} {dev.visits === 1 ? "visit" : "visits"}{" "}
                                    · {formatRelativeTime(dev.lastSeenAt)}
                                  </p>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-1.5">
                                {dev.installed ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10.5px] font-bold text-amber-800 dark:text-amber-300">
                                    <Download className="h-3 w-3" />
                                    App
                                  </span>
                                ) : null}
                                {dev.pushEnabled ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300">
                                    <BellRing className="h-3 w-3" />
                                    Push
                                  </span>
                                ) : null}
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
        </div>
      )}
    </AppShell>
  );
}
