"use client";

import {
  BookOpen,
  Check,
  CheckSquare,
  Clock,
  ExternalLink,
  Pin,
  Share2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { FirebaseSetupBanner } from "@/components/FirebaseSetupBanner";
import { useToast } from "@/components/ToastProvider";
import { SkeletonList } from "@/components/ui/SkeletonList";
import { Toggle } from "@/components/ui/Toggle";
import { useCourseFilter } from "@/hooks/useCourseFilter";
import { useTimetableData } from "@/hooks/useTimetableData";
import { useUnreadAlerts } from "@/hooks/useUnreadAlerts";
import {
  formatHumanDate,
  formatTime12h,
  getTaskDueState,
} from "@/lib/time";
import type { CourseTask, TaskKind } from "@/lib/types";
import { buildWhatsAppShareUrl } from "@/lib/whatsapp";

const DONE_TASKS_KEY = "cs100l_done_tasks_v1";

const KIND_META: Record<TaskKind, { label: string; pill: string }> = {
  assignment: {
    label: "Assignment",
    pill: "bg-amber-100 text-amber-950 dark:bg-amber-400/20 dark:text-amber-300",
  },
  lms_discussion: {
    label: "LMS Discussion",
    pill: "bg-sky-100 text-sky-950 dark:bg-sky-500/20 dark:text-sky-300",
  },
  activity: {
    label: "Activity",
    pill: "bg-emerald-100 text-emerald-950 dark:bg-emerald-500/20 dark:text-emerald-300",
  },
  quiz: {
    label: "Quiz / Test",
    pill: "bg-violet-100 text-violet-950 dark:bg-violet-500/20 dark:text-violet-300",
  },
};

export default function TasksPage() {
  const data = useTimetableData();
  const toast = useToast();
  const { selectedCourseIds } = useCourseFilter();
  const { unreadCount } = useUnreadAlerts(data.alerts);

  const [filterKind, setFilterKind] = useState<"all" | TaskKind>("all");
  const [showCompleted, setShowCompleted] = useState(false);
  const [doneIds, setDoneIds] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const raw = window.localStorage.getItem(DONE_TASKS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setDoneIds(parsed);
        }
      } catch {
        // Ignore storage error
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const toggleDone = (id: string, title: string) => {
    const wasDone = doneIds.includes(id);
    setDoneIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        window.localStorage.setItem(DONE_TASKS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
    if (wasDone) {
      toast.info(`Marked "${title}" as active.`);
    } else {
      toast.success(`Completed "${title}"!`);
    }
  };

  const doneSet = useMemo(() => new Set(doneIds), [doneIds]);

  const visibleTasks = useMemo(() => {
    let list = data.tasks;
    if (selectedCourseIds !== null) {
      const allowed = new Set(selectedCourseIds);
      list = list.filter((t) => allowed.has(t.courseId));
    }
    if (filterKind !== "all") {
      list = list.filter((t) => t.kind === filterKind);
    }
    return list.slice().sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      const aDone = doneSet.has(a.id);
      const bDone = doneSet.has(b.id);
      if (aDone !== bDone) return aDone ? 1 : -1;
      return `${a.dueDate}T${a.dueTime}`.localeCompare(`${b.dueDate}T${b.dueTime}`);
    });
  }, [data.tasks, selectedCourseIds, filterKind, doneSet]);

  const upcomingCount = useMemo(() => {
    return data.tasks.filter((t) => {
      if (doneSet.has(t.id)) return false;
      const due = getTaskDueState(t.dueDate, t.dueTime);
      return !due.overdue;
    }).length;
  }, [data.tasks, doneSet]);

  const activeList = useMemo(
    () => (showCompleted ? visibleTasks : visibleTasks.filter((t) => !doneSet.has(t.id))),
    [visibleTasks, showCompleted, doneSet]
  );

  if (!data.configured) {
    return (
      <AppShell isOnline={data.isOnline}>
        <FirebaseSetupBanner />
      </AppShell>
    );
  }

  const shareTask = (task: CourseTask) => {
    const duePretty = `${formatHumanDate(task.dueDate)} · ${formatTime12h(task.dueTime)} WAT`;
    const text = [
      `📝 *${KIND_META[task.kind].label.toUpperCase()} — ${task.courseCode}*`,
      `*${task.title}*`,
      `Deadline: ${duePretty}`,
      task.instructions,
      ...(task.linkUrl ? [`Link: ${task.linkUrl}`] : []),
    ].join("\n");
    return buildWhatsAppShareUrl(text);
  };

  return (
    <AppShell
      isOnline={data.isOnline}
      unreadAlertCount={unreadCount}
      upcomingTaskCount={upcomingCount}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
              Tasks, Assignments &amp; LMS
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              LMS discussions, quizzes, and coursework posted by your Course Reps. Check
              items off as you finish them.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Show Done ({doneIds.length})
            </span>
            <Toggle size="sm" checked={showCompleted} onChange={setShowCompleted} />
          </div>
        </div>

        {/* Kind Filters */}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
          {(
            [
              { id: "all", label: "All Tasks" },
              { id: "assignment", label: "Assignments" },
              { id: "lms_discussion", label: "LMS Discussions" },
              { id: "activity", label: "Activities" },
              { id: "quiz", label: "Quizzes" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilterKind(item.id)}
              className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                filterKind === item.id
                  ? "bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {data.loading ? (
          <SkeletonList count={3} />
        ) : activeList.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
            <CheckSquare className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-700" />
            <p className="mt-2 text-sm font-bold text-slate-700 dark:text-slate-200">
              {visibleTasks.length > 0
                ? "You checked off all active tasks!"
                : "No assignments or LMS activities posted yet."}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              New assignments, LMS forum threads, and quizzes from your reps appear here
              in real time.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {activeList.map((task) => {
              const isDone = doneSet.has(task.id);
              const due = getTaskDueState(task.dueDate, task.dueTime);
              const meta = KIND_META[task.kind];

              return (
                <article
                  key={task.id}
                  className={`rounded-2xl border bg-white p-4 shadow-xs transition dark:bg-slate-900 ${
                    isDone
                      ? "border-slate-200 opacity-65 dark:border-slate-800"
                      : task.pinned
                      ? "border-amber-400 border-2"
                      : due.urgent
                      ? "border-rose-300 border-2 dark:border-rose-500/70"
                      : "border-slate-200 dark:border-slate-800"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => toggleDone(task.id, task.title)}
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition ${
                        isDone
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-slate-300 bg-white hover:border-slate-900 dark:border-slate-600 dark:bg-slate-950 dark:hover:border-amber-400"
                      }`}
                      aria-label={isDone ? "Mark task incomplete" : "Mark task done"}
                    >
                      {isDone ? <Check className="h-4 w-4 stroke-[3]" /> : null}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-extrabold text-amber-400 dark:bg-slate-800">
                            {task.courseCode}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${meta.pill}`}
                          >
                            {meta.label}
                          </span>
                          {task.pinned ? (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-400/20 dark:text-amber-300">
                              <Pin className="h-2.5 w-2.5" /> Pinned
                            </span>
                          ) : null}
                        </div>

                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                            isDone
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                              : due.overdue
                              ? "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                              : due.urgent
                              ? "bg-rose-600 text-white"
                              : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          <Clock className="h-3 w-3" />
                          {isDone ? "Completed" : due.label}
                        </span>
                      </div>

                      <h2
                        className={`mt-2 text-base font-extrabold leading-snug ${
                          isDone
                            ? "text-slate-400 line-through dark:text-slate-600"
                            : "text-slate-900 dark:text-white"
                        }`}
                      >
                        {task.title}
                      </h2>

                      <p className="mt-1 whitespace-pre-line text-sm text-slate-600 dark:text-slate-300">
                        {task.instructions}
                      </p>

                      <div className="mt-2 font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Deadline: {formatHumanDate(task.dueDate)} ·{" "}
                        {formatTime12h(task.dueTime)} WAT
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Posted by{" "}
                          <strong className="text-slate-700 dark:text-slate-200">
                            {task.createdByName}
                          </strong>
                        </span>

                        <div className="flex items-center gap-2">
                          {task.linkUrl ? (
                            <a
                              href={task.linkUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
                            >
                              <BookOpen className="h-3.5 w-3.5 text-amber-400 dark:text-slate-950" />
                              {task.linkLabel || "Open Portal"}
                              <ExternalLink className="h-3 w-3 opacity-75" />
                            </a>
                          ) : null}

                          <a
                            href={shareTask(task)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                          >
                            <Share2 className="h-3 w-3" />
                            Share
                          </a>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
