"use client";

import { Check, Loader2, Megaphone, Pencil, Pin, Send, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { Toggle } from "@/components/ui/Toggle";
import { getFriendlyErrorMessage } from "@/lib/errors";
import { formatRelativeTime } from "@/lib/time";
import type { AlertItem, Cohort, Course } from "@/lib/types";

interface AnnouncementManagerProps {
  getIdToken: () => Promise<string>;
  courses: Course[];
  alerts: AlertItem[];
  cohortId?: string;
  cohortLabel?: string;
  facultyId?: string;
  cohorts?: Cohort[];
  currentRepUid?: string;
  isSuperAdmin?: boolean;
  isFacultyAssistant?: boolean;
  onPublished: (res: {
    pushSentCount: number;
    pushWarning?: string;
    whatsappText: string;
  }) => void;
}

const INPUT_CLS =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400";

export function AnnouncementManager({
  getIdToken,
  courses,
  alerts,
  cohortId,
  cohortLabel = "CS 100L",
  facultyId = "computing",
  cohorts = [],
  currentRepUid,
  isSuperAdmin = false,
  isFacultyAssistant = false,
  onPublished,
}: AnnouncementManagerProps) {
  const toast = useToast();
  const [audienceMode, setAudienceMode] = useState<"own_dept" | "select_depts" | "faculty">(
    "own_dept"
  );
  const [selectedCohortIds, setSelectedCohortIds] = useState<string[]>(() =>
    cohortId ? [cohortId] : []
  );
  const [courseId, setCourseId] = useState("");
  const [headline, setHeadline] = useState("");
  const [details, setDetails] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [pinned, setPinned] = useState(false);
  const [sendPush, setSendPush] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  // Edit modal state
  const [editingAlert, setEditingAlert] = useState<AlertItem | null>(null);
  const [editCourseId, setEditCourseId] = useState("");
  const [editHeadline, setEditHeadline] = useState("");
  const [editDetails, setEditDetails] = useState("");
  const [editLinkUrl, setEditLinkUrl] = useState("");
  const [editLinkLabel, setEditLinkLabel] = useState("");
  const [editPinned, setEditPinned] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");

  useEffect(() => {
    if (!editingAlert) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !savingEdit) setEditingAlert(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [editingAlert, savingEdit]);

  const audienceOptions = useMemo(
    () => [
      {
        value: "",
        label: `All ${cohortLabel} Students`,
        sublabel: "Department-specific notice",
      },
      ...courses.map((c) => ({
        value: c.id,
        label: `${cohortLabel} · ${c.code}`,
        sublabel: c.title,
      })),
    ],
    [courses, cohortLabel]
  );

  const openEditModal = (alert: AlertItem) => {
    setEditingAlert(alert);
    setEditCourseId(alert.courseId || "");
    setEditHeadline(alert.headline);
    setEditDetails(alert.details);
    setEditLinkUrl(alert.linkUrl || "");
    setEditLinkLabel(alert.linkLabel || "");
    setEditPinned(Boolean(alert.pinned));
    setEditError("");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAlert) return;
    setEditError("");
    setSavingEdit(true);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/alerts/publish", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: editingAlert.id,
          courseId: editCourseId,
          headline: editHeadline.trim(),
          details: editDetails.trim(),
          linkUrl: editLinkUrl.trim(),
          linkLabel: editLinkLabel.trim(),
          pinned: editPinned,
        }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) throw new Error(json.error || "Failed to update notice.");
      setEditingAlert(null);
      toast.success("Notice updated!");
    } catch (err) {
      const msg = getFriendlyErrorMessage(err, "Failed to update notice.");
      setEditError(msg);
      toast.error(msg);
    } finally {
      setSavingEdit(false);
    }
  };

  const facultyCohorts = useMemo(
    () => cohorts.filter((c) => c.facultyId === facultyId),
    [cohorts, facultyId]
  );

  const cohortShortLabelMap = useMemo(
    () => new Map(cohorts.map((c) => [c.id, c.shortLabel])),
    [cohorts]
  );

  const toggleTargetCohort = (id: string) => {
    setSelectedCohortIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isFacultyAssistant && audienceMode === "select_depts" && selectedCohortIds.length === 0) {
      const msg = "Select at least one department to receive this notice.";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }
    setErrorMsg("");
    setBusy(true);
    try {
      const token = await getIdToken();
      const sendingFaculty = isFacultyAssistant && audienceMode === "faculty";
      const sendingSelectedDepts = isFacultyAssistant && audienceMode === "select_depts";

      const res = await fetch("/api/alerts/publish", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode: "general",
          headline: headline.trim(),
          details: details.trim(),
          scope: sendingFaculty ? "faculty" : "cohort",
          ...(sendingFaculty
            ? { targetFacultyId: facultyId }
            : sendingSelectedDepts
            ? { targetCohortIds: selectedCohortIds }
            : {
                ...(cohortId ? { targetCohortId: cohortId } : {}),
                courseId: courseId || undefined,
              }),
          pinned,
          linkUrl: linkUrl.trim() || undefined,
          linkLabel: linkLabel.trim() || undefined,
          sendPush,
        }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) throw new Error(json.error || "Failed to post announcement.");

      setHeadline("");
      setDetails("");
      setLinkUrl("");
      setLinkLabel("");
      setPinned(false);

      onPublished({
        pushSentCount: json.pushSentCount ?? 0,
        pushWarning: json.pushWarning,
        whatsappText: json.whatsappText ?? "",
      });
      toast.success("Announcement published!");
    } catch (err) {
      const msg = getFriendlyErrorMessage(err, "Failed to publish notice.");
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePin = async (alert: AlertItem) => {
    setBusyId(`pin_${alert.id}`);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/alerts/publish", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: alert.id, pinned: !alert.pinned }),
      });
      if (!res.ok) throw new Error("Failed to update pin.");
      toast.success(alert.pinned ? "Notice unpinned." : "Notice pinned to top!");
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "Failed to update pin."));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      setTimeout(() => setConfirmDeleteId((c) => (c === id ? null : c)), 3500);
      return;
    }
    setBusyId(`del_${id}`);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/alerts/publish", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error("Failed to delete notice.");
      setConfirmDeleteId(null);
      toast.success("Notice deleted.");
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "Failed to delete notice."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handlePublish}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-amber-500" />
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {isFacultyAssistant ? "Send Departmental or Faculty Notice" : `Post ${cohortLabel} Notice`}
            </h3>
          </div>
          {isSuperAdmin ? (
            <Link
              href="/hq"
              className="text-[11px] font-semibold text-amber-600 hover:underline dark:text-amber-400"
            >
              Faculty / multi-dept notice? Open HQ →
            </Link>
          ) : null}
        </div>

        {isFacultyAssistant && !isSuperAdmin ? (
          <div className="space-y-2.5">
            <div className="flex gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold dark:bg-white/[0.06]">
              {(
                [
                  { id: "own_dept", label: cohortLabel },
                  { id: "select_depts", label: "Select Depts" },
                  { id: "faculty", label: "Entire Faculty" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setAudienceMode(m.id)}
                  className={`flex-1 rounded-lg py-1.5 transition ${
                    audienceMode === m.id
                      ? "bg-slate-900 text-white shadow-xs dark:bg-amber-400 dark:text-slate-950"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {audienceMode === "own_dept" ? (
              <CustomSelect
                value={courseId}
                onChange={setCourseId}
                options={audienceOptions}
              />
            ) : audienceMode === "select_depts" ? (
              <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/[0.08] dark:bg-white/[0.02]">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <span>Pick target departments ({selectedCohortIds.length} selected)</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedCohortIds(facultyCohorts.map((c) => c.id))}
                      className="text-amber-600 hover:underline dark:text-amber-400"
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedCohortIds([])}
                      className="hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {facultyCohorts.map((c) => {
                    const picked = selectedCohortIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleTargetCohort(c.id)}
                        className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold transition active:scale-95 ${
                          picked
                            ? "bg-slate-900 text-amber-400 dark:bg-amber-400 dark:text-slate-950"
                            : "border border-slate-200 bg-white text-slate-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300"
                        }`}
                      >
                        {picked ? <Check className="h-3 w-3" /> : null}
                        <span>{c.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-indigo-50/80 px-3 py-2 text-xs font-semibold text-indigo-900 dark:bg-indigo-500/15 dark:text-indigo-200">
                Broadcasts to every department in your faculty.
              </div>
            )}
          </div>
        ) : (
          <CustomSelect
            value={courseId}
            onChange={setCourseId}
            options={audienceOptions}
          />
        )}

        <input
          type="text"
          value={headline}
          onChange={(e) => setHeadline(e.target.value)}
          placeholder="Announcement Headline (e.g. UI LMS Portal Login Guide)"
          className={INPUT_CLS}
          required
          minLength={3}
        />

        <textarea
          rows={4}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="Full announcement details for your coursemates..."
          className={INPUT_CLS}
          required
          minLength={3}
        />

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="Optional link (UI LMS, PDF, Zoom...)"
            className={`${INPUT_CLS} sm:col-span-2`}
          />
          <input
            type="text"
            value={linkLabel}
            onChange={(e) => setLinkLabel(e.target.value)}
            placeholder="Button text (e.g. Open LMS)"
            className={INPUT_CLS}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4">
            <Toggle size="sm" checked={sendPush} onChange={setSendPush} label="Send Push" />
            <Toggle size="sm" checked={pinned} onChange={setPinned} label="Pin to Top" />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400 dark:text-slate-950" />
            ) : (
              <Send className="h-3.5 w-3.5 text-amber-400 dark:text-slate-950" />
            )}
            {busy ? "Posting..." : "Publish Notice"}
          </button>
        </div>

        {errorMsg ? (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
            {errorMsg}
          </p>
        ) : null}
      </form>

      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Recent Notices &amp; Alerts ({alerts.length})
        </h3>
        {alerts.slice(0, 20).map((a) => {
          const isHqNotice =
            a.scope === "faculty" ||
            Boolean(a.targetCohortIds && a.targetCohortIds.length > 0);
          const isOwnNotice = Boolean(currentRepUid && a.createdByUid === currentRepUid);
          const canManageThisAlert =
            isSuperAdmin || !isHqNotice || (isFacultyAssistant && isOwnNotice);
          const targetLabel =
            a.targetCohortIds && a.targetCohortIds.length > 0
              ? a.targetCohortIds
                  .map((id) => cohortShortLabelMap.get(id) || id)
                  .join(" · ")
              : null;
          return (
          <div
            key={a.id}
            className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {a.pinned ? (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-900 dark:bg-amber-400/20 dark:text-amber-300">
                    PINNED
                  </span>
                ) : null}
                {a.scope === "faculty" ? (
                  <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                    FACULTY
                  </span>
                ) : targetLabel ? (
                  <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-400 dark:bg-amber-400/15 dark:text-amber-300">
                    {targetLabel}
                  </span>
                ) : null}
                <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                  {a.headline}
                </span>
              </div>
              <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                {a.details}
              </p>
              <div className="mt-1 text-[10px] text-slate-400 dark:text-slate-500">
                {a.createdByName} · {formatRelativeTime(a.createdAt)} · Push:{" "}
                {a.pushSentCount}
              </div>
            </div>

            {canManageThisAlert ? (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => openEditModal(a)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                title="Edit notice"
                aria-label="Edit notice"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={busyId === `pin_${a.id}`}
                onClick={() => handleTogglePin(a)}
                className={`rounded-lg p-1.5 ${
                  a.pinned
                    ? "bg-amber-100 text-amber-900 dark:bg-amber-400/20 dark:text-amber-300"
                    : "text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                }`}
                title={a.pinned ? "Unpin notice" : "Pin to top"}
                aria-label={a.pinned ? "Unpin notice" : "Pin to top"}
              >
                {busyId === `pin_${a.id}` ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Pin className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                disabled={busyId === `del_${a.id}`}
                onClick={() => handleDelete(a.id)}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold ${
                  confirmDeleteId === a.id
                    ? "bg-rose-600 text-white"
                    : "text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                }`}
                title="Delete notice"
                aria-label="Delete notice"
              >
                {busyId === `del_${a.id}` ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                {confirmDeleteId === a.id ? "Confirm?" : null}
              </button>
            </div>
            ) : null}
          </div>
          );
        })}
      </div>

      {/* Edit Notice Modal */}
      {editingAlert ? (
        <div
          className="animate-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => !savingEdit && setEditingAlert(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-enter cs-surface max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-3xl p-5 shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Edit Notice
              </h3>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingAlert(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Close edit modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <CustomSelect
              value={editCourseId}
              onChange={setEditCourseId}
              options={audienceOptions}
            />

            <input
              type="text"
              value={editHeadline}
              onChange={(e) => setEditHeadline(e.target.value)}
              placeholder="Headline"
              className={INPUT_CLS}
              required
              minLength={3}
            />

            <textarea
              rows={4}
              value={editDetails}
              onChange={(e) => setEditDetails(e.target.value)}
              placeholder="Notice details..."
              className={INPUT_CLS}
              required
              minLength={3}
            />

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="url"
                value={editLinkUrl}
                onChange={(e) => setEditLinkUrl(e.target.value)}
                placeholder="Optional link"
                className={`${INPUT_CLS} sm:col-span-2`}
              />
              <input
                type="text"
                value={editLinkLabel}
                onChange={(e) => setEditLinkLabel(e.target.value)}
                placeholder="Button text"
                className={INPUT_CLS}
              />
            </div>

            <div className="pt-1">
              <Toggle
                size="sm"
                checked={editPinned}
                onChange={setEditPinned}
                label="Pin to Top"
              />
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
                onClick={() => setEditingAlert(null)}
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
