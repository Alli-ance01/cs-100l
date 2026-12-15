"use client";

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import { BellRing, Loader2, Lock, LogOut, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { FirebaseSetupBanner } from "@/components/FirebaseSetupBanner";
import { AnnouncementManager } from "@/components/rep/AnnouncementManager";
import { OpenDeskInbox } from "@/components/rep/OpenDeskInbox";
import { QuickUpdatePanel } from "@/components/rep/QuickUpdatePanel";
import { TaskManager } from "@/components/rep/TaskManager";
import { TeamManager } from "@/components/rep/TeamManager";
import { TimetableManager } from "@/components/rep/TimetableManager";
import { VenueManager } from "@/components/rep/VenueManager";
import { WhatsAppShareModal } from "@/components/rep/WhatsAppShareModal";
import { useToast } from "@/components/ToastProvider";
import { SkeletonList } from "@/components/ui/SkeletonList";
import { useTimetableData } from "@/hooks/useTimetableData";
import { useUnreadAlerts } from "@/hooks/useUnreadAlerts";
import { getFriendlyErrorMessage } from "@/lib/errors";
import { getFirebaseClient } from "@/lib/firebase-client";
import type { RepProfile } from "@/lib/types";

type RepTab = "live" | "tasks" | "notices" | "opendesk" | "setup";
type SetupSubTab = "timetable" | "venues" | "team";

export default function RepConsolePage() {
  const data = useTimetableData();
  const toast = useToast();
  const { unreadCount } = useUnreadAlerts(data.alerts);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(() => Boolean(getFirebaseClient()));
  const [currentRep, setCurrentRep] = useState<RepProfile | null>(null);
  const [reps, setReps] = useState<RepProfile[]>([]);
  const [subscriberCount, setSubscriberCount] = useState<number | null>(null);
  const [pendingDeskCount, setPendingDeskCount] = useState<number>(0);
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

  const loadRepProfile = useCallback(async (user: User) => {
    setAuthError("");
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/reps", {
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
    if (authUser) void loadRepProfile(authUser);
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
        <SkeletonList count={2} />
      ) : !authUser || !currentRep ? (
        <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-amber-400">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-slate-900">
                Course Rep Console
              </h1>
              <p className="text-xs text-slate-500">
                Sign in to post virtual links, tasks, announcements, and manage OpenDesk.
              </p>
            </div>
          </div>

          <form onSubmit={handleSignIn} className="mt-5 space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700">Email</label>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rep@example.com"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">Password</label>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                required
              />
            </div>

            {authError ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                {authError}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={signingIn}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {signingIn ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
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
              className="mt-3 w-full text-center text-xs font-semibold text-slate-500 underline"
            >
              Sign out ({authUser.email})
            </button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-amber-400">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-extrabold text-slate-900">
                  {currentRep.name}
                </div>
                <div className="text-xs font-medium text-slate-500">
                  {currentRep.role === "lead_rep" ? "Lead Class Rep" : "Assistant Rep"} ·{" "}
                  {currentRep.email}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {subscriberCount !== null ? (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800">
                  <BellRing className="h-3.5 w-3.5" />
                  {subscriberCount} {subscriberCount === 1 ? "device" : "devices"}
                </span>
              ) : null}

              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-1 rounded-2xl border border-slate-200 bg-white p-1.5">
            {(
              [
                { id: "live", label: "Live" },
                { id: "tasks", label: "Tasks" },
                { id: "notices", label: "Notices" },
                { id: "opendesk", label: "OpenDesk", badge: pendingDeskCount },
                { id: "setup", label: "Setup" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative rounded-xl py-2 text-xs font-extrabold transition ${
                  tab === item.id
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {item.label}
                {"badge" in item && item.badge > 0 ? (
                  <span className="ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            ))}
          </div>

          {tab === "live" ? (
            <QuickUpdatePanel
              getIdToken={getIdToken}
              courses={data.courses}
              venues={data.venues}
              slots={data.slots}
              overrides={data.overrides}
              impromptu={data.impromptu}
              onPublished={handlePublished}
            />
          ) : null}

          {tab === "tasks" ? (
            <TaskManager
              getIdToken={getIdToken}
              courses={data.courses}
              tasks={data.tasks}
              onPublished={handlePublished}
            />
          ) : null}

          {tab === "notices" ? (
            <AnnouncementManager
              getIdToken={getIdToken}
              courses={data.courses}
              alerts={data.alerts}
              onPublished={handlePublished}
            />
          ) : null}

          {tab === "opendesk" ? (
            <OpenDeskInbox
              getIdToken={getIdToken}
              onPublished={handlePublished}
              onCountChange={setPendingDeskCount}
            />
          ) : null}

          {tab === "setup" ? (
            <div className="space-y-4">
              <div className="flex gap-1.5">
                {(
                  [
                    { id: "timetable", label: "Base Timetable & Courses" },
                    { id: "venues", label: "Campus Venues" },
                    { id: "team", label: "Course Reps" },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setSetupSubTab(sub.id)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      setupSubTab === sub.id
                        ? "bg-slate-900 text-white"
                        : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              {setupSubTab === "timetable" ? (
                <TimetableManager
                  courses={data.courses}
                  venues={data.venues}
                  slots={data.slots}
                />
              ) : null}
              {setupSubTab === "venues" ? <VenueManager venues={data.venues} /> : null}
              {setupSubTab === "team" ? (
                <TeamManager
                  currentRep={currentRep}
                  reps={reps}
                  getIdToken={getIdToken}
                  onRefresh={() => loadRepProfile(authUser)}
                />
              ) : null}
            </div>
          ) : null}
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
