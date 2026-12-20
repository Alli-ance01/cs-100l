import { describe, expect, it } from "vitest";
import {
  addDaysToISO,
  formatDurationMinutes,
  formatTime12h,
  getAcademicWeekDatesForISO,
  getDateISOForWeekdayInLagosWeek,
  getDayOfWeekFromISO,
  getTaskDueState,
  resolveMergedDaySchedule,
  selectNowOrNextSession,
} from "../time";
import type { Course, DayOverride, ImpromptuSession, ScheduleSlot, Venue } from "../types";

const FIXTURE_VENUES: Venue[] = [
  {
    id: "science-lt",
    name: "Faculty of Science Lecture Theatre (SLT)",
    shortCode: "SLT",
    building: "Faculty of Science",
    landmarkNote: "Main Science LT",
    mapsUrl: "https://maps.google.com/?q=SLT+UI",
  },
  {
    id: "llt",
    name: "Large Lecture Theatre (LLT)",
    shortCode: "LLT",
    building: "Faculty of Science",
    landmarkNote: "Behind Chemistry block",
    mapsUrl: "https://maps.google.com/?q=LLT+UI",
  },
  {
    id: "ui-cbt",
    name: "UI CBT Centre",
    shortCode: "CBT",
    building: "Ajibode",
    landmarkNote: "CBT complex",
    mapsUrl: "https://maps.google.com/?q=CBT+UI",
  },
];

const FIXTURE_COURSES: Course[] = [
  {
    id: "csc-101",
    code: "CSC 101",
    title: "Introduction to Computer Science",
    units: 3,
    isElective: false,
    lecturer: "Dr. A. Adeyemi",
    active: true,
  },
  {
    id: "ges-101",
    code: "GES 101",
    title: "Use of English",
    units: 2,
    isElective: false,
    lecturer: "GES Coordinator",
    active: true,
  },
];

const FIXTURE_SLOTS: ScheduleSlot[] = [
  {
    id: "mon-csc101",
    dayOfWeek: 1,
    startTime: "08:00",
    endTime: "10:00",
    courseId: "csc-101",
    type: "lecture",
    defaultVenueId: "science-lt",
    lecturer: "Dr. A. Adeyemi",
    active: true,
  },
  {
    id: "mon-ges101",
    dayOfWeek: 1,
    startTime: "14:00",
    endTime: "16:00",
    courseId: "ges-101",
    type: "lecture",
    defaultVenueId: "llt",
    lecturer: "GES Coordinator",
    active: true,
  },
];

describe("time & schedule resolution", () => {
  it("parses day of week correctly (Monday = 1, Saturday = 6, Sunday = 7)", () => {
    expect(getDayOfWeekFromISO("2026-12-14")).toBe(1); // Monday
    expect(getDayOfWeekFromISO("2026-12-18")).toBe(5); // Friday
    expect(getDayOfWeekFromISO("2026-12-19")).toBe(6); // Saturday
    expect(getDayOfWeekFromISO("2026-12-20")).toBe(7); // Sunday
  });

  it("maps Sunday to the upcoming Mon-Sat week instead of last week and shifts ISO dates accurately", () => {
    expect(addDaysToISO("2026-12-20", 1)).toBe("2026-12-21");
    expect(addDaysToISO("2026-12-31", 1)).toBe("2027-01-01");

    // Sunday Dec 20, 2026 -> upcoming Mon Dec 21 .. Sat Dec 26
    const sundayWeek = getAcademicWeekDatesForISO("2026-12-20");
    expect(sundayWeek.map((d) => d.dateISO)).toEqual([
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
    ]);

    // Wednesday Dec 16, 2026 -> Mon Dec 14 .. Sat Dec 19
    const midWeek = getAcademicWeekDatesForISO("2026-12-16");
    expect(midWeek[0]?.dateISO).toBe("2026-12-14");
    expect(midWeek[5]?.dateISO).toBe("2026-12-19");

    // Lagos Sunday evening -> Monday helper points to tomorrow (Dec 21), not last Monday (Dec 14)
    const sundayEveningLagos = new Date("2026-12-20T19:00:00+01:00");
    expect(getDateISOForWeekdayInLagosWeek(1, sundayEveningLagos)).toBe("2026-12-21");
    expect(getDateISOForWeekdayInLagosWeek(6, sundayEveningLagos)).toBe("2026-12-26");
  });

  it("formats 24h time strings and human durations cleanly", () => {
    expect(formatTime12h("08:00")).toBe("8:00 AM");
    expect(formatTime12h("12:00")).toBe("12:00 PM");
    expect(formatTime12h("14:30")).toBe("2:30 PM");
    expect(formatDurationMinutes(45)).toBe("45m");
    expect(formatDurationMinutes(60)).toBe("1h");
    expect(formatDurationMinutes(85)).toBe("1h 25m");
  });

  it("merges date-specific overrides and auto-resets on other dates", () => {
    const overrides: DayOverride[] = [
      {
        id: "2026-12-14_mon-csc101",
        date: "2026-12-14",
        slotId: "mon-csc101",
        courseId: "csc-101",
        status: "venue_changed",
        newVenueId: "llt",
        reason: "SLT in use by 200L",
        updatedByUid: "rep-1",
        updatedByName: "Tunde",
        updatedByRole: "lead_rep",
        updatedAt: "2026-12-14T07:45:00.000Z",
      },
    ];

    const mondayThisWeek = resolveMergedDaySchedule({
      dateISO: "2026-12-14",
      slots: FIXTURE_SLOTS,
      overrides,
      impromptu: [],
      courses: FIXTURE_COURSES,
      venues: FIXTURE_VENUES,
    });

    const csc101Today = mondayThisWeek.find((s) => s.slotId === "mon-csc101");
    expect(csc101Today?.status).toBe("venue_changed");
    expect(csc101Today?.venue?.id).toBe("llt");
    expect(csc101Today?.originalVenue?.id).toBe("science-lt");

    // Next Monday (2026-12-21) automatically resets to normal
    const nextMonday = resolveMergedDaySchedule({
      dateISO: "2026-12-21",
      slots: FIXTURE_SLOTS,
      overrides,
      impromptu: [],
      courses: FIXTURE_COURSES,
      venues: FIXTURE_VENUES,
    });

    const csc101NextWeek = nextMonday.find((s) => s.slotId === "mon-csc101");
    expect(csc101NextWeek?.status).toBe("normal");
    expect(csc101NextWeek?.venue?.id).toBe("science-lt");
  });

  it("includes impromptu sessions sorted chronologically", () => {
    const impromptu: ImpromptuSession[] = [
      {
        id: "imp-1",
        date: "2026-12-14",
        courseId: "csc-101",
        title: "Impromptu CA Test",
        kind: "test",
        startTime: "16:30",
        endTime: "17:30",
        venueId: "ui-cbt",
        updatedByUid: "rep-1",
        updatedByName: "Tunde",
        updatedByRole: "lead_rep",
        updatedAt: "2026-12-14T10:00:00.000Z",
      },
    ];

    const sessions = resolveMergedDaySchedule({
      dateISO: "2026-12-14",
      slots: FIXTURE_SLOTS,
      overrides: [],
      impromptu,
      courses: FIXTURE_COURSES,
      venues: FIXTURE_VENUES,
    });

    expect(sessions[sessions.length - 1]?.status).toBe("impromptu");
    expect(sessions[sessions.length - 1]?.impromptuTitle).toBe("Impromptu CA Test");
  });

  it("renders posted non-impromptu classes as virtual_link or normal instead of impromptu", () => {
    const posted: ImpromptuSession[] = [
      {
        id: "sched-v",
        date: "2026-12-14",
        courseId: "csc-101",
        title: "Regular Zoom Lecture",
        kind: "class",
        isImpromptu: false,
        deliveryMode: "virtual",
        platform: "zoom",
        meetingUrl: "https://zoom.us/j/123",
        startTime: "10:00",
        endTime: "12:00",
        updatedByUid: "rep-1",
        updatedByName: "Tunde",
        updatedByRole: "lead_rep",
        updatedAt: "2026-12-14T08:00:00.000Z",
      },
      {
        id: "sched-p",
        date: "2026-12-14",
        courseId: "ges-101",
        title: "Regular Physical Class",
        kind: "class",
        isImpromptu: false,
        deliveryMode: "physical",
        venueId: "llt",
        startTime: "16:00",
        endTime: "17:00",
        updatedByUid: "rep-1",
        updatedByName: "Tunde",
        updatedByRole: "lead_rep",
        updatedAt: "2026-12-14T08:00:00.000Z",
      },
    ];

    const sessions = resolveMergedDaySchedule({
      dateISO: "2026-12-14",
      slots: [],
      overrides: [],
      impromptu: posted,
      courses: FIXTURE_COURSES,
      venues: FIXTURE_VENUES,
    });

    expect(sessions[0]?.status).toBe("virtual_link");
    expect(sessions[0]?.isImpromptu).toBe(false);
    expect(sessions[1]?.status).toBe("normal");
    expect(sessions[1]?.isImpromptu).toBe(false);
  });

  it("treats posted classes with isImpromptu=false as scheduled or virtual link instead of impromptu", () => {
    const posted: ImpromptuSession[] = [
      {
        id: "sched-virtual",
        date: "2026-12-14",
        courseId: "csc-101",
        title: "Week 3 Zoom Lecture",
        kind: "class",
        isImpromptu: false,
        deliveryMode: "virtual",
        platform: "zoom",
        meetingUrl: "https://zoom.us/j/123",
        startTime: "10:00",
        endTime: "12:00",
        updatedByUid: "rep-1",
        updatedByName: "Tunde",
        updatedByRole: "lead_rep",
        updatedAt: "2026-12-14T08:00:00.000Z",
      },
      {
        id: "sched-phys",
        date: "2026-12-14",
        courseId: "ges-101",
        title: "Use of English Lecture",
        kind: "class",
        isImpromptu: false,
        deliveryMode: "physical",
        venueId: "llt",
        startTime: "12:00",
        endTime: "13:00",
        updatedByUid: "rep-1",
        updatedByName: "Tunde",
        updatedByRole: "lead_rep",
        updatedAt: "2026-12-14T08:00:00.000Z",
      },
    ];

    const sessions = resolveMergedDaySchedule({
      dateISO: "2026-12-14",
      slots: [],
      overrides: [],
      impromptu: posted,
      courses: FIXTURE_COURSES,
      venues: FIXTURE_VENUES,
    });

    expect(sessions[0]?.status).toBe("virtual_link");
    expect(sessions[0]?.isImpromptu).toBe(false);
    expect(sessions[1]?.status).toBe("normal");
    expect(sessions[1]?.isImpromptu).toBe(false);
  });

  it("selects ongoing or next upcoming non-cancelled class", () => {
    const sessions = resolveMergedDaySchedule({
      dateISO: "2026-12-14",
      slots: FIXTURE_SLOTS,
      overrides: [],
      impromptu: [],
      courses: FIXTURE_COURSES,
      venues: FIXTURE_VENUES,
    });

    const ongoing = selectNowOrNextSession(sessions, 510);
    expect(ongoing.kind).toBe("ongoing");
    expect(ongoing.session?.courseCode).toBe("CSC 101");
    expect(ongoing.minutesDelta).toBe(90);

    const next = selectNowOrNextSession(sessions, 750);
    expect(next.kind).toBe("next");
    expect(next.session?.courseCode).toBe("GES 101");
    expect(next.minutesDelta).toBe(90);
  });

  it("computes WAT deadline countdown states for assignments & LMS tasks", () => {
    const now = new Date("2026-12-14T12:00:00+01:00");
    const urgent = getTaskDueState("2026-12-14", "16:30", now);
    expect(urgent.overdue).toBe(false);
    expect(urgent.urgent).toBe(true);
    expect(urgent.label).toBe("Due in 4h 30m");

    const overdue = getTaskDueState("2026-12-13", "23:59", now);
    expect(overdue.overdue).toBe(true);
    expect(overdue.label).toBe("Past due");
  });
});
