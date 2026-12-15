"use client";

import { CheckSquare, ExternalLink, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { formatHumanDate, formatTime12h, getLagosTodayISO } from "@/lib/time";
import type { Course, CourseTask, TaskKind } from "@/lib/types";

interface TaskManagerProps {
  getIdToken: () => Promise<string>;
  courses: Course[];
  tasks: CourseTask[];
  onPublished: (res: {
    pushSentCount: number;
    pushWarning?: string;
    whatsappText: string;
  }) => void;
}

export function TaskManager({
  getIdToken,
  courses,
  tasks,
  onPublished,
}: TaskManagerProps) {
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
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveCourse = courseId || courses[0]?.id;
    if (!effectiveCourse) {
      setErrorMsg("Add or load courses in Setup first.");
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
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to publish task.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    const token = await getIdToken();
    await fetch("/api/tasks", {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id }),
    });
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="flex items-center gap-2">
          <CheckSquare className="h-4 w-4 text-amber-600" />
          <h3 className="text-sm font-extrabold text-slate-900">
            Post Assignment / LMS Discussion / Activity
          </h3>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <select
            value={courseId || courses[0]?.id || ""}
            onChange={(e) => setCourseId(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code}
              </option>
            ))}
          </select>

          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as TaskKind)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
          >
            <option value="assignment">Assignment</option>
            <option value="lms_discussion">LMS Discussion</option>
            <option value="activity">Class Activity</option>
            <option value="quiz">Quiz / Test</option>
          </select>
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title (e.g. Week 2 LMS Forum: History of Computing)"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          required
        />

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] font-bold text-slate-500">Due Date</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-0.5 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500">Due Time (WAT)</label>
            <input
              type="time"
              value={dueTime}
              onChange={(e) => setDueTime(e.target.value)}
              className="mt-0.5 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
              required
            />
          </div>
        </div>

        <textarea
          rows={3}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder="Instructions, format, or submission details..."
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          required
        />

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="UI LMS / Form URL (optional)"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
          />
          <input
            type="text"
            value={linkLabel}
            onChange={(e) => setLinkLabel(e.target.value)}
            placeholder="Button label (e.g. Open LMS)"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-4 text-xs font-semibold text-slate-700">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={sendPush}
                onChange={(e) => setSendPush(e.target.checked)}
              />
              Send Push Alert
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
              />
              Pin Task
            </label>
          </div>

          <button
            type="submit"
            disabled={busy || courses.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {busy ? "Publishing..." : "Post Task"}
          </button>
        </div>

        {errorMsg ? (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {errorMsg}
          </p>
        ) : null}
      </form>

      {/* Active Tasks List */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Posted Tasks &amp; Activities ({tasks.length})
        </h3>
        {tasks.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-4 text-center text-xs text-slate-500">
            No tasks posted yet.
          </div>
        ) : (
          tasks.map((t) => (
            <div
              key={t.id}
              className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-400">
                    {t.courseCode}
                  </span>
                  <span className="font-bold text-slate-900">{t.title}</span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-slate-500">
                  Due {formatHumanDate(t.dueDate)} · {formatTime12h(t.dueTime)} WAT
                </div>
                {t.linkUrl ? (
                  <a
                    href={t.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-sky-700 underline"
                  >
                    {t.linkLabel || t.linkUrl} <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => handleDelete(t.id)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                aria-label="Delete task"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
