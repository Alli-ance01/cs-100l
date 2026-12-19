"use client";

import {
  BookOpen,
  Check,
  CheckSquare,
  Clock,
  ExternalLink,
  ListTodo,
  Pin,
  Plus,
  Share2,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { FirebaseSetupBanner } from "@/components/FirebaseSetupBanner";
import { useToast } from "@/components/ToastProvider";
import { CustomDatePicker } from "@/components/ui/CustomDatePicker";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { SkeletonList } from "@/components/ui/SkeletonList";
import { Toggle } from "@/components/ui/Toggle";
import { useCourseFilter } from "@/hooks/useCourseFilter";
import { usePersonalTasks } from "@/hooks/usePersonalTasks";
import { useTimetableData } from "@/hooks/useTimetableData";
import { useUnreadAlerts } from "@/hooks/useUnreadAlerts";
import {
  formatHumanDate,
  formatTime12h,
  getTaskDueState,
} from "@/lib/time";
import type { CourseTask, TaskKind } from "@/lib/types";
import { buildWhatsAppShareUrl } from "@/lib/whatsapp";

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
  const {
    doneIds,
    doneSet,
    personalTodos,
    openPersonalCount,
    toggleClassTaskDone,
    addPersonalTodo,
    togglePersonalTodo,
    removePersonalTodo,
  } = usePersonalTasks();

  const [personalTitle, setPersonalTitle] = useState("");
  const [personalCourse, setPersonalCourse] = useState("");
  const [personalDueDate, setPersonalDueDate] = useState("");
  const [addingPersonal, setAddingPersonal] = useState(false);

  const courseTagOptions = useMemo(
    () => [
      { value: "", label: "General / Personal" },
      ...data.courses.map((c) => ({ value: c.code, label: c.code, sublabel: c.title })),
    ],
    [data.courses]
  );

  const toggleDone = (id: string, title: string) => {
    const nowDone = toggleClassTaskDone(id);
    if (nowDone) {
      toast.success(`Completed "${title}"!`);
    } else {
      toast.info(`Marked "${title}" as active.`);
    }
  };

  const handleAddPersonal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!personalTitle.trim()) return;
    addPersonalTodo({
      title: personalTitle,
      courseCode: personalCourse || undefined,
      dueDate: personalDueDate || undefined,
    });
    setPersonalTitle("");
    setPersonalDueDate("");
    setAddingPersonal(false);
    toast.success("Personal task added on this device!");
  };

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
    return (
      data.tasks.filter((t) => {
        if (doneSet.has(t.id)) return false;
        const due = getTaskDueState(t.dueDate, t.dueTime);
        return !due.overdue;
      }).length + openPersonalCount
    );
  }, [data.tasks, doneSet, openPersonalCount]);

  const completedClassCount = useMemo(
    () => visibleTasks.filter((t) => doneSet.has(t.id)).length,
    [visibleTasks, doneSet]
  );

  const visiblePersonalTodos = useMemo(
    () =>
      (showCompleted
        ? personalTodos
        : personalTodos.filter((t) => !t.done)
      )
        .slice()
        .sort((a, b) => Number(a.done) - Number(b.done)),
    [personalTodos, showCompleted]
  );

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
            <h1 className="text-xl font-bold tracking-[-0.025em] text-slate-900 dark:text-white">
              Tasks, Assignments &amp; LMS
            </h1>
            <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">
              LMS discussions, quizzes, and coursework posted by your Course Reps. Check
              items off as you finish them.
            </p>
          </div>

          <div className="cs-surface flex items-center gap-2 rounded-xl px-3 py-1.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Show Done ({doneIds.length})
            </span>
            <Toggle size="sm" checked={showCompleted} onChange={setShowCompleted} />
          </div>
        </div>

        {/* Progress Strip */}
        {visibleTasks.length > 0 ? (
          <div className="cs-surface flex items-center justify-between gap-3 rounded-2xl px-4 py-2.5">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Your Progress:{" "}
              <strong className="text-slate-950 dark:text-white">
                {completedClassCount} of {visibleTasks.length}
              </strong>{" "}
              class tasks done
            </div>
            <div className="flex items-center gap-2">
              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{
                    width: `${Math.round((completedClassCount / visibleTasks.length) * 100)}%`,
                  }}
                />
              </div>
              <span className="font-mono text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                {Math.round((completedClassCount / visibleTasks.length) * 100)}%
              </span>
            </div>
          </div>
        ) : null}

        {/* Private Personal To-Do List (stored locally on this device) */}
        <section className="cs-surface overflow-hidden rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-white/[0.06]">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-400/20 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300">
                <ListTodo className="h-3.5 w-3.5" />
              </span>
              <div>
                <h2 className="text-xs font-bold text-slate-900 dark:text-white">
                  My Personal To-Dos
                  {openPersonalCount > 0 ? (
                    <span className="ml-1.5 rounded-full bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-400 dark:bg-amber-400/20 dark:text-amber-300">
                      {openPersonalCount}
                    </span>
                  ) : null}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Private checklist saved only on your device.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setAddingPersonal((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-slate-800 active:scale-95 dark:bg-amber-400 dark:text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" />
              {addingPersonal ? "Close" : "Add Task"}
            </button>
          </div>

          {addingPersonal ? (
            <form
              onSubmit={handleAddPersonal}
              className="space-y-2.5 border-b border-slate-100 bg-slate-50/70 p-4 dark:border-white/[0.06] dark:bg-white/[0.02]"
            >
              <input
                type="text"
                required
                value={personalTitle}
                onChange={(e) => setPersonalTitle(e.target.value)}
                placeholder="e.g. Revise MTH 101 Binomial Theorem slides"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-amber-400"
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <CustomSelect
                  value={personalCourse}
                  onChange={setPersonalCourse}
                  options={courseTagOptions}
                  placeholder="Course tag (optional)"
                />
                <CustomDatePicker
                  value={personalDueDate}
                  onChange={setPersonalDueDate}
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white dark:bg-amber-400 dark:text-slate-950"
              >
                <Plus className="h-3.5 w-3.5" />
                Save Personal Task
              </button>
            </form>
          ) : null}

          {visiblePersonalTodos.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {visiblePersonalTodos.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-2.5 px-4 py-2.5 ${
                    item.done ? "opacity-60" : ""
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        const nowDone = togglePersonalTodo(item.id);
                        toast.info(nowDone ? "Personal task completed!" : "Marked active.");
                      }}
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition ${
                        item.done
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-slate-300 bg-white hover:border-slate-900 dark:border-slate-600 dark:bg-slate-950 dark:hover:border-amber-400"
                      }`}
                      aria-label={item.done ? "Mark incomplete" : "Mark complete"}
                    >
                      {item.done ? <Check className="h-3 w-3 stroke-[3]" /> : null}
                    </button>
                    <div className="min-w-0">
                      <div
                        className={`truncate text-xs font-bold ${
                          item.done
                            ? "text-slate-500 line-through dark:text-slate-400"
                            : "text-slate-900 dark:text-white"
                        }`}
                      >
                        {item.title}
                      </div>
                      {item.courseCode || item.dueDate ? (
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-slate-500 dark:text-slate-400">
                          {item.courseCode ? (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-bold text-slate-700 dark:bg-white/10 dark:text-slate-300">
                              {item.courseCode}
                            </span>
                          ) : null}
                          {item.dueDate ? (
                            <span>Due {formatHumanDate(item.dueDate)}</span>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removePersonalTodo(item.id)}
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                    aria-label="Delete personal task"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : !addingPersonal ? (
            <div className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
              {personalTodos.length > 0
                ? "All personal tasks checked off! Toggle Show Done above to review them."
                : "Tap + Add Task to jot down your own reading goals or personal reminders."}
            </div>
          ) : null}
        </section>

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
                  className={`cs-surface rounded-2xl p-4 sm:p-5 transition-all duration-200 ${
                    isDone
                      ? "opacity-65"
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
