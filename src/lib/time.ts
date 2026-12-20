import type {
  Course,
  DayOverride,
  ImpromptuSession,
  MergedClassSession,
  ScheduleSlot,
  Venue,
} from "./types";

export const LAGOS_TIMEZONE = "Africa/Lagos";

export const DAY_NAMES: Record<number, string> = {
  1: "Monday",
  2: "Tuesday",
  3: "Wednesday",
  4: "Thursday",
  5: "Friday",
  6: "Saturday",
  7: "Sunday",
};

export const SHORT_DAY_NAMES: Record<number, string> = {
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
  7: "Sun",
};

/**
 * Returns the current date string (YYYY-MM-DD) in Africa/Lagos (WAT, UTC+1).
 */
export function getLagosTodayISO(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: LAGOS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Returns minutes since midnight (0..1439) in Africa/Lagos.
 */
export function getLagosNowMinutes(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: LAGOS_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return (hour % 24) * 60 + minute;
}

/**
 * Parses YYYY-MM-DD and returns 1 (Mon) .. 7 (Sun).
 */
export function getDayOfWeekFromISO(dateISO: string): number {
  const [y, m, d] = dateISO.split("-").map(Number);
  const utcDate = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const jsDay = utcDate.getUTCDay(); // 0=Sun..6=Sat
  return jsDay === 0 ? 7 : jsDay;
}

/**
 * Adds (or subtracts) calendar days to a YYYY-MM-DD string using pure UTC date math.
 */
export function addDaysToISO(dateISO: string, days: number): string {
  const [y, m, d] = dateISO.split("-").map(Number);
  const target = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + days));
  return target.toISOString().slice(0, 10);
}

/**
 * Returns Mon..Sat dates for the academic week containing `anchorDateISO`.
 * On Sunday (day 7), returns the UPCOMING Mon..Sat week instead of the past week.
 */
export function getAcademicWeekDatesForISO(
  anchorDateISO: string
): Array<{ dayOfWeek: number; dateISO: string; dayNumber: number }> {
  const currentDay = getDayOfWeekFromISO(anchorDateISO);
  // Sunday (7) -> Monday is +1 day; Mon..Sat (1..6) -> Monday is -(currentDay - 1) days
  const mondayOffset = currentDay === 7 ? 1 : 1 - currentDay;
  const mondayISO = addDaysToISO(anchorDateISO, mondayOffset);

  return [1, 2, 3, 4, 5, 6].map((dayOfWeek) => {
    const dateISO = addDaysToISO(mondayISO, dayOfWeek - 1);
    const dayNumber = Number(dateISO.slice(8, 10));
    return { dayOfWeek, dateISO, dayNumber };
  });
}

/**
 * Returns the YYYY-MM-DD date in the active academic Lagos week for a given dayOfWeek (1..6).
 * On Sunday, returns the upcoming Mon..Sat week rather than last week.
 */
export function getDateISOForWeekdayInLagosWeek(
  targetDayOfWeek: number,
  referenceNow: Date = new Date()
): string {
  const todayISO = getLagosTodayISO(referenceNow);
  const currentDay = getDayOfWeekFromISO(todayISO);
  const diff = currentDay === 7 ? targetDayOfWeek : targetDayOfWeek - currentDay;
  return addDaysToISO(todayISO, diff);
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function minutesToTime24(totalMinutes: number): string {
  const clamped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatTime12h(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(":").map(Number);
  if (Number.isNaN(hRaw) || Number.isNaN(mRaw)) return hhmm;
  const period = hRaw >= 12 ? "PM" : "AM";
  const h12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  return `${h12}:${String(mRaw).padStart(2, "0")} ${period}`;
}

export function formatDurationMinutes(totalMins: number): string {
  const mins = Math.max(0, Math.round(totalMins));
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${hrs}h` : `${hrs}h ${rem}m`;
}

export function getLagosClock12h(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: LAGOS_TIMEZONE,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(now);
}

/**
 * Computes a concise deadline label in WAT (Africa/Lagos, UTC+1) for tasks/assignments.
 */
export function getTaskDueState(
  dueDate: string,
  dueTime: string = "23:59",
  now: Date = new Date()
): { overdue: boolean; urgent: boolean; label: string } {
  // Parse WAT (UTC+01:00) deadline unambiguously
  const dueMs = new Date(`${dueDate}T${dueTime}:00+01:00`).getTime();
  if (Number.isNaN(dueMs)) {
    return { overdue: false, urgent: false, label: formatHumanDate(dueDate) };
  }
  const diffMin = Math.round((dueMs - now.getTime()) / 60_000);
  if (diffMin < 0) {
    return { overdue: true, urgent: false, label: "Past due" };
  }
  if (diffMin < 60) {
    return { overdue: false, urgent: true, label: `Due in ${Math.max(1, diffMin)}m` };
  }
  if (diffMin < 24 * 60) {
    return {
      overdue: false,
      urgent: true,
      label: `Due in ${formatDurationMinutes(diffMin)}`,
    };
  }
  const days = Math.ceil(diffMin / (24 * 60));
  if (days === 1) {
    return { overdue: false, urgent: true, label: "Due tomorrow" };
  }
  return { overdue: false, urgent: days <= 2, label: `Due in ${days} days` };
}

export function formatHumanDate(dateISO: string): string {
  const [y, m, d] = dateISO.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(dt);
}

export function formatRelativeTime(isoString?: string, now: Date = new Date()): string {
  if (!isoString) return "";
  const diffSec = Math.max(0, Math.floor((now.getTime() - new Date(isoString).getTime()) / 1000));
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

/**
 * Merges base weekly schedule slots, date-specific overrides, and impromptu sessions
 * for a given dateISO (YYYY-MM-DD). Overrides for other dates are ignored automatically.
 */
export function resolveMergedDaySchedule(params: {
  dateISO: string;
  slots: ScheduleSlot[];
  overrides: DayOverride[];
  impromptu: ImpromptuSession[];
  courses: Course[];
  venues: Venue[];
}): MergedClassSession[] {
  const { dateISO, slots, overrides, impromptu, courses, venues } = params;
  const dayOfWeek = getDayOfWeekFromISO(dateISO);

  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const venueMap = new Map(venues.map((v) => [v.id, v]));
  const overrideBySlot = new Map(
    overrides.filter((o) => o.date === dateISO).map((o) => [o.slotId, o])
  );

  const mergedSlots: MergedClassSession[] = slots
    .filter((slot) => slot.active && slot.dayOfWeek === dayOfWeek)
    .map((slot) => {
      const course = courseMap.get(slot.courseId);
      const originalVenue = venueMap.get(slot.defaultVenueId) ?? null;
      const override = overrideBySlot.get(slot.id);

      const status = override ? override.status : "normal";
      const resolvedVenue =
        override?.newVenueId ? (venueMap.get(override.newVenueId) ?? originalVenue) : originalVenue;

      const startTime = override?.newStartTime || slot.startTime;
      const endTime = override?.newEndTime || slot.endTime;

      const meetingUrl = override?.meetingUrl || slot.meetingUrl;
      const meetingCode = override?.meetingCode || slot.meetingCode;
      const platform = override?.platform || slot.platform;
      const deliveryMode =
        override?.deliveryMode ||
        (override?.status === "virtual_link" || meetingUrl
          ? "virtual"
          : slot.deliveryMode || "physical");

      return {
        key: slot.id,
        source: "slot",
        slotId: slot.id,
        date: dateISO,
        courseId: slot.courseId,
        courseCode: course?.code ?? slot.courseId.toUpperCase(),
        courseTitle: course?.title ?? "Course",
        isElective: course?.isElective ?? false,
        sessionType: slot.type,
        deliveryMode,
        platform,
        meetingUrl,
        meetingCode,
        startTime,
        endTime,
        originalStartTime: slot.startTime,
        originalEndTime: slot.endTime,
        status,
        venue: override?.customVenueName ? null : resolvedVenue,
        customVenueName: override?.customVenueName,
        originalVenue,
        lecturer: slot.lecturer || course?.lecturer || "TBA",
        reason: override?.reason,
        updatedByName: override?.updatedByName,
        updatedByRole: override?.updatedByRole,
        updatedByCohortLabel: override?.updatedByCohortLabel,
        updatedAt: override?.updatedAt,
      };
    });

  const mergedImpromptu: MergedClassSession[] = impromptu
    .filter((item) => item.date === dateISO)
    .map((item) => {
      const course = courseMap.get(item.courseId);
      const resolvedVenue = item.venueId ? (venueMap.get(item.venueId) ?? null) : null;
      const deliveryMode =
        item.deliveryMode || (item.meetingUrl ? "virtual" : "physical");
      const isImpromptu = item.isImpromptu !== false;
      const resolvedStatus = isImpromptu
        ? "impromptu"
        : deliveryMode === "virtual" || Boolean(item.meetingUrl)
        ? "virtual_link"
        : "normal";

      return {
        key: `impromptu_${item.id}`,
        source: "impromptu",
        impromptuId: item.id,
        date: dateISO,
        courseId: item.courseId,
        courseCode: course?.code ?? item.courseId.toUpperCase(),
        courseTitle: course?.title ?? "Special Session",
        isElective: course?.isElective ?? false,
        sessionType: item.kind,
        deliveryMode,
        platform: item.platform,
        meetingUrl: item.meetingUrl,
        meetingCode: item.meetingCode,
        startTime: item.startTime,
        endTime: item.endTime,
        originalStartTime: item.startTime,
        originalEndTime: item.endTime,
        status: resolvedStatus,
        venue: item.customVenueName ? null : resolvedVenue,
        customVenueName: item.customVenueName,
        originalVenue: resolvedVenue,
        lecturer: course?.lecturer || "Course Rep Notice",
        reason: item.note,
        impromptuTitle: item.title,
        isImpromptu,
        updatedByName: item.updatedByName,
        updatedByRole: item.updatedByRole,
        updatedByCohortLabel: item.updatedByCohortLabel,
        updatedAt: item.updatedAt,
      };
    });

  return [...mergedSlots, ...mergedImpromptu].sort(
    (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)
  );
}

export interface NowNextResult {
  kind: "ongoing" | "next" | "done" | "empty";
  session: MergedClassSession | null;
  minutesDelta: number;
}

/**
 * Picks the currently ongoing or next upcoming non-cancelled class for today.
 */
export function selectNowOrNextSession(
  sessions: MergedClassSession[],
  nowMinutes: number
): NowNextResult {
  if (sessions.length === 0) {
    return { kind: "empty", session: null, minutesDelta: 0 };
  }

  const active = sessions.filter((s) => s.status !== "cancelled");
  const pool = active.length > 0 ? active : sessions;

  const ongoing = pool.find((s) => {
    const start = timeToMinutes(s.startTime);
    const end = timeToMinutes(s.endTime);
    return nowMinutes >= start && nowMinutes < end;
  });

  if (ongoing) {
    return {
      kind: "ongoing",
      session: ongoing,
      minutesDelta: Math.max(0, timeToMinutes(ongoing.endTime) - nowMinutes),
    };
  }

  const next = pool.find((s) => timeToMinutes(s.startTime) > nowMinutes);
  if (next) {
    return {
      kind: "next",
      session: next,
      minutesDelta: Math.max(0, timeToMinutes(next.startTime) - nowMinutes),
    };
  }

  return { kind: "done", session: null, minutesDelta: 0 };
}
