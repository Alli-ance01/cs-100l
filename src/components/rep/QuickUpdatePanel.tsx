"use client";

import { deleteDoc, doc } from "firebase/firestore";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Database,
  MapPin,
  Megaphone,
  Plus,
  RotateCcw,
  Trash2,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import { getFirebaseClient } from "@/lib/firebase-client";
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
  ImpromptuKind,
  ImpromptuSession,
  MergedClassSession,
  ScheduleSlot,
  Venue,
} from "@/lib/types";

interface QuickUpdatePanelProps {
  getIdToken: () => Promise<string>;
  courses: Course[];
  venues: Venue[];
  slots: ScheduleSlot[];
  overrides: DayOverride[];
  impromptu: ImpromptuSession[];
  onPublished: (res: {
    pushSentCount: number;
    pushWarning?: string;
    whatsappText: string;
  }) => void;
}

export function QuickUpdatePanel({
  getIdToken,
  courses,
  venues,
  slots,
  overrides,
  impromptu,
  onPublished,
}: QuickUpdatePanelProps) {
  const [selectedDate, setSelectedDate] = useState(() => getLagosTodayISO());
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [sendPush, setSendPush] = useState(true);

  // Active inline action editor for a slot
  const [editor, setEditor] = useState<{
    session: MergedClassSession;
    action: "venue_changed" | "cancelled" | "delayed";
  } | null>(null);
  const [newVenueId, setNewVenueId] = useState("");
  const [customVenueName, setCustomVenueName] = useState("");
  const [newStartTime, setNewStartTime] = useState("");
  const [newEndTime, setNewEndTime] = useState("");
  const [reason, setReason] = useState("");

  // Impromptu modal
  const [impromptuOpen, setImpromptuOpen] = useState(false);
  const [impCourseId, setImpCourseId] = useState("");
  const [impTitle, setImpTitle] = useState("");
  const [impKind, setImpKind] = useState<ImpromptuKind>("class");
  const [impStart, setImpStart] = useState("16:00");
  const [impEnd, setImpEnd] = useState("18:00");
  const [impVenueId, setImpVenueId] = useState("");
  const [impNote, setImpNote] = useState("");

  // General Broadcast modal
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [bcHeadline, setBcHeadline] = useState("");
  const [bcDetails, setBcDetails] = useState("");
  const [bcCourseId, setBcCourseId] = useState("");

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
        body: JSON.stringify(payload),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) {
        throw new Error(json.error || `Failed to publish update (${res.status}).`);
      }
      setEditor(null);
      setImpromptuOpen(false);
      setBroadcastOpen(false);
      onPublished({
        pushSentCount: json.pushSentCount ?? 0,
        pushWarning: json.pushWarning,
        whatsappText: json.whatsappText ?? "",
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to publish update.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteImpromptu = async (impromptuId: string) => {
    const client = getFirebaseClient();
    if (!client) return;
    await deleteDoc(doc(client.db, "impromptuSessions", impromptuId));
  };

  const handleSeedSampleData = async () => {
    setErrorMsg("");
    setBusyKey("seed");
    try {
      const token = await getIdToken();
      const res = await fetch("/api/seed", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ force: false }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) {
        throw new Error(json.error || json.message || "Seed failed.");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to seed data.");
    } finally {
      setBusyKey(null);
    }
  };

  const openEditor = (
    session: MergedClassSession,
    action: "venue_changed" | "cancelled" | "delayed"
  ) => {
    setEditor({ session, action });
    setNewVenueId(session.venue?.id || venues[0]?.id || "");
    setCustomVenueName("");
    setNewStartTime(session.startTime);
    setNewEndTime(session.endTime);
    setReason("");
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
        <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-5 text-center">
          <Database className="mx-auto h-7 w-7 text-slate-400" />
          <h3 className="mt-2 text-sm font-extrabold text-slate-900">
            Start with Sample UI CS 100L Data
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Loads 9 UI 100L courses (CSC 101, MTH 111, PHY 112, etc.), 7 campus venues,
            and Mon–Fri lecture slots so you can customize from there.
          </p>
          <button
            type="button"
            disabled={busyKey === "seed"}
            onClick={handleSeedSampleData}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {busyKey === "seed" ? "Loading..." : "Load Sample UI 100L Data"}
          </button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3">
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-xs font-bold text-slate-800"
          />
          <span className="text-xs font-semibold text-slate-500">
            {formatHumanDate(selectedDate)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={sendPush}
              onChange={(e) => setSendPush(e.target.checked)}
              className="rounded border-slate-300"
            />
            Send Push
          </label>

          <button
            type="button"
            onClick={() => {
              setBcHeadline("");
              setBcDetails("");
              setBcCourseId("");
              setBroadcastOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
          >
            <Megaphone className="h-3.5 w-3.5 text-amber-600" />
            Broadcast
          </button>

          <button
            type="button"
            onClick={() => {
              setImpCourseId(courses[0]?.id || "");
              setImpVenueId(venues[0]?.id || "");
              setImpTitle("");
              setImpNote("");
              setImpromptuOpen(true);
            }}
            disabled={courses.length === 0}
            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            Impromptu
          </button>
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {sessions.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
          No classes scheduled for {formatHumanDate(selectedDate)}. Use{" "}
          <strong>+ Impromptu</strong> to add a makeup class/test or{" "}
          <strong>Broadcast</strong> to send an announcement.
        </div>
      ) : (
        <div className="space-y-3">
          {sessions.map((s) => (
            <div
              key={s.key}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-500">
                      {formatTime12h(s.startTime)} – {formatTime12h(s.endTime)}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                      {s.status.replace(/_/g, " ")}
                    </span>
                  </div>
                  <h3 className="mt-1 text-base font-extrabold text-slate-900">
                    {s.courseCode}{" "}
                    <span className="text-sm font-medium text-slate-500">
                      {s.impromptuTitle || s.courseTitle}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Venue: {s.customVenueName || s.venue?.name || "TBA"}
                  </p>
                </div>

                {s.source === "impromptu" && s.impromptuId ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteImpromptu(s.impromptuId!)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                ) : null}
              </div>

              {s.source === "slot" && s.slotId ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditor(s, "venue_changed")}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-950 hover:bg-amber-100"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Change Venue
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditor(s, "cancelled")}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-900 hover:bg-rose-100"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Cancel
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditor(s, "delayed")}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1.5 text-xs font-bold text-indigo-900 hover:bg-indigo-100"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    Delay / Shift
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
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Lecturer in Class
                  </button>

                  {s.status !== "normal" ? (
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
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Revert
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {/* Action Editor Modal */}
      {editor ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
          onClick={() => setEditor(null)}
        >
          <div
            className="w-full max-w-md rounded-t-2xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-extrabold text-slate-900">
              {editor.action === "venue_changed" &&
                `Change Venue — ${editor.session.courseCode}`}
              {editor.action === "cancelled" &&
                `Cancel Class — ${editor.session.courseCode}`}
              {editor.action === "delayed" &&
                `Reschedule Time — ${editor.session.courseCode}`}
            </h3>

            {editor.action === "venue_changed" ? (
              <div className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Pick UI Campus Venue
                  </label>
                  <select
                    value={newVenueId}
                    onChange={(e) => setNewVenueId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-medium"
                  >
                    {venues.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.shortCode} — {v.name}
                      </option>
                    ))}
                    <option value="__custom__">Other / Custom Venue</option>
                  </select>
                </div>

                {newVenueId === "__custom__" ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-700">
                      Custom Venue Name
                    </label>
                    <input
                      type="text"
                      value={customVenueName}
                      onChange={(e) => setCustomVenueName(e.target.value)}
                      placeholder="e.g. Botanical Garden Annex"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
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
                      className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
                    >
                      +{m}m
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700">
                      New Start
                    </label>
                    <input
                      type="time"
                      value={newStartTime}
                      onChange={(e) => setNewStartTime(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700">
                      New End
                    </label>
                    <input
                      type="time"
                      value={newEndTime}
                      onChange={(e) => setNewEndTime(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                    />
                  </div>
                </div>
              </div>
            ) : null}

            <div className="mt-3">
              <label className="block text-xs font-bold text-slate-700">
                Note / Reason (optional)
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  editor.action === "cancelled"
                    ? "e.g. Lecturer away at Senate meeting"
                    : "e.g. SLT is occupied by 200L"
                }
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyKey === "modal_submit"}
                onClick={() =>
                  callPublish(
                    {
                      mode: "override",
                      date: selectedDate,
                      slotId: editor.session.slotId,
                      status: editor.action,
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
                      sendPush,
                    },
                    "modal_submit"
                  )
                }
                className="flex-1 rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {busyKey === "modal_submit" ? "Broadcasting..." : "Publish Alert"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Impromptu Modal */}
      {impromptuOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
          onClick={() => setImpromptuOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-t-2xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-violet-600" />
              <h3 className="text-base font-extrabold text-slate-900">
                Add Impromptu Class / Test
              </h3>
            </div>

            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Course</label>
                  <select
                    value={impCourseId}
                    onChange={(e) => setImpCourseId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Kind</label>
                  <select
                    value={impKind}
                    onChange={(e) => setImpKind(e.target.value as ImpromptuKind)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="class">Makeup Class</option>
                    <option value="test">Impromptu Test</option>
                    <option value="tutorial">Tutorial</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Title</label>
                <input
                  type="text"
                  value={impTitle}
                  onChange={(e) => setImpTitle(e.target.value)}
                  placeholder="e.g. CSC 101 Continuous Assessment 1"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Start</label>
                  <input
                    type="time"
                    value={impStart}
                    onChange={(e) => setImpStart(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">End</label>
                  <input
                    type="time"
                    value={impEnd}
                    onChange={(e) => setImpEnd(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Venue</label>
                <select
                  value={impVenueId}
                  onChange={(e) => setImpVenueId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {venues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.shortCode} — {v.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Note</label>
                <input
                  type="text"
                  value={impNote}
                  onChange={(e) => setImpNote(e.target.value)}
                  placeholder="e.g. Come with your UI ID card & calculator"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setImpromptuOpen(false)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700"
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
                      date: selectedDate,
                      courseId: impCourseId,
                      title: impTitle.trim(),
                      kind: impKind,
                      startTime: impStart,
                      endTime: impEnd,
                      venueId: impVenueId,
                      note: impNote || undefined,
                      sendPush,
                    },
                    "impromptu_submit"
                  )
                }
                className="flex-1 rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {busyKey === "impromptu_submit" ? "Publishing..." : "Publish Session"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* General Broadcast Modal */}
      {broadcastOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
          onClick={() => setBroadcastOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-t-2xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-amber-600" />
              <h3 className="text-base font-extrabold text-slate-900">
                Broadcast Class Announcement
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Send an urgent notice to everyone&apos;s phones and generate a formatted
              WhatsApp message.
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Target Audience
                </label>
                <select
                  value={bcCourseId}
                  onChange={(e) => setBcCourseId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">All CS 100L Students</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      Only {c.code} Students
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Headline</label>
                <input
                  type="text"
                  value={bcHeadline}
                  onChange={(e) => setBcHeadline(e.target.value)}
                  placeholder="e.g. CSC 101 Assignment Submission"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Message</label>
                <textarea
                  rows={3}
                  value={bcDetails}
                  onChange={(e) => setBcDetails(e.target.value)}
                  placeholder="e.g. Submit hardcopy to the Class Rep before 4:00 PM at CSC Lab."
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setBroadcastOpen(false)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  busyKey === "broadcast_submit" ||
                  bcHeadline.trim().length < 3 ||
                  bcDetails.trim().length < 3
                }
                onClick={() =>
                  callPublish(
                    {
                      mode: "general",
                      date: selectedDate,
                      headline: bcHeadline.trim(),
                      details: bcDetails.trim(),
                      courseId: bcCourseId || undefined,
                      sendPush,
                    },
                    "broadcast_submit"
                  )
                }
                className="flex-1 rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {busyKey === "broadcast_submit" ? "Sending..." : "Send Broadcast"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
