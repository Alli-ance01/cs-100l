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
  BookOpen,
  CheckSquare,
  ChevronDown,
  Loader2,
  Lock,
  LogOut,
  Megaphone,
  MessageSquareHeart,
  Radio,
  Settings2,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { FirebaseSetupBanner } from "@/components/FirebaseSetupBanner";
import { usePlatform } from "@/components/PlatformProvider";
import { AnnouncementManager } from "@/components/rep/AnnouncementManager";
import { OpenDeskInbox } from "@/components/rep/OpenDeskInbox";
import { QuickUpdatePanel } from "@/components/rep/QuickUpdatePanel";
import {
  RepInsightsStrip,
  type RepAnalyticsData,
} from "@/components/rep/RepInsightsStrip";
import { ResourceManager } from "@/components/rep/ResourceManager";
import { TaskManager } from "@/components/rep/TaskManager";
import { TeamManager } from "@/components/rep/TeamManager";
import { TimetableManager } from "@/components/rep/TimetableManager";
import { VenueManager } from "@/components/rep/VenueManager";
import { WhatsAppShareModal } from "@/components/rep/WhatsAppShareModal";
import { useToast } from "@/components/ToastProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { SkeletonList } from "@/components/ui/SkeletonList";
import { useTimetableData } from "@/hooks/useTimetableData";
import { useUnreadAlerts } from "@/hooks/useUnreadAlerts";
import { getFriendlyErrorMessage } from "@/lib/errors";
import { getFirebaseClient } from "@/lib/firebase-client";
import { getEffectiveRepCohortId, getRepCohortBadge } from "@/lib/platform";
import { resolveRepPermissions } from "@/lib/rep-permissions";
import type { RepProfile } from "@/lib/types";

type RepTab = "live" | "tasks" | "library" | "notices" | "opendesk" | "setup";
type SetupSubTab = "timetable" | "venues" | "team";

export default function RepConsolePage() {
  const platform = usePlatform();
  const toast = useToast();

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(() => Boolean(getFirebaseClient()));
  const [currentRep, setCurrentRep] = useState<RepProfile | null>(null);
  const [superAdminCohortId, setSuperAdminCohortId] = useState<string>("");

  const effectiveCohort = useMemo(() => {
    if (!currentRep) return platform.activeCohort;
    const targetId =
      currentRep.isSuperAdmin && superAdminCohortId
        ? superAdminCohortId
        : getEffectiveRepCohortId(currentRep);
    return (
      platform.cohorts.find((c) => c.id === targetId) || platform.activeCohort
    );
  }, [currentRep, superAdminCohortId, platform.cohorts, platform.activeCohort]);

  const data = useTimetableData({ cohortOverride: effectiveCohort });
  const { unreadCount } = useUnreadAlerts(data.alerts);
  const [reps, setReps] = useState<RepProfile[]>([]);
  const [subscriberCount, setSubscriberCount] = useState<number | null>(null);
  const [pendingDeskCount, setPendingDeskCount] = useState<number>(0);
  const [analytics, setAnalytics] = useState<RepAnalyticsData | null>(null);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [authError, setAuthError] = useState("");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signingIn, setSigningIn] = useState(false);

  const [tab, setTab] = useState<RepTab>("live");
  const [setupSubTab, setSetupSubTab] = useState<SetupSubTab>("timetable");
  const [shareModal, setShareModal] = useState<{
    open: boolean;
    pushSentCount: number;
    pushWarning?: string;
    whatsappText: string;
  }>({ open: false, pushSentCount: 0, whatsappText: "" });

  const loadRepProfile = useCallback(async (user: User, overrideCohortId?: string) => {
    setAuthError("");
    try {
      const token = await user.getIdToken();
      const queryUrl = overrideCohortId
        ? `/api/reps?cohortId=${encodeURIComponent(overrideCohortId)}`
        : "/api/reps";
      const res = await fetch(queryUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const rawText = await res.text();
      const json = rawText ? JSON.parse(rawText) : {};
      if (!res.ok) {
        throw new Error(json.error || `Server error (${res.status}) verifying Course Rep.`);
      }
      setCurrentRep(json.currentRep);
      setReps(json.reps || []);
      if (typeof json.subscriberCount === "number") {
        setSubscriberCount(json.subscriberCount);
      }
      if (typeof json.pendingOpenDeskCount === "number") {
        setPendingDeskCount(json.pendingOpenDeskCount);
      }
      if (json.analytics) {
        setAnalytics(json.analytics as RepAnalyticsData);
      }
    } catch (err) {
      setCurrentRep(null);
      setAuthError(getFriendlyErrorMessage(err, "Failed to verify Rep account."));
    }
  }, []);

  useEffect(() => {
    const client = getFirebaseClient();
    if (!client) return;

    const unsub = onAuthStateChanged(client.auth, async (user) => {
      setAuthUser(user);
      if (user) {
        await loadRepProfile(user);
      } else {
        setCurrentRep(null);
        setReps([]);
        setSubscriberCount(null);
        setPendingDeskCount(0);
        setAnalytics(null);
        setInsightsOpen(false);
      }
      setAuthLoading(false);
    });

    return () => unsub();
  }, [loadRepProfile]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = getFirebaseClient();
    if (!client) return;
    setAuthError("");
    setSigningIn(true);
    try {
      await signInWithEmailAndPassword(client.auth, email.trim(), password);
      toast.success("Signed in to Course Rep Console.");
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

  const getIdToken = useCallback(async () => {
    if (!authUser) throw new Error("Not signed in.");
    return authUser.getIdToken();
  }, [authUser]);

  const handlePublished = (res: {
    pushSentCount: number;
    pushWarning?: string;
    whatsappText: string;
  }) => {
    setShareModal({
      open: true,
      pushSentCount: res.pushSentCount,
      pushWarning: res.pushWarning,
      whatsappText: res.whatsappText,
    });
    if (authUser) void loadRepProfile(authUser, currentRep?.isSuperAdmin ? superAdminCohortId : undefined);
  };

  const handleSuperAdminSwitchCohort = (nextCohortId: string) => {
    setSuperAdminCohortId(nextCohortId);
    if (authUser) {
      void loadRepProfile(authUser, nextCohortId);
    }
  };

  const cohortSelectOptions = useMemo(
    () =>
      platform.cohorts.map((c) => ({
        value: c.id,
        label: c.shortLabel,
        sublabel: `${c.label}${c.enabled ? "" : " (Hidden)"}`,
      })),
    [platform.cohorts]
  );

  const repVisibleAlerts = useMemo(() => {
    if (!currentRep?.isFacultyAssistant && !currentRep?.isSuperAdmin) {
      return data.alerts;
    }
    const map = new Map(data.alerts.map((a) => [a.id, a]));
    data.allAlerts.forEach((a) => {
      if (a.createdByUid === currentRep.uid) {
        map.set(a.id, a);
      }
    });
    return Array.from(map.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }, [data.alerts, data.allAlerts, currentRep]);

  const perms = resolveRepPermissions(currentRep);
  const activeTab: RepTab =
    tab === "opendesk" && !perms.canManageOpenDesk ? "live" : tab;
  const activeSetupSubTab: SetupSubTab = perms.canManageSetup ? setupSubTab : "team";

  const repTabs = [
    { id: "live" as const, label: "Live", icon: Radio, badge: 0 },
    { id: "tasks" as const, label: "Tasks", icon: CheckSquare, badge: 0 },
    { id: "library" as const, label: "Library", icon: BookOpen, badge: 0 },
    { id: "notices" as const, label: "Notices", icon: Megaphone, badge: 0 },
    ...(perms.canManageOpenDesk
      ? [
          {
            id: "opendesk" as const,
            label: "OpenDesk",
            icon: MessageSquareHeart,
            badge: pendingDeskCount,
          },
        ]
      : []),
    {
      id: "setup" as const,
      label: perms.canManageSetup ? "Setup" : "Profile",
      icon: perms.canManageSetup ? Settings2 : UserCog,
      badge: 0,
    },
  ];

  const handleOpenMyProfile = () => {
    setTab("setup");
    setSetupSubTab("team");
  };

  if (!data.configured) {
    return (
      <AppShell isOnline={data.isOnline}>
        <FirebaseSetupBanner />
      </AppShell>
    );
  }

  return (
    <AppShell isOnline={data.isOnline} unreadAlertCount={unreadCount}>
      {authLoading ? (
        <div className="flex min-h-[calc(100vh-11rem)] items-center justify-center">
          <div className="w-full max-w-md">
            <SkeletonList count={2} />
          </div>
        </div>
      ) : !authUser || !currentRep ? (
        <div className="flex min-h-[calc(100vh-11rem)] items-center justify-center py-4">
          <div className="cs-surface w-full max-w-[420px] rounded-3xl p-6 sm:p-8">
            <div className="flex flex-col items-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-amber-400 shadow-sm ring-1 ring-inset ring-white/10 dark:bg-amber-400/15">
                <Lock className="h-5 w-5" />
              </div>
              <h1 className="mt-4 text-xl font-bold tracking-[-0.025em] text-slate-900 dark:text-white">
                Course Rep Console
              </h1>
              <p className="mt-1.5 max-w-xs text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">
                Sign in to post virtual links, tasks, study PDFs, notices, and reply to
                OpenDesk.
              </p>
            </div>

            <form onSubmit={handleSignIn} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Email Address
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="rep@example.com"
                  className="mt-1.5 w-full rounded-xl border border-slate-300/90 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400 dark:focus:ring-amber-400/20"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Password
                </label>
                <div className="mt-1.5">
                  <PasswordInput
                    value={password}
                    onChange={setPassword}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    required
                  />
                </div>
              </div>

              {authError ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300">
                  {authError}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={signingIn}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
              >
                {signingIn ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-amber-400 dark:text-slate-950" />
                    Signing in...
                  </>
                ) : (
                  "Sign In"
                )}
              </button>
            </form>

            {authUser ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="mt-4 w-full text-center text-xs font-semibold text-slate-500 underline hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                Sign out ({authUser.email})
              </button>
            ) : (
              <p className="mt-5 text-center text-xs text-slate-400 dark:text-slate-500">
                Looking for classes?{" "}
                <Link
                  href="/"
                  className="font-semibold text-slate-700 hover:underline dark:text-amber-400"
                >
                  Return to Student Hub
                </Link>
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="mx-auto max-w-3xl space-y-4">
          <div className="cs-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 sm:px-5">
            <button
              type="button"
              onClick={handleOpenMyProfile}
              className="group flex items-center gap-3 text-left transition hover:opacity-90"
              title="Edit your profile"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-amber-400 ring-1 ring-inset ring-white/10 dark:bg-amber-400/15">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-1.5 text-[15px] font-bold tracking-[-0.015em] text-slate-900 group-hover:text-amber-600 dark:text-white dark:group-hover:text-amber-400">
                  <span>{currentRep.name}</span>
                  <span className="rounded-md bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-400 dark:bg-amber-400/15 dark:text-amber-300">
                    {getRepCohortBadge(currentRep, platform.cohorts)}
                  </span>
                  {currentRep.isFacultyAssistant && !currentRep.isSuperAdmin ? (
                    <span className="rounded-md bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      Asst Faculty Rep
                    </span>
                  ) : null}
                  <UserCog className="h-3.5 w-3.5 text-slate-400 transition group-hover:text-amber-500" />
                </div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {currentRep.title ||
                    (currentRep.role === "lead_rep" ? "Lead Class Rep" : "Assistant Rep")}{" "}
                  · {currentRep.email}
                </div>
              </div>
            </button>

            <div className="flex items-center gap-2">
              {subscriberCount !== null ? (
                <button
                  type="button"
                  onClick={() => setInsightsOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                    insightsOpen
                      ? "border-slate-900 bg-slate-900 text-amber-400 dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950"
                      : "border-emerald-200/80 bg-emerald-50/80 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                  }`}
                  title="Toggle Live Rep Insights"
                >
                  {insightsOpen ? (
                    <BarChart3 className="h-3.5 w-3.5" />
                  ) : (
                    <BellRing className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {subscriberCount} {subscriberCount === 1 ? "device" : "devices"}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                      insightsOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
              ) : null}

              {currentRep.isSuperAdmin ? (
                <Link
                  href="/hq"
                  className="inline-flex items-center gap-1 rounded-xl border border-amber-300/80 bg-amber-50/90 px-2.5 py-1.5 font-mono text-[11px] font-bold text-amber-900 transition hover:bg-amber-100 active:scale-95 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300"
                  title="Founder Control Panel"
                >
                  HQ
                </Link>
              ) : null}

              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/[0.06]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>

          {currentRep.isSuperAdmin && platform.cohorts.length > 1 ? (
            <div className="cs-surface flex flex-wrap items-center justify-between gap-2.5 rounded-2xl px-4 py-2.5">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Managing Department View:{" "}
                <strong className="text-slate-950 dark:text-white">
                  {effectiveCohort.label}
                </strong>
              </div>
              <div className="w-full sm:w-56">
                <CustomSelect
                  value={effectiveCohort.id}
                  onChange={handleSuperAdminSwitchCohort}
                  options={cohortSelectOptions}
                  placeholder="Switch department cohort"
                />
              </div>
            </div>
          ) : null}

          {insightsOpen && analytics ? (
            <RepInsightsStrip
              analytics={analytics}
              courses={data.courses}
              tasks={data.tasks}
              resources={data.resources}
            />
          ) : null}

          <div
            className={`cs-surface no-scrollbar flex gap-1 overflow-x-auto rounded-2xl p-1.5 sm:grid ${
              repTabs.length === 5 ? "sm:grid-cols-5" : "sm:grid-cols-6"
            }`}
          >
            {repTabs.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`relative inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px] font-semibold transition active:scale-[0.97] sm:px-2 ${
                    isActive
                      ? "bg-slate-900 text-white shadow-xs dark:bg-amber-400 dark:text-slate-950"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                  {item.badge > 0 ? (
                    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div key={activeTab} className="animate-page-enter">
            {activeTab === "live" ? (
              <QuickUpdatePanel
                getIdToken={getIdToken}
                courses={data.courses}
                venues={data.venues}
                slots={data.slots}
                overrides={data.overrides}
                impromptu={data.impromptu}
                targetCohortId={currentRep.isSuperAdmin ? effectiveCohort.id : undefined}
                onPublished={handlePublished}
              />
            ) : null}

            {activeTab === "tasks" ? (
              <TaskManager
                getIdToken={getIdToken}
                courses={data.courses}
                tasks={data.tasks}
                targetCohortId={currentRep.isSuperAdmin ? effectiveCohort.id : undefined}
                onPublished={handlePublished}
              />
            ) : null}

            {activeTab === "library" ? (
              <ResourceManager
                getIdToken={getIdToken}
                courses={data.courses}
                resources={data.resources}
                targetCohortId={currentRep.isSuperAdmin ? effectiveCohort.id : undefined}
                onPublished={handlePublished}
              />
            ) : null}

            {activeTab === "notices" ? (
              <AnnouncementManager
                getIdToken={getIdToken}
                courses={data.courses}
                alerts={repVisibleAlerts}
                cohortId={effectiveCohort.id}
                cohortLabel={effectiveCohort.shortLabel}
                facultyId={effectiveCohort.facultyId}
                cohorts={platform.cohorts}
                currentRepUid={currentRep.uid}
                isSuperAdmin={Boolean(currentRep.isSuperAdmin)}
                isFacultyAssistant={Boolean(currentRep.isFacultyAssistant)}
                onPublished={handlePublished}
              />
            ) : null}

            {activeTab === "opendesk" && perms.canManageOpenDesk ? (
              <OpenDeskInbox
                key={effectiveCohort.id}
                getIdToken={getIdToken}
                cohortId={currentRep.isSuperAdmin ? effectiveCohort.id : undefined}
                onPublished={handlePublished}
                onCountChange={setPendingDeskCount}
              />
            ) : null}

            {activeTab === "setup" ? (
              <div className="space-y-4">
                {perms.canManageSetup ? (
                  <div className="no-scrollbar flex justify-start gap-1.5 overflow-x-auto pb-0.5 sm:justify-center">
                    {(
                      [
                        { id: "timetable", label: "Timetable & Courses" },
                        { id: "venues", label: "Campus Venues" },
                        { id: "team", label: "Profile & Team" },
                      ] as const
                    ).map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setSetupSubTab(sub.id)}
                        className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold transition active:scale-95 ${
                          activeSetupSubTab === sub.id
                            ? "bg-slate-900 text-white shadow-xs dark:bg-amber-400 dark:text-slate-950"
                            : "border border-slate-200/80 bg-white text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300 dark:hover:bg-white/[0.07]"
                        }`}
                      >
                        {sub.label}
                      </button>
                    ))}
                  </div>
                ) : null}

                <div key={activeSetupSubTab} className="animate-page-enter">
                  {activeSetupSubTab === "timetable" && perms.canManageSetup ? (
                    <TimetableManager
                      courses={data.courses}
                      venues={data.venues}
                      slots={data.slots}
                      activeCohort={effectiveCohort}
                      isSuperAdmin={Boolean(currentRep.isSuperAdmin)}
                      allowSharedSetupEdits={platform.config.allowSharedSetupEdits}
                    />
                  ) : null}
                  {activeSetupSubTab === "venues" && perms.canManageSetup ? (
                    <VenueManager venues={data.venues} />
                  ) : null}
                  {activeSetupSubTab === "team" ? (
                    <TeamManager
                      key={`${currentRep.uid}-${effectiveCohort.id}-${currentRep.updatedAt || ""}`}
                      currentRep={currentRep}
                      reps={reps}
                      getIdToken={getIdToken}
                      onRefresh={() =>
                        loadRepProfile(
                          authUser,
                          currentRep.isSuperAdmin ? effectiveCohort.id : undefined
                        )
                      }
                    />
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      <WhatsAppShareModal
        open={shareModal.open}
        pushSentCount={shareModal.pushSentCount}
        pushWarning={shareModal.pushWarning}
        whatsappText={shareModal.whatsappText}
        onClose={() => setShareModal((prev) => ({ ...prev, open: false }))}
      />
    </AppShell>
  );
}
