"use client";

import {
  CheckSquare,
  ExternalLink,
  Loader2,
  Pencil,
  Pin,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { CustomDatePicker } from "@/components/ui/CustomDatePicker";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { CustomTimePicker } from "@/components/ui/CustomTimePicker";
import { Toggle } from "@/components/ui/Toggle";
import { getFriendlyErrorMessage } from "@/lib/errors";
import { formatHumanDate, formatTime12h, getLagosTodayISO } from "@/lib/time";
import type { Course, CourseTask, TaskKind } from "@/lib/types";

interface TaskManagerProps {
  getIdToken: () => Promise<string>;
  courses: Course[];
  tasks: CourseTask[];
  targetCohortId?: string;
  onPublished: (res: {
    pushSentCount: number;
    pushWarning?: string;
    whatsappText: string;
  }) => void;
}

const INPUT_CLS =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400";

const KIND_OPTIONS = [
  { value: "assignment", label: "Assignment" },
  { value: "lms_discussion", label: "LMS Discussion" },
  { value: "activity", label: "Class Activity" },
  { value: "quiz", label: "Quiz / Test" },
];

export function TaskManager({
  getIdToken,
  courses,
  tasks,
  targetCohortId,
  onPublished,
}: TaskManagerProps) {
  const toast = useToast();
  const [courseId, setCourseId] = useState(courses[0]?.id || "");
  const [kind, setKind] = useState<TaskKind>("assignment");
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState(() => getLagosTodayISO());
  const [dueTime, setDueTime] = useState("23:59");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [instructions, setInstructions] = useState("");
  const [pinned, setPinned] = useState(false);
  const [sendPush, setSendPush] = useState(true);
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  // Edit modal state
  const [editingTask, setEditingTask] = useState<CourseTask | null>(null);
  const [editCourseId, setEditCourseId] = useState("");
  const [editKind, setEditKind] = useState<TaskKind>("assignment");
  const [editTitle, setEditTitle] = useState("");
  const [editDueDate, setEditDueDate] = useState("");
  const [editDueTime, setEditDueTime] = useState("23:59");
  const [editInstructions, setEditInstructions] = useState("");
  const [editLinkUrl, setEditLinkUrl] = useState("");
  const [editLinkLabel, setEditLinkLabel] = useState("");
  const [editPinned, setEditPinned] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");

  useEffect(() => {
    if (!editingTask) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !savingEdit) setEditingTask(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [editingTask, savingEdit]);

  const courseOptions = useMemo(
    () => courses.map((c) => ({ value: c.id, label: c.code, sublabel: c.title })),
    [courses]
  );

  const openEditModal = (task: CourseTask) => {
    setEditingTask(task);
    setEditCourseId(task.courseId);
    setEditKind(task.kind);
    setEditTitle(task.title);
    setEditDueDate(task.dueDate);
    setEditDueTime(task.dueTime);
    setEditInstructions(task.instructions);
    setEditLinkUrl(task.linkUrl || "");
    setEditLinkLabel(task.linkLabel || "");
    setEditPinned(Boolean(task.pinned));
    setEditError("");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTask) return;
    setEditError("");
    setSavingEdit(true);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/tasks", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: editingTask.id,
          courseId: editCourseId,
          kind: editKind,
          title: editTitle.trim(),
          dueDate: editDueDate,
          dueTime: editDueTime,
          instructions: editInstructions.trim(),
          linkUrl: editLinkUrl.trim(),
          linkLabel: editLinkLabel.trim(),
          pinned: editPinned,
        }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) throw new Error(json.error || "Failed to update task.");
      setEditingTask(null);
      toast.success("Task updated!");
    } catch (err) {
      const msg = getFriendlyErrorMessage(err, "Failed to update task.");
      setEditError(msg);
      toast.error(msg);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveCourse = courseId || courses[0]?.id;
    if (!effectiveCourse) {
      setErrorMsg("Add courses in Setup first.");
      return;
    }

    setErrorMsg("");
    setBusy(true);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          courseId: effectiveCourse,
          ...(targetCohortId ? { targetCohortId } : {}),
          kind,
          title: title.trim(),
          dueDate,
          dueTime,
          linkUrl: linkUrl.trim() || undefined,
          linkLabel: linkLabel.trim() || undefined,
          instructions: instructions.trim(),
          pinned,
          sendPush,
        }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) throw new Error(json.error || "Failed to publish task.");

      setTitle("");
      setLinkUrl("");
      setLinkLabel("");
      setInstructions("");
      setPinned(false);

      onPublished({
        pushSentCount: json.pushSentCount ?? 0,
        pushWarning: json.pushWarning,
        whatsappText: json.whatsappText ?? "",
      });
      toast.success("Task published to students!");
    } catch (err) {
      const msg = getFriendlyErrorMessage(err, "Failed to publish task.");
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      setTimeout(() => setConfirmDeleteId((c) => (c === id ? null : c)), 3500);
      return;
    }
    setDeletingId(id);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/tasks", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error("Could not delete task.");
      setConfirmDeleteId(null);
      toast.success("Task deleted.");
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "Failed to delete task."));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center gap-2">
          <CheckSquare className="h-4 w-4 text-amber-500" />
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            Post Assignment / LMS Discussion / Activity
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <CustomSelect
            value={courseId || courses[0]?.id || ""}
            onChange={setCourseId}
            options={courseOptions}
            placeholder="Select course"
          />

          <CustomSelect
            value={kind}
            onChange={(v) => setKind(v as TaskKind)}
            options={KIND_OPTIONS}
          />
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title (e.g. Week 2 LMS Forum: History of Computing)"
          className={INPUT_CLS}
          required
        />

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Due Date
            </label>
            <CustomDatePicker value={dueDate} onChange={setDueDate} />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Due Time (WAT)
            </label>
            <CustomTimePicker value={dueTime} onChange={setDueTime} />
          </div>
        </div>

        <textarea
          rows={3}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder="Instructions, format, or submission details..."
          className={INPUT_CLS}
          required
        />

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="UI LMS / Form URL (optional)"
            className={`${INPUT_CLS} sm:col-span-2`}
          />
          <input
            type="text"
            value={linkLabel}
            onChange={(e) => setLinkLabel(e.target.value)}
            placeholder="Button label (e.g. Open LMS)"
            className={INPUT_CLS}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4">
            <Toggle size="sm" checked={sendPush} onChange={setSendPush} label="Send Push" />
            <Toggle size="sm" checked={pinned} onChange={setPinned} label="Pin Task" />
          </div>

          <button
            type="submit"
            disabled={busy || courses.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            {busy ? "Publishing..." : "Post Task"}
          </button>
        </div>

        {errorMsg ? (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
            {errorMsg}
          </p>
        ) : null}
      </form>

      {/* Active Tasks List */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Posted Tasks &amp; Activities ({tasks.length})
        </h3>
        {tasks.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            No tasks posted yet.
          </div>
        ) : (
          tasks.map((t) => (
            <div
              key={t.id}
              className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-400 dark:bg-slate-800">
                    {t.courseCode}
                  </span>
                  {t.pinned ? (
                    <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-400/20 dark:text-amber-300">
                      <Pin className="h-2.5 w-2.5" /> Pinned
                    </span>
                  ) : null}
                  <span className="font-bold text-slate-900 dark:text-white">
                    {t.title}
                  </span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  Due {formatHumanDate(t.dueDate)} · {formatTime12h(t.dueTime)} WAT
                </div>
                {t.linkUrl ? (
                  <a
                    href={t.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 underline dark:text-sky-400"
                  >
                    {t.linkLabel || t.linkUrl} <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => openEditModal(t)}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  title="Edit task"
                  aria-label="Edit task"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={deletingId === t.id}
                  onClick={() => handleDelete(t.id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold transition ${
                    confirmDeleteId === t.id
                      ? "bg-rose-600 text-white"
                      : "text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                  }`}
                  aria-label="Delete task"
                >
                  {deletingId === t.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                  {confirmDeleteId === t.id ? "Confirm?" : null}
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Edit Task Modal */}
      {editingTask ? (
        <div
          className="animate-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => !savingEdit && setEditingTask(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-enter cs-surface max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-3xl p-5 shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Edit Task
              </h3>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingTask(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Close edit modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <CustomSelect
                value={editCourseId}
                onChange={setEditCourseId}
                options={courseOptions}
                placeholder="Select course"
              />
              <CustomSelect
                value={editKind}
                onChange={(v) => setEditKind(v as TaskKind)}
                options={KIND_OPTIONS}
              />
            </div>

            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder="Task title"
              className={INPUT_CLS}
              required
              minLength={2}
            />

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  Due Date
                </label>
                <CustomDatePicker value={editDueDate} onChange={setEditDueDate} />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  Due Time (WAT)
                </label>
                <CustomTimePicker value={editDueTime} onChange={setEditDueTime} />
              </div>
            </div>

            <textarea
              rows={3}
              value={editInstructions}
              onChange={(e) => setEditInstructions(e.target.value)}
              placeholder="Instructions..."
              className={INPUT_CLS}
              required
              minLength={2}
            />

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="url"
                value={editLinkUrl}
                onChange={(e) => setEditLinkUrl(e.target.value)}
                placeholder="Portal / Form URL (optional)"
                className={`${INPUT_CLS} sm:col-span-2`}
              />
              <input
                type="text"
                value={editLinkLabel}
                onChange={(e) => setEditLinkLabel(e.target.value)}
                placeholder="Button label"
                className={INPUT_CLS}
              />
            </div>

            <div className="pt-1">
              <Toggle size="sm" checked={editPinned} onChange={setEditPinned} label="Pin Task" />
            </div>

            {editError ? (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                {editError}
              </p>
            ) : null}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingTask(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
              >
                {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
