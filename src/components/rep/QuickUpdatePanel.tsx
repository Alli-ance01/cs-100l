"use client";

import { deleteDoc, doc } from "firebase/firestore";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Video,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useToast } from "@/components/ToastProvider";
import { CustomDatePicker } from "@/components/ui/CustomDatePicker";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { CustomTimePicker } from "@/components/ui/CustomTimePicker";
import { Toggle } from "@/components/ui/Toggle";
import { getFriendlyErrorMessage } from "@/lib/errors";
import { getFirebaseClient } from "@/lib/firebase-client";
import { getPlatformLabel, PLATFORM_LABELS } from "@/lib/platforms";
import {
  formatHumanDate,
  formatTime12h,
  getLagosTodayISO,
  minutesToTime24,
  resolveMergedDaySchedule,
  timeToMinutes,
} from "@/lib/time";
import type {
  Course,
  DayOverride,
  DeliveryMode,
  ImpromptuKind,
  ImpromptuSession,
  MergedClassSession,
  ScheduleSlot,
  Venue,
  VirtualPlatform,
} from "@/lib/types";

interface QuickUpdatePanelProps {
  getIdToken: () => Promise<string>;
  courses: Course[];
  venues: Venue[];
  slots: ScheduleSlot[];
  overrides: DayOverride[];
  impromptu: ImpromptuSession[];
  targetCohortId?: string;
  onPublished: (res: {
    pushSentCount: number;
    pushWarning?: string;
    whatsappText: string;
  }) => void;
}

const INPUT_CLS =
  "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400";

export function QuickUpdatePanel({
  getIdToken,
  courses,
  venues,
  slots,
  overrides,
  impromptu,
  targetCohortId,
  onPublished,
}: QuickUpdatePanelProps) {
  const toast = useToast();
  const [selectedDate, setSelectedDate] = useState(() => getLagosTodayISO());
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [sendPush, setSendPush] = useState(true);

  const [editor, setEditor] = useState<{
    session: MergedClassSession;
    action: "virtual_link" | "venue_changed" | "cancelled" | "delayed";
  } | null>(null);
  const [newVenueId, setNewVenueId] = useState("");
  const [customVenueName, setCustomVenueName] = useState("");
  const [platform, setPlatform] = useState<VirtualPlatform>("zoom");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [meetingCode, setMeetingCode] = useState("");
  const [newStartTime, setNewStartTime] = useState("");
  const [newEndTime, setNewEndTime] = useState("");
  const [reason, setReason] = useState("");

  const [impromptuOpen, setImpromptuOpen] = useState(false);
  const [editingImpromptuId, setEditingImpromptuId] = useState<string | null>(null);
  const [impDate, setImpDate] = useState(() => getLagosTodayISO());
  const [impCourseId, setImpCourseId] = useState("");
  const [impTitle, setImpTitle] = useState("");
  const [impKind, setImpKind] = useState<ImpromptuKind>("class");
  const [impMode, setImpMode] = useState<DeliveryMode>("virtual");
  const [impPlatform, setImpPlatform] = useState<VirtualPlatform>("zoom");
  const [impUrl, setImpUrl] = useState("");
  const [impCode, setImpCode] = useState("");
  const [impStart, setImpStart] = useState("16:00");
  const [impEnd, setImpEnd] = useState("18:00");
  const [impVenueId, setImpVenueId] = useState("");
  const [impCustomVenue, setImpCustomVenue] = useState("");
  const [impNote, setImpNote] = useState("");
  const [impIsImpromptu, setImpIsImpromptu] = useState(false);
  const [impNotifyEdit, setImpNotifyEdit] = useState(false);
  const [overrideSendPush, setOverrideSendPush] = useState(true);

  const sessions = useMemo(
    () =>
      resolveMergedDaySchedule({
        dateISO: selectedDate,
        slots,
        overrides,
        impromptu,
        courses,
        venues,
      }),
    [selectedDate, slots, overrides, impromptu, courses, venues]
  );

  const platformOptions = useMemo(
    () =>
      (Object.keys(PLATFORM_LABELS) as VirtualPlatform[]).map((p) => ({
        value: p,
        label: PLATFORM_LABELS[p],
      })),
    []
  );

  const venueOptionsWithCustom = useMemo(
    () => [
      ...venues.map((v) => ({ value: v.id, label: v.shortCode, sublabel: v.name })),
      { value: "__custom__", label: "Other / Custom Venue", sublabel: "Type venue name" },
    ],
    [venues]
  );

  const courseOptions = useMemo(
    () => courses.map((c) => ({ value: c.id, label: c.code, sublabel: c.title })),
    [courses]
  );

  const callPublish = async (payload: Record<string, unknown>, key: string) => {
    setErrorMsg("");
    setBusyKey(key);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/alerts/publish", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...payload,
          ...(targetCohortId ? { targetCohortId } : {}),
        }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) {
        throw new Error(json.error || `Failed to publish update (${res.status}).`);
      }
      setEditor(null);
      setImpromptuOpen(false);
      setEditingImpromptuId(null);
      if (json.silentEdit) {
        toast.success("Class details updated!");
      } else {
        onPublished({
          pushSentCount: json.pushSentCount ?? 0,
          pushWarning: json.pushWarning,
          whatsappText: json.whatsappText ?? "",
        });
        toast.success("Update published live!");
      }
    } catch (err) {
      const msg = getFriendlyErrorMessage(err, "Failed to publish update.");
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteImpromptu = async (impromptuId: string) => {
    if (confirmRemoveId !== impromptuId) {
      setConfirmRemoveId(impromptuId);
      setTimeout(() => setConfirmRemoveId((curr) => (curr === impromptuId ? null : curr)), 3500);
      return;
    }
    const client = getFirebaseClient();
    if (!client) return;
    setBusyKey(`del_${impromptuId}`);
    try {
      await deleteDoc(doc(client.db, "impromptuSessions", impromptuId));
      setConfirmRemoveId(null);
      toast.success("Impromptu session removed.");
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "Could not remove session."));
    } finally {
      setBusyKey(null);
    }
  };

  const openEditor = (
    session: MergedClassSession,
    action: "virtual_link" | "venue_changed" | "cancelled" | "delayed"
  ) => {
    setEditor({ session, action });
    setNewVenueId(
      session.customVenueName
        ? "__custom__"
        : session.venue?.id || venues[0]?.id || "__custom__"
    );
    setCustomVenueName(session.customVenueName || "");
    setPlatform(session.platform || "zoom");
    setMeetingUrl(session.meetingUrl || "");
    setMeetingCode(session.meetingCode || "");
    setNewStartTime(session.startTime);
    setNewEndTime(session.endTime);
    setReason(session.reason || "");
    setOverrideSendPush(sendPush);
  };

  const openEditImpromptu = (session: MergedClassSession) => {
    if (!session.impromptuId) return;
    setEditingImpromptuId(session.impromptuId);
    setImpDate(session.date);
    setImpCourseId(session.courseId);
    setImpTitle(session.impromptuTitle || "");
    setImpKind(
      session.sessionType === "test" || session.sessionType === "tutorial"
        ? session.sessionType
        : "class"
    );
    setImpMode(session.deliveryMode);
    setImpPlatform(session.platform || "zoom");
    setImpUrl(session.meetingUrl || "");
    setImpCode(session.meetingCode || "");
    setImpStart(session.startTime);
    setImpEnd(session.endTime);
    setImpVenueId(
      session.customVenueName
        ? "__custom__"
        : session.venue?.id || venues[0]?.id || "__custom__"
    );
    setImpCustomVenue(session.customVenueName || "");
    setImpNote(session.reason || "");
    setImpIsImpromptu(session.isImpromptu !== false);
    setImpNotifyEdit(false);
    setImpromptuOpen(true);
  };

  const shiftTime = (mins: number) => {
    if (!editor) return;
    const startM = timeToMinutes(editor.session.originalStartTime) + mins;
    const endM = timeToMinutes(editor.session.originalEndTime) + mins;
    setNewStartTime(minutesToTime24(startM));
    setNewEndTime(minutesToTime24(endM));
  };

  return (
    <div className="space-y-4">
      {courses.length === 0 ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <strong>Getting started:</strong> Open the <strong>Setup</strong> tab above to
          add your 100L CS courses and base schedule slots first.
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <CustomDatePicker
          value={selectedDate}
          onChange={setSelectedDate}
          className="w-full sm:w-56"
        />

        <div className="flex w-full flex-wrap items-center justify-between gap-3 sm:w-auto">
          <Toggle size="sm" checked={sendPush} onChange={setSendPush} label="Send Push" />

          <button
            type="button"
            onClick={() => {
              setEditingImpromptuId(null);
              setImpDate(selectedDate);
              setImpCourseId(courses[0]?.id || "");
              setImpVenueId(venues[0]?.id || "__custom__");
              setImpCustomVenue("");
              setImpMode("virtual");
              setImpPlatform("zoom");
              setImpKind("class");
              setImpStart("16:00");
              setImpEnd("18:00");
              setImpUrl("");
              setImpCode("");
              setImpTitle("");
              setImpNote("");
              setImpIsImpromptu(false);
              setImpNotifyEdit(sendPush);
              setImpromptuOpen(true);
            }}
            disabled={courses.length === 0}
            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
          >
            <Plus className="h-3.5 w-3.5 text-amber-400 dark:text-slate-950" />
            Add Class / Link
          </button>
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300">
          {errorMsg}
        </div>
      ) : null}

      {sessions.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          No classes scheduled for {formatHumanDate(selectedDate)}. Tap{" "}
          <strong className="text-slate-900 dark:text-white">+ Add Class / Link</strong>{" "}
          to post a virtual lecture, Zoom link, or test.
        </div>
      ) : (
        <div className="space-y-3">
          {sessions.map((s) => (
            <div
              key={s.key}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400">
                      {formatTime12h(s.startTime)} – {formatTime12h(s.endTime)}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {s.status === "normal"
                        ? "Scheduled"
                        : s.status.replace(/_/g, " ")}
                    </span>
                    {s.deliveryMode === "virtual" ? (
                      <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-extrabold text-sky-900 dark:bg-sky-500/20 dark:text-sky-300">
                        {getPlatformLabel(s.platform)}
                      </span>
                    ) : null}
                  </div>
                  <h3 className="mt-1 text-base font-extrabold text-slate-900 dark:text-white">
                    {s.courseCode}{" "}
                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                      {s.impromptuTitle || s.courseTitle}
                    </span>
                  </h3>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {s.meetingUrl
                      ? `Link: ${s.meetingUrl}`
                      : `Venue: ${s.customVenueName || s.venue?.name || "TBA"}`}
                  </p>
                </div>

                {s.source === "impromptu" && s.impromptuId ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditImpromptu(s)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <Pencil className="h-3.5 w-3.5 text-amber-500" />
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `del_${s.impromptuId}`}
                      onClick={() => handleDeleteImpromptu(s.impromptuId!)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                        confirmRemoveId === s.impromptuId
                          ? "border-rose-600 bg-rose-600 text-white"
                          : "border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-500/40 dark:text-rose-400 dark:hover:bg-rose-500/15"
                      }`}
                    >
                      {busyKey === `del_${s.impromptuId}` ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      {confirmRemoveId === s.impromptuId ? "Confirm?" : "Remove"}
                    </button>
                  </div>
                ) : null}
              </div>

              {s.source === "slot" && s.slotId ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditor(s, "virtual_link")}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-xs font-extrabold text-sky-950 hover:bg-sky-100 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300 dark:hover:bg-sky-500/25"
                  >
                    <Video className="h-3.5 w-3.5" />
                    Post Link
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditor(s, "venue_changed")}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-950 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Venue
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditor(s, "delayed")}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1.5 text-xs font-bold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    Reschedule
                  </button>

                  <button
                    type="button"
                    disabled={busyKey === `${s.slotId}_lecturer`}
                    onClick={() =>
                      callPublish(
                        {
                          mode: "override",
                          date: selectedDate,
                          slotId: s.slotId,
                          status: "lecturer_in_class",
                          sendPush,
                        },
                        `${s.slotId}_lecturer`
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                  >
                    {busyKey === `${s.slotId}_lecturer` ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    Live Now
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditor(s, "cancelled")}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-900 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Cancel
                  </button>

                  {s.status !== "normal" ? (
                    <>
                      {(s.status === "virtual_link" ||
                        s.status === "venue_changed" ||
                        s.status === "delayed" ||
                        s.status === "cancelled") ? (
                        <button
                          type="button"
                          onClick={() => openEditor(s, s.status as "virtual_link" | "venue_changed" | "delayed" | "cancelled")}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <Pencil className="h-3.5 w-3.5 text-amber-500" />
                          Edit Update
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={busyKey === `${s.slotId}_revert`}
                        onClick={() =>
                          callPublish(
                            {
                              mode: "override",
                              date: selectedDate,
                              slotId: s.slotId,
                              status: "normal",
                              sendPush,
                            },
                            `${s.slotId}_revert`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Revert
                      </button>
                    </>
                  ) : null}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {/* Action Editor Modal */}
      {editor && typeof document !== "undefined"
        ? createPortal(
            <div
              className="animate-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
              onClick={() => setEditor(null)}
            >
              <div
                className="animate-modal-enter max-h-[88vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
                onClick={(e) => e.stopPropagation()}
              >
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              {editor.action === "virtual_link" &&
                `Post Virtual Class Link — ${editor.session.courseCode}`}
              {editor.action === "venue_changed" &&
                `Change Venue — ${editor.session.courseCode}`}
              {editor.action === "cancelled" &&
                `Cancel Class — ${editor.session.courseCode}`}
              {editor.action === "delayed" &&
                `Reschedule Time — ${editor.session.courseCode}`}
            </h3>

            {editor.action === "virtual_link" ? (
              <div className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Platform
                  </label>
                  <CustomSelect
                    value={platform}
                    onChange={(v) => setPlatform(v as VirtualPlatform)}
                    options={platformOptions}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Class / LMS Link URL
                  </label>
                  <input
                    type="url"
                    value={meetingUrl}
                    onChange={(e) => setMeetingUrl(e.target.value)}
                    placeholder="https://zoom.us/j/... or https://lms.ui.edu.ng/..."
                    className={INPUT_CLS}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Meeting ID / Passcode (optional)
                  </label>
                  <input
                    type="text"
                    value={meetingCode}
                    onChange={(e) => setMeetingCode(e.target.value)}
                    placeholder="e.g. ID: 842 1902 · Pass: csc101"
                    className={`${INPUT_CLS} font-mono text-xs`}
                  />
                </div>
              </div>
            ) : null}

            {editor.action === "venue_changed" ? (
              <div className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Pick UI Campus Venue
                  </label>
                  <CustomSelect
                    value={newVenueId}
                    onChange={setNewVenueId}
                    options={venueOptionsWithCustom}
                  />
                </div>

                {newVenueId === "__custom__" ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Custom Venue Name
                    </label>
                    <input
                      type="text"
                      value={customVenueName}
                      onChange={(e) => setCustomVenueName(e.target.value)}
                      placeholder="e.g. Botanical Garden Annex"
                      className={INPUT_CLS}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}

            {editor.action === "delayed" ? (
              <div className="mt-4 space-y-3">
                <div className="flex gap-2">
                  {[15, 30, 60].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => shiftTime(m)}
                      className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      +{m}m
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                      New Start
                    </label>
                    <CustomTimePicker value={newStartTime} onChange={setNewStartTime} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                      New End
                    </label>
                    <CustomTimePicker value={newEndTime} onChange={setNewEndTime} />
                  </div>
                </div>
              </div>
            ) : null}

            <div className="mt-3">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Note / Instruction (optional)
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  editor.action === "virtual_link"
                    ? "e.g. Join with your real name & matric number"
                    : editor.action === "cancelled"
                    ? "e.g. Lecturer away at Senate meeting"
                    : "e.g. SLT is occupied by 200L"
                }
                className={INPUT_CLS}
              />
            </div>

            <div className="mt-3">
              <Toggle
                size="sm"
                checked={overrideSendPush}
                onChange={setOverrideSendPush}
                label="Send Push Alert to Class"
              />
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  busyKey === "modal_submit" ||
                  (editor.action === "virtual_link" && !meetingUrl.trim())
                }
                onClick={() =>
                  callPublish(
                    {
                      mode: "override",
                      date: selectedDate,
                      slotId: editor.session.slotId,
                      status: editor.action,
                      deliveryMode:
                        editor.action === "virtual_link"
                          ? "virtual"
                          : editor.action === "venue_changed"
                          ? "physical"
                          : undefined,
                      platform: editor.action === "virtual_link" ? platform : undefined,
                      meetingUrl:
                        editor.action === "virtual_link" ? meetingUrl.trim() : undefined,
                      meetingCode:
                        editor.action === "virtual_link" && meetingCode.trim()
                          ? meetingCode.trim()
                          : undefined,
                      newVenueId:
                        editor.action === "venue_changed" && newVenueId !== "__custom__"
                          ? newVenueId
                          : undefined,
                      customVenueName:
                        editor.action === "venue_changed" && newVenueId === "__custom__"
                          ? customVenueName
                          : undefined,
                      newStartTime:
                        editor.action === "delayed" ? newStartTime : undefined,
                      newEndTime: editor.action === "delayed" ? newEndTime : undefined,
                      reason: reason || undefined,
                      sendPush: overrideSendPush,
                    },
                    "modal_submit"
                  )
                }
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
              >
                {busyKey === "modal_submit" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : null}
                {busyKey === "modal_submit"
                  ? "Saving..."
                  : overrideSendPush
                  ? "Publish Alert"
                  : "Save Update"}
              </button>
            </div>
          </div>
        </div>,
            document.body
          )
        : null}

      {/* Add / Edit Impromptu Virtual or Physical Class Modal */}
      {impromptuOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              className="animate-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
              onClick={() => {
                setImpromptuOpen(false);
                setEditingImpromptuId(null);
              }}
            >
              <div
                className="animate-modal-enter max-h-[88vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-5 w-5 text-sky-500" />
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {editingImpromptuId
                      ? "Edit Posted Class / Link"
                      : impIsImpromptu
                      ? "Post Impromptu Class / Session"
                      : "Post Class / Virtual Link"}
                  </h3>
                </div>

            <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-950">
              <button
                type="button"
                onClick={() => setImpMode("virtual")}
                className={`rounded-lg py-1.5 text-xs font-extrabold ${
                  impMode === "virtual"
                    ? "bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                Virtual (Zoom / LMS)
              </button>
              <button
                type="button"
                onClick={() => setImpMode("physical")}
                className={`rounded-lg py-1.5 text-xs font-extrabold ${
                  impMode === "physical"
                    ? "bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                Physical Venue
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {editingImpromptuId ? (
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Date
                  </label>
                  <CustomDatePicker value={impDate} onChange={setImpDate} />
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Course
                  </label>
                  <CustomSelect
                    value={impCourseId}
                    onChange={setImpCourseId}
                    options={courseOptions}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Kind
                  </label>
                  <CustomSelect
                    value={impKind}
                    onChange={(v) => setImpKind(v as ImpromptuKind)}
                    options={[
                      { value: "class", label: "Lecture / Class" },
                      { value: "tutorial", label: "Tutorial / Forum" },
                      { value: "test", label: "Test / Quiz" },
                    ]}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Title
                </label>
                <input
                  type="text"
                  value={impTitle}
                  onChange={(e) => setImpTitle(e.target.value)}
                  placeholder="e.g. Week 2 Zoom Lecture on Algorithms"
                  className={INPUT_CLS}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Start
                  </label>
                  <CustomTimePicker value={impStart} onChange={setImpStart} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                    End
                  </label>
                  <CustomTimePicker value={impEnd} onChange={setImpEnd} />
                </div>
              </div>

              {impMode === "virtual" ? (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Platform
                    </label>
                    <CustomSelect
                      value={impPlatform}
                      onChange={(v) => setImpPlatform(v as VirtualPlatform)}
                      options={platformOptions}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Meeting / LMS Link URL
                    </label>
                    <input
                      type="url"
                      value={impUrl}
                      onChange={(e) => setImpUrl(e.target.value)}
                      placeholder="https://zoom.us/j/... or https://lms.ui.edu.ng/..."
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Meeting ID / Passcode (optional)
                    </label>
                    <input
                      type="text"
                      value={impCode}
                      onChange={(e) => setImpCode(e.target.value)}
                      placeholder="e.g. ID: 842 1902 · Pass: csc101"
                      className={`${INPUT_CLS} font-mono text-xs`}
                    />
                  </div>
                </>
              ) : (
                <div className="space-y-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Venue
                    </label>
                    <CustomSelect
                      value={impVenueId}
                      onChange={setImpVenueId}
                      options={venueOptionsWithCustom}
                    />
                  </div>
                  {impVenueId === "__custom__" ? (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        Custom Venue Name
                      </label>
                      <input
                        type="text"
                        value={impCustomVenue}
                        onChange={(e) => setImpCustomVenue(e.target.value)}
                        placeholder="e.g. Computer Science Lab 1"
                        className={INPUT_CLS}
                      />
                    </div>
                  ) : null}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Note
                </label>
                <input
                  type="text"
                  value={impNote}
                  onChange={(e) => setImpNote(e.target.value)}
                  placeholder="e.g. Attendance will be taken on Zoom chat"
                  className={INPUT_CLS}
                />
              </div>

              <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/10 dark:bg-white/[0.03]">
                <Toggle
                  size="sm"
                  checked={impIsImpromptu}
                  onChange={setImpIsImpromptu}
                  label="Mark as Impromptu Class"
                  description="Shows an 'Impromptu' alert banner instead of a normal scheduled class."
                />
                <Toggle
                  size="sm"
                  checked={editingImpromptuId ? impNotifyEdit : sendPush}
                  onChange={(v) =>
                    editingImpromptuId ? setImpNotifyEdit(v) : setSendPush(v)
                  }
                  label={
                    editingImpromptuId
                      ? "Notify class with a new push alert"
                      : "Send Push Alert to Class"
                  }
                />
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setImpromptuOpen(false);
                  setEditingImpromptuId(null);
                }}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyKey === "impromptu_submit" || impTitle.trim().length < 2}
                onClick={() =>
                  callPublish(
                    {
                      mode: "impromptu",
                      ...(editingImpromptuId ? { impromptuId: editingImpromptuId } : {}),
                      date: editingImpromptuId ? impDate : selectedDate,
                      courseId: impCourseId,
                      title: impTitle.trim(),
                      kind: impKind,
                      isImpromptu: impIsImpromptu,
                      startTime: impStart,
                      endTime: impEnd,
                      deliveryMode: impMode,
                      platform: impMode === "virtual" ? impPlatform : undefined,
                      meetingUrl:
                        impMode === "virtual" && impUrl.trim() ? impUrl.trim() : undefined,
                      meetingCode:
                        impMode === "virtual" && impCode.trim()
                          ? impCode.trim()
                          : undefined,
                      venueId:
                        impMode === "physical" && impVenueId !== "__custom__"
                          ? impVenueId
                          : undefined,
                      customVenueName:
                        impMode === "physical" && impVenueId === "__custom__"
                          ? impCustomVenue.trim() || undefined
                          : undefined,
                      note: impNote || undefined,
                      sendPush: editingImpromptuId ? impNotifyEdit : sendPush,
                    },
                    "impromptu_submit"
                  )
                }
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
              >
                {busyKey === "impromptu_submit" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : null}
                {busyKey === "impromptu_submit"
                  ? "Saving..."
                  : editingImpromptuId
                  ? "Save Changes"
                  : "Publish Session"}
              </button>
            </div>
          </div>
        </div>,
            document.body
          )
        : null}
    </div>
  );
}
