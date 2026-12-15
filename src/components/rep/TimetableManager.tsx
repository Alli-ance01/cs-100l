"use client";

import { deleteDoc, doc, setDoc } from "firebase/firestore";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { Toggle } from "@/components/ui/Toggle";
import { getFriendlyErrorMessage } from "@/lib/errors";
import { getFirebaseClient } from "@/lib/firebase-client";
import { getPlatformLabel, PLATFORM_LABELS } from "@/lib/platforms";
import { DAY_NAMES, formatTime12h } from "@/lib/time";
import type {
  Course,
  DeliveryMode,
  ScheduleSlot,
  SessionType,
  Venue,
  VirtualPlatform,
} from "@/lib/types";

interface TimetableManagerProps {
  courses: Course[];
  venues: Venue[];
  slots: ScheduleSlot[];
}

export function TimetableManager({ courses, venues, slots }: TimetableManagerProps) {
  const toast = useToast();
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [lecturer, setLecturer] = useState("");
  const [isElective, setIsElective] = useState(false);
  const [savingCourse, setSavingCourse] = useState(false);
  const [savingSlot, setSavingSlot] = useState(false);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  const [slotDay, setSlotDay] = useState(1);
  const [slotCourseId, setSlotCourseId] = useState(courses[0]?.id || "");
  const [slotVenueId, setSlotVenueId] = useState(venues[0]?.id || "");
  const [slotStart, setSlotStart] = useState("08:00");
  const [slotEnd, setSlotEnd] = useState("10:00");
  const [slotType, setSlotType] = useState<SessionType>("lecture");
  const [slotMode, setSlotMode] = useState<DeliveryMode>("virtual");
  const [slotPlatform, setSlotPlatform] = useState<VirtualPlatform>("zoom");
  const [slotMeetingUrl, setSlotMeetingUrl] = useState("");
  const [slotMeetingCode, setSlotMeetingCode] = useState("");

  const handleAddCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = getFirebaseClient();
    if (!client || !code.trim() || !title.trim()) return;
    setSavingCourse(true);
    try {
      const normalizedCode = code.trim().toUpperCase();
      const id = code.trim().toLowerCase().replace(/\s+/g, "-");
      await setDoc(doc(client.db, "courses", id), {
        code: normalizedCode,
        title: title.trim(),
        units: 3,
        isElective,
        lecturer: lecturer.trim() || "TBA",
        active: true,
      });
      setCode("");
      setTitle("");
      setLecturer("");
      setIsElective(false);
      toast.success(`Saved course ${normalizedCode}!`);
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "Could not save course."));
    } finally {
      setSavingCourse(false);
    }
  };

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = getFirebaseClient();
    const effectiveCourse = slotCourseId || courses[0]?.id;
    const effectiveVenue = slotVenueId || venues[0]?.id || "";
    if (!client || !effectiveCourse) return;

    setSavingSlot(true);
    try {
      const id = `d${slotDay}-${effectiveCourse}-${slotStart.replace(":", "")}`;
      await setDoc(doc(client.db, "scheduleSlots", id), {
        dayOfWeek: slotDay,
        startTime: slotStart,
        endTime: slotEnd,
        courseId: effectiveCourse,
        type: slotType,
        defaultVenueId: slotMode === "physical" ? effectiveVenue : "",
        deliveryMode: slotMode,
        ...(slotMode === "virtual" ? { platform: slotPlatform } : {}),
        ...(slotMode === "virtual" && slotMeetingUrl.trim()
          ? { meetingUrl: slotMeetingUrl.trim() }
          : {}),
        ...(slotMode === "virtual" && slotMeetingCode.trim()
          ? { meetingCode: slotMeetingCode.trim() }
          : {}),
        lecturer: courses.find((c) => c.id === effectiveCourse)?.lecturer || "",
        active: true,
      });
      setSlotMeetingUrl("");
      setSlotMeetingCode("");
      toast.success("Lecture slot added to weekly timetable!");
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "Could not add lecture slot."));
    } finally {
      setSavingSlot(false);
    }
  };

  const handleDeleteSlot = async (slotId: string) => {
    const key = `slot_${slotId}`;
    if (confirmDeleteKey !== key) {
      setConfirmDeleteKey(key);
      setTimeout(() => setConfirmDeleteKey((c) => (c === key ? null : c)), 3500);
      return;
    }
    const client = getFirebaseClient();
    if (!client) return;
    try {
      await deleteDoc(doc(client.db, "scheduleSlots", slotId));
      setConfirmDeleteKey(null);
      toast.success("Slot removed.");
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "Could not delete slot."));
    }
  };

  const handleDeleteCourse = async (courseId: string) => {
    const key = `course_${courseId}`;
    if (confirmDeleteKey !== key) {
      setConfirmDeleteKey(key);
      setTimeout(() => setConfirmDeleteKey((c) => (c === key ? null : c)), 3500);
      return;
    }
    const client = getFirebaseClient();
    if (!client) return;
    try {
      await deleteDoc(doc(client.db, "courses", courseId));
      setConfirmDeleteKey(null);
      toast.success("Course removed.");
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "Could not delete course."));
    }
  };

  const loadCourseForEdit = (c: Course) => {
    setCode(c.code);
    setTitle(c.title);
    setLecturer(c.lecturer);
    setIsElective(c.isElective);
  };

  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const venueMap = new Map(venues.map((v) => [v.id, v]));

  return (
    <div className="space-y-6">
      {/* Add Course */}
      <form
        onSubmit={handleAddCourse}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
      >
        <h3 className="text-sm font-extrabold text-slate-900">Add / Update Course</h3>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Code (e.g. CSC 103)"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Course Title"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
            required
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <input
            type="text"
            value={lecturer}
            onChange={(e) => setLecturer(e.target.value)}
            placeholder="Lecturer name (optional)"
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <Toggle
            size="sm"
            checked={isElective}
            onChange={setIsElective}
            label="Elective"
          />
          <button
            type="submit"
            disabled={savingCourse}
            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50"
          >
            {savingCourse ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            {savingCourse ? "Saving..." : "Save Course"}
          </button>
        </div>
      </form>

      {/* Add Weekly Slot */}
      <form
        onSubmit={handleAddSlot}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-900">
            Add Weekly Lecture Slot
          </h3>
          <div className="flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setSlotMode("virtual")}
              className={`rounded-md px-2.5 py-1 ${
                slotMode === "virtual" ? "bg-slate-900 text-white" : "text-slate-600"
              }`}
            >
              Virtual
            </button>
            <button
              type="button"
              onClick={() => setSlotMode("physical")}
              className={`rounded-md px-2.5 py-1 ${
                slotMode === "physical" ? "bg-slate-900 text-white" : "text-slate-600"
              }`}
            >
              Physical
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <select
            value={slotDay}
            onChange={(e) => setSlotDay(Number(e.target.value))}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            {[1, 2, 3, 4, 5, 6].map((d) => (
              <option key={d} value={d}>
                {DAY_NAMES[d]}
              </option>
            ))}
          </select>

          <select
            value={slotCourseId || courses[0]?.id || ""}
            onChange={(e) => setSlotCourseId(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code}
              </option>
            ))}
          </select>

          <select
            value={slotType}
            onChange={(e) => setSlotType(e.target.value as SessionType)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="lecture">Lecture</option>
            <option value="practical">Practical</option>
            <option value="tutorial">Tutorial</option>
          </select>

          <input
            type="time"
            value={slotStart}
            onChange={(e) => setSlotStart(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
          />
          <input
            type="time"
            value={slotEnd}
            onChange={(e) => setSlotEnd(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
          />

          {slotMode === "virtual" ? (
            <select
              value={slotPlatform}
              onChange={(e) => setSlotPlatform(e.target.value as VirtualPlatform)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {(Object.keys(PLATFORM_LABELS) as VirtualPlatform[]).map((p) => (
                <option key={p} value={p}>
                  {PLATFORM_LABELS[p]}
                </option>
              ))}
            </select>
          ) : (
            <select
              value={slotVenueId || venues[0]?.id || ""}
              onChange={(e) => setSlotVenueId(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.shortCode}
                </option>
              ))}
            </select>
          )}
        </div>

        {slotMode === "virtual" ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="url"
              value={slotMeetingUrl}
              onChange={(e) => setSlotMeetingUrl(e.target.value)}
              placeholder="Recurring Zoom / LMS URL (optional)"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={slotMeetingCode}
              onChange={(e) => setSlotMeetingCode(e.target.value)}
              placeholder="Meeting ID / Passcode (optional)"
              className="rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
            />
          </div>
        ) : null}

        <button
          type="submit"
          disabled={savingSlot || courses.length === 0}
          className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
        >
          {savingSlot ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Plus className="h-3.5 w-3.5" />
          )}
          {savingSlot ? "Adding..." : "Add Slot"}
        </button>
      </form>

      {/* Existing Courses */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Courses ({courses.length}) — tap to edit
        </h3>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {courses.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            >
              <button
                type="button"
                onClick={() => loadCourseForEdit(c)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="font-extrabold text-slate-900">
                  {c.code}{" "}
                  {c.isElective ? (
                    <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                      Elective
                    </span>
                  ) : null}
                </div>
                <div className="truncate text-slate-500">{c.title}</div>
              </button>
              <button
                type="button"
                onClick={() => handleDeleteCourse(c.id)}
                className={`ml-2 inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold ${
                  confirmDeleteKey === `course_${c.id}`
                    ? "bg-rose-600 text-white"
                    : "text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                }`}
                aria-label={`Delete ${c.code}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {confirmDeleteKey === `course_${c.id}` ? "Confirm?" : null}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Existing Slots */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Active Weekly Slots ({slots.length})
        </h3>
        {slots
          .slice()
          .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime))
          .map((slot) => (
            <div
              key={slot.id}
              className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs"
            >
              <div>
                <span className="font-bold text-slate-900">
                  {DAY_NAMES[slot.dayOfWeek]}
                </span>{" "}
                ·{" "}
                <span className="font-mono text-slate-600">
                  {formatTime12h(slot.startTime)}–{formatTime12h(slot.endTime)}
                </span>{" "}
                ·{" "}
                <strong className="text-slate-900">
                  {courseMap.get(slot.courseId)?.code || slot.courseId}
                </strong>{" "}
                @{" "}
                {slot.deliveryMode === "virtual"
                  ? getPlatformLabel(slot.platform)
                  : venueMap.get(slot.defaultVenueId)?.shortCode || slot.defaultVenueId}
              </div>

              <button
                type="button"
                onClick={() => handleDeleteSlot(slot.id)}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold ${
                  confirmDeleteKey === `slot_${slot.id}`
                    ? "bg-rose-600 text-white"
                    : "text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                }`}
                aria-label="Delete slot"
              >
                <Trash2 className="h-4 w-4" />
                {confirmDeleteKey === `slot_${slot.id}` ? "Confirm?" : null}
              </button>
            </div>
          ))}
      </div>
    </div>
  );
}
