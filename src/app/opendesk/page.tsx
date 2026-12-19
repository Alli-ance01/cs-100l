"use client";

import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  Lock,
  MessageSquareHeart,
  RefreshCw,
  Send,
  Shield,
  ThumbsUp,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { FirebaseSetupBanner } from "@/components/FirebaseSetupBanner";
import { usePlatform } from "@/components/PlatformProvider";
import { RepContactsCard } from "@/components/RepContactsCard";
import { useToast } from "@/components/ToastProvider";
import { SkeletonList } from "@/components/ui/SkeletonList";
import { Toggle } from "@/components/ui/Toggle";
import { usePersonalTasks } from "@/hooks/usePersonalTasks";
import { useTimetableData } from "@/hooks/useTimetableData";
import { useUnreadAlerts } from "@/hooks/useUnreadAlerts";
import { getFriendlyErrorMessage } from "@/lib/errors";
import { formatRelativeTime, getTaskDueState } from "@/lib/time";
import type { OpenDeskCategory, OpenDeskStatus } from "@/lib/types";

const MY_CODES_KEY = "cs100l_opendesk_codes_v1";
const UPVOTED_KEY = "cs100l_opendesk_upvoted_v1";

const CATEGORY_META: Record<OpenDeskCategory, { label: string; badge: string }> = {
  academics: {
    label: "Academics",
    badge: "bg-indigo-100 text-indigo-900 dark:bg-indigo-500/20 dark:text-indigo-300",
  },
  lms_portal: {
    label: "LMS / Portal",
    badge: "bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-300",
  },
  welfare: {
    label: "Welfare",
    badge: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-300",
  },
  suggestion: {
    label: "Suggestion",
    badge: "bg-amber-100 text-amber-950 dark:bg-amber-400/20 dark:text-amber-300",
  },
  urgent: { label: "Urgent", badge: "bg-rose-600 text-white" },
};

const STATUS_META: Record<OpenDeskStatus, { label: string; style: string }> = {
  new: {
    label: "Received",
    style: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
  in_review: {
    label: "In Review",
    style: "bg-amber-100 text-amber-900 dark:bg-amber-400/20 dark:text-amber-300",
  },
  replied: {
    label: "Answered",
    style: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-300",
  },
  resolved: {
    label: "Resolved",
    style: "bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950",
  },
};

interface PrivateSubmissionView {
  id: string;
  trackingCode: string;
  category: OpenDeskCategory;
  subject: string;
  message: string;
  status: OpenDeskStatus;
  isPublic: boolean;
  repReply?: string;
  repliedByName?: string;
  repliedAt?: string;
  createdAt: string;
}

export default function OpenDeskPage() {
  const data = useTimetableData();
  const { activeCohort } = usePlatform();
  const { doneSet, openPersonalCount } = usePersonalTasks();
  const toast = useToast();
  const { unreadCount } = useUnreadAlerts(data.alerts);

  const [tab, setTab] = useState<"board" | "submit" | "mine">("board");
  const [boardCategory, setBoardCategory] = useState<"all" | OpenDeskCategory>("all");

  // Submit form state
  const [category, setCategory] = useState<OpenDeskCategory>("academics");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [senderName, setSenderName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [justSubmittedCode, setJustSubmittedCode] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);

  // Private tracking state
  const [savedCodes, setSavedCodes] = useState<string[]>([]);
  const [manualCode, setManualCode] = useState("");
  const [myItems, setMyItems] = useState<PrivateSubmissionView[]>([]);
  const [loadingMine, setLoadingMine] = useState(false);
  const [upvotedIds, setUpvotedIds] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const rawCodes = window.localStorage.getItem(MY_CODES_KEY);
        if (rawCodes) {
          const parsed = JSON.parse(rawCodes);
          if (Array.isArray(parsed)) setSavedCodes(parsed);
        }
        const rawUp = window.localStorage.getItem(UPVOTED_KEY);
        if (rawUp) {
          const parsed = JSON.parse(rawUp);
          if (Array.isArray(parsed)) setUpvotedIds(parsed);
        }
      } catch {
        // Ignore storage errors
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const fetchMySubmissions = useCallback(async (codes: string[]) => {
    if (codes.length === 0) {
      setMyItems([]);
      return;
    }
    setLoadingMine(true);
    try {
      const res = await fetch("/api/opendesk/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trackingCodes: codes }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (res.ok && Array.isArray(json.items)) {
        setMyItems(json.items);
      }
    } finally {
      setLoadingMine(false);
    }
  }, []);

  useEffect(() => {
    if (tab !== "mine" || savedCodes.length === 0) return;
    let cancelled = false;
    fetch("/api/opendesk/lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trackingCodes: savedCodes }),
    })
      .then((res) => res.text().then((raw) => ({ ok: res.ok, raw })))
      .then(({ ok, raw }) => {
        if (cancelled || !ok) return;
        const json = raw ? JSON.parse(raw) : {};
        if (Array.isArray(json.items)) setMyItems(json.items);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [tab, savedCodes]);

  const saveCodeLocally = (code: string) => {
    const upper = code.trim().toUpperCase();
    if (!upper) return;
    setSavedCodes((prev) => {
      const next = prev.includes(upper) ? prev : [upper, ...prev].slice(0, 15);
      try {
        window.localStorage.setItem(MY_CODES_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/opendesk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cohortId: activeCohort.id,
          category,
          subject: subject.trim(),
          message: message.trim(),
          isAnonymous,
          senderName: !isAnonymous ? senderName.trim() : undefined,
        }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) {
        throw new Error(json.error || "Could not send message.");
      }

      const code = json.submission?.trackingCode as string;
      if (code) {
        saveCodeLocally(code);
        setJustSubmittedCode(code);
      }
      setSubject("");
      setMessage("");
      setSenderName("");
      toast.success("Submitted privately to your Course Reps!");
    } catch (err) {
      const msg = getFriendlyErrorMessage(err, "Failed to submit feedback.");
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = manualCode.trim().toUpperCase();
    if (!code) return;
    saveCodeLocally(code);
    setManualCode("");
    const merged = savedCodes.includes(code) ? savedCodes : [code, ...savedCodes];
    await fetchMySubmissions(merged);
    toast.info(`Checking status for ${code}...`);
  };

  const handleUpvote = async (id: string) => {
    if (upvotedIds.includes(id)) return;
    const next = [...upvotedIds, id];
    setUpvotedIds(next);
    try {
      window.localStorage.setItem(UPVOTED_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
    toast.success("Upvoted!");
    await fetch("/api/opendesk/upvote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() => undefined);
  };

  const upcomingTaskCount = useMemo(
    () =>
      data.tasks.filter(
        (t) => !doneSet.has(t.id) && !getTaskDueState(t.dueDate, t.dueTime).overdue
      ).length + openPersonalCount,
    [data.tasks, doneSet, openPersonalCount]
  );

  const filteredBoard = useMemo(() => {
    if (boardCategory === "all") return data.openDeskPublic;
    return data.openDeskPublic.filter((i) => i.category === boardCategory);
  }, [data.openDeskPublic, boardCategory]);

  if (!data.configured) {
    return (
      <AppShell isOnline={data.isOnline}>
        <FirebaseSetupBanner />
      </AppShell>
    );
  }

  return (
    <AppShell
      isOnline={data.isOnline}
      unreadAlertCount={unreadCount}
      upcomingTaskCount={upcomingTaskCount}
    >
      <div className="space-y-4">
        {/* Hero Card */}
        <section className="relative overflow-hidden rounded-2xl border border-slate-800/90 bg-gradient-to-br from-[#0F1528] via-[#0A0F1D] to-[#13182E] p-5 text-white shadow-[0_12px_36px_-14px_rgba(9,13,22,0.55)] ring-1 ring-inset ring-white/[0.06]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-indigo-500/20 blur-3xl"
          />
          <div className="relative flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/95 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-slate-950">
                <MessageSquareHeart className="h-3.5 w-3.5" />
                OpenDesk · CSDesk 2K31
              </div>
              <h1 className="mt-2.5 text-xl font-bold tracking-[-0.025em]">
                Speak Freely. Get Official Answers.
              </h1>
              <p className="mt-1.5 text-[13px] leading-relaxed text-slate-300">
                Submit anonymous feedback, LMS issues, complaints, or suggestions directly
                to your Course Rep &amp; Assistant. Everything starts{" "}
                <strong className="font-semibold text-white">100% private</strong> —
                helpful Q&amp;As are published anonymously below.
              </p>
            </div>
          </div>

          <div className="relative mt-4 grid grid-cols-3 gap-1.5 rounded-xl bg-white/[0.08] p-1">
            {(
              [
                { id: "board", label: `Board (${data.openDeskPublic.length})` },
                { id: "submit", label: "+ Submit" },
                { id: "mine", label: `Replies (${savedCodes.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-lg py-2 text-xs font-semibold transition active:scale-[0.98] ${
                  tab === t.id
                    ? "bg-white text-slate-950 shadow-xs dark:bg-amber-400"
                    : "text-slate-200 hover:bg-white/10"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </section>

        <RepContactsCard />

        <div key={tab} className="animate-page-enter">
        {/* TAB 1: PUBLIC ANSWERED BOARD */}
        {tab === "board" ? (
          <div className="space-y-3">
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setBoardCategory("all")}
                className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  boardCategory === "all"
                    ? "bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                All
              </button>
              {(Object.keys(CATEGORY_META) as OpenDeskCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setBoardCategory(cat)}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    boardCategory === cat
                      ? "bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  {CATEGORY_META[cat].label}
                </button>
              ))}
            </div>

            {data.loading ? (
              <SkeletonList count={3} />
            ) : filteredBoard.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
                <MessageSquareHeart className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-700" />
                <p className="mt-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                  No published OpenDesk answers yet.
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Have a concern or suggestion? Submit it privately — your reps will reply
                  and share class-wide answers here.
                </p>
                <button
                  type="button"
                  onClick={() => setTab("submit")}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
                >
                  <Send className="h-3.5 w-3.5 text-amber-400 dark:text-slate-950" />
                  Submit Anonymous Feedback
                </button>
              </div>
            ) : (
              filteredBoard.map((item) => {
                const cat = CATEGORY_META[item.category] || CATEGORY_META.suggestion;
                const st = STATUS_META[item.status] || STATUS_META.replied;
                const hasUpvoted = upvotedIds.includes(item.id);

                return (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${cat.badge}`}
                        >
                          {cat.label}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${st.style}`}
                        >
                          {st.label}
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                        Anonymous · {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>

                    <h2 className="mt-2 text-base font-extrabold text-slate-900 dark:text-white">
                      {item.subject}
                    </h2>
                    <p className="mt-1 whitespace-pre-line text-sm text-slate-600 dark:text-slate-300">
                      {item.message}
                    </p>

                    {item.repReply ? (
                      <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                        <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wide text-emerald-900 dark:text-emerald-300">
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Official Rep Response
                            {item.repliedByName ? ` · ${item.repliedByName}` : ""}
                          </span>
                          {item.repliedAt ? (
                            <span className="font-medium normal-case text-emerald-700 dark:text-emerald-400">
                              {formatRelativeTime(item.repliedAt)}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1.5 whitespace-pre-line text-sm font-medium text-slate-800 dark:text-slate-100">
                          {item.repReply}
                        </p>
                      </div>
                    ) : null}

                    <div className="mt-3 flex items-center justify-end border-t border-slate-100 pt-2.5 dark:border-slate-800">
                      <button
                        type="button"
                        disabled={hasUpvoted}
                        onClick={() => handleUpvote(item.id)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                          hasUpvoted
                            ? "border-slate-900 bg-slate-900 text-white dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        }`}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                        {hasUpvoted ? "Supported" : "Same here"} · {item.upvotes || 0}
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        ) : null}

        {/* TAB 2: SUBMIT ANONYMOUS FEEDBACK */}
        {tab === "submit" ? (
          <div className="space-y-4">
            {justSubmittedCode ? (
              <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50 p-5 dark:bg-emerald-500/10">
                <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-300">
                  <CheckCircle2 className="h-5 w-5" />
                  <h2 className="text-base font-extrabold">
                    Sent Privately to Your Course Reps!
                  </h2>
                </div>
                <p className="mt-1 text-xs text-emerald-900 dark:text-emerald-200">
                  Only the Class Rep &amp; Assistant Rep can read your message. We saved
                  your private tracking code on this device so you can check their reply
                  under <strong>Replies</strong>:
                </p>

                <div className="mt-3 flex items-center justify-between rounded-xl border border-emerald-300 bg-white px-4 py-3 dark:border-emerald-500/40 dark:bg-slate-900">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-400">
                      Private Tracking Code
                    </div>
                    <div className="font-mono text-lg font-extrabold tracking-wider text-slate-900 dark:text-white">
                      {justSubmittedCode}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(justSubmittedCode).catch(() => undefined);
                      setCopiedCode(true);
                      toast.success("Tracking code copied!");
                      setTimeout(() => setCopiedCode(false), 1800);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white dark:bg-amber-400 dark:text-slate-950"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400 dark:text-slate-950" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setJustSubmittedCode("");
                      setTab("mine");
                    }}
                    className="flex-1 rounded-xl bg-emerald-700 py-2.5 text-xs font-bold text-white hover:bg-emerald-800"
                  >
                    Track My Replies
                  </button>
                  <button
                    type="button"
                    onClick={() => setJustSubmittedCode("")}
                    className="flex-1 rounded-xl border border-emerald-300 bg-white py-2.5 text-xs font-bold text-emerald-900 dark:border-emerald-500/40 dark:bg-slate-900 dark:text-emerald-300"
                  >
                    Send Another
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 dark:text-amber-400" />
                  <span>
                    Messages go <strong>privately</strong> to your Course Rep &amp;
                    Assistant first. Your name is never shown publicly even if you choose
                    to include it.
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Category
                  </label>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {(Object.keys(CATEGORY_META) as OpenDeskCategory[]).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                          category === cat
                            ? "bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950"
                            : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
                        }`}
                      >
                        {CATEGORY_META[cat].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Subject / Summary
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g. Unable to access CSC 101 LMS discussion forum"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400"
                    required
                    minLength={3}
                    maxLength={120}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Your Message
                  </label>
                  <textarea
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Explain the issue, concern, or suggestion clearly so the reps can follow up..."
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400"
                    required
                    minLength={8}
                    maxLength={1500}
                  />
                </div>

                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <Shield className="h-4 w-4 text-emerald-500" />
                      Send 100% Anonymously
                    </span>
                    <Toggle checked={isAnonymous} onChange={setIsAnonymous} size="sm" />
                  </div>

                  {!isAnonymous ? (
                    <input
                      type="text"
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="Your Name / Contact (visible to Course Reps only)"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-amber-400"
                    />
                  ) : null}
                </div>

                {submitError ? (
                  <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                    {submitError}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-sm font-extrabold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-amber-400 dark:text-slate-950" />
                      Sending Privately...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4 text-amber-400 dark:text-slate-950" />
                      Submit to OpenDesk
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        ) : null}

        {/* TAB 3: MY PRIVATE SUBMISSIONS & REPLIES */}
        {tab === "mine" ? (
          <div className="space-y-4">
            <form
              onSubmit={handleManualLookup}
              className="flex gap-2 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="relative flex-1">
                <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="Enter tracking code (e.g. OD-K4829)"
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 font-mono text-xs font-bold uppercase text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-amber-400"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
              >
                Track
              </button>
            </form>

            {savedCodes.length > 0 ? (
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  Saved on this device: {savedCodes.length}
                </span>
                <button
                  type="button"
                  onClick={() => fetchMySubmissions(savedCodes)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingMine ? "animate-spin" : ""}`} />
                  Refresh Replies
                </button>
              </div>
            ) : null}

            {loadingMine ? (
              <SkeletonList count={2} />
            ) : myItems.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
                <KeyRound className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-700" />
                <p className="mt-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                  No tracked submissions yet.
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Submit a message on OpenDesk or enter a tracking code above to view
                  private replies from your Course Reps.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {myItems.map((item) => {
                  const st = STATUS_META[item.status] || STATUS_META.new;
                  return (
                    <article
                      key={item.id}
                      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-extrabold text-slate-800 dark:bg-slate-800 dark:text-amber-300">
                            {item.trackingCode}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${st.style}`}
                          >
                            {st.label}
                          </span>
                          {item.isPublic ? (
                            <span className="rounded-md bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-900 dark:bg-sky-500/20 dark:text-sky-300">
                              Published Anonymously
                            </span>
                          ) : (
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                              Private
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </div>

                      <h3 className="mt-2 text-base font-extrabold text-slate-900 dark:text-white">
                        {item.subject}
                      </h3>
                      <p className="mt-1 whitespace-pre-line text-sm text-slate-600 dark:text-slate-300">
                        {item.message}
                      </p>

                      {item.repReply ? (
                        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
                          <div className="text-[11px] font-extrabold uppercase text-emerald-900 dark:text-emerald-300">
                            Rep Reply · {item.repliedByName || "Course Rep"}
                          </div>
                          <p className="mt-1 whitespace-pre-line text-sm font-medium text-slate-800 dark:text-slate-100">
                            {item.repReply}
                          </p>
                        </div>
                      ) : (
                        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                          Waiting for Class Rep or Assistant Rep to review and reply.
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}
        </div>
      </div>
    </AppShell>
  );
}
