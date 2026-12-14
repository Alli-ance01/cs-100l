"use client";

import { Calendar, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ClassCard } from "@/components/ClassCard";
import { CourseFilterSheet } from "@/components/CourseFilterSheet";
import { FirebaseSetupBanner } from "@/components/FirebaseSetupBanner";
import { NowNextCard } from "@/components/NowNextCard";
import { PushAlertBar } from "@/components/PushAlertBar";
import { VenueSheet } from "@/components/VenueSheet";
import { useCourseFilter } from "@/hooks/useCourseFilter";
import { useTimetableData } from "@/hooks/useTimetableData";
import {
  formatHumanDate,
  getDateISOForWeekdayInLagosWeek,
  getLagosNowMinutes,
  getLagosTodayISO,
  resolveMergedDaySchedule,
  selectNowOrNextSession,
  SHORT_DAY_NAMES,
} from "@/lib/time";
import type { Venue } from "@/lib/types";

export default function HomePage() {
  const data = useTimetableData();
  const { selectedCourseIds, updateFilter } = useCourseFilter();

  const [todayISO, setTodayISO] = useState(() => getLagosTodayISO());
  const [nowMinutes, setNowMinutes] = useState(() => getLagosNowMinutes());
  const [selectedDay, setSelectedDay] = useState<"today" | number>("today");
  const [activeVenue, setActiveVenue] = useState<{
    venue: Venue | null;
    customVenueName?: string;
  } | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);

  // Refresh Lagos clock every 30s so Now/Next countdown stays accurate
  useEffect(() => {
    const timer = setInterval(() => {
      setTodayISO(getLagosTodayISO());
      setNowMinutes(getLagosNowMinutes());
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  const activeDateISO = useMemo(() => {
    if (selectedDay === "today") return todayISO;
    return getDateISOForWeekdayInLagosWeek(selectedDay);
  }, [selectedDay, todayISO]);

  const todaySessions = useMemo(() => {
    const merged = resolveMergedDaySchedule({
      dateISO: todayISO,
      slots: data.slots,
      overrides: data.overrides,
      impromptu: data.impromptu,
      courses: data.courses,
      venues: data.venues,
    });
    if (selectedCourseIds === null) return merged;
    const allowed = new Set(selectedCourseIds);
    return merged.filter((s) => allowed.has(s.courseId));
  }, [data.slots, data.overrides, data.impromptu, data.courses, data.venues, todayISO, selectedCourseIds]);

  const displayedSessions = useMemo(() => {
    if (activeDateISO === todayISO) return todaySessions;
    const merged = resolveMergedDaySchedule({
      dateISO: activeDateISO,
      slots: data.slots,
      overrides: data.overrides,
      impromptu: data.impromptu,
      courses: data.courses,
      venues: data.venues,
    });
    if (selectedCourseIds === null) return merged;
    const allowed = new Set(selectedCourseIds);
    return merged.filter((s) => allowed.has(s.courseId));
  }, [
    activeDateISO,
    todayISO,
    todaySessions,
    data.slots,
    data.overrides,
    data.impromptu,
    data.courses,
    data.venues,
    selectedCourseIds,
  ]);

  const nowNext = useMemo(
    () => selectNowOrNextSession(todaySessions, nowMinutes),
    [todaySessions, nowMinutes]
  );

  if (!data.configured) {
    return (
      <AppShell isOnline={data.isOnline}>
        <FirebaseSetupBanner />
      </AppShell>
    );
  }

  return (
    <AppShell isOnline={data.isOnline} alertCount={data.alerts.length}>
      <div className="space-y-4">
        <NowNextCard
          result={nowNext}
          onSelectVenue={(venue, customVenueName) =>
            setActiveVenue({ venue, customVenueName })
          }
        />

        <PushAlertBar
          selectedCourseIds={selectedCourseIds}
          totalCoursesCount={data.courses.filter((c) => c.active).length}
          onOpenFilter={() => setFilterOpen(true)}
        />

        {/* Day Switcher */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedDay("today")}
            className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
              selectedDay === "today"
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            Today
          </button>
          {[1, 2, 3, 4, 5, 6].map((dayNum) => (
            <button
              key={dayNum}
              type="button"
              onClick={() => setSelectedDay(dayNum)}
              className={`shrink-0 rounded-xl px-3 py-2 text-xs font-bold transition ${
                selectedDay === dayNum
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              {SHORT_DAY_NAMES[dayNum]}
            </button>
          ))}
        </div>

        {/* Date Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Calendar className="h-3.5 w-3.5" />
            <span>{formatHumanDate(activeDateISO)}</span>
            {activeDateISO === todayISO ? (
              <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-800">
                WAT
              </span>
            ) : null}
          </div>
          <span className="text-xs font-semibold text-slate-500">
            {displayedSessions.length}{" "}
            {displayedSessions.length === 1 ? "class" : "classes"}
          </span>
        </div>

        {/* Schedule List */}
        {data.loading ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-12 text-sm font-semibold text-slate-500">
            <RefreshCw className="h-4 w-4 animate-spin" />
            Loading live timetable...
          </div>
        ) : data.courses.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
            <h3 className="text-base font-extrabold text-slate-900">
              No Timetable Loaded Yet
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Sign in as the Class Rep to load the sample UI CS 100L timetable or add
              your department courses.
            </p>
            <Link
              href="/rep"
              className="mt-4 inline-flex items-center rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
            >
              Open Rep Console
            </Link>
          </div>
        ) : displayedSessions.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
            <p className="text-sm font-semibold text-slate-700">
              No classes scheduled for {formatHumanDate(activeDateISO)}.
            </p>
            {selectedCourseIds !== null ? (
              <button
                type="button"
                onClick={() => setFilterOpen(true)}
                className="mt-2 text-xs font-bold text-slate-900 underline"
              >
                Adjust My Courses filter
              </button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3">
            {displayedSessions.map((session) => (
              <ClassCard
                key={session.key}
                session={session}
                onSelectVenue={(venue, customVenueName) =>
                  setActiveVenue({ venue, customVenueName })
                }
              />
            ))}
          </div>
        )}
      </div>

      <VenueSheet
        venue={activeVenue?.venue ?? null}
        customVenueName={activeVenue?.customVenueName}
        onClose={() => setActiveVenue(null)}
      />

      <CourseFilterSheet
        open={filterOpen}
        courses={data.courses}
        selectedCourseIds={selectedCourseIds}
        onChange={updateFilter}
        onClose={() => setFilterOpen(false)}
      />
    </AppShell>
  );
}
