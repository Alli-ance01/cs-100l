"use client";

import { Bell, Check, ChevronLeft, ChevronRight, Pin } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ClassCard } from "@/components/ClassCard";
import { CourseFilterSheet } from "@/components/CourseFilterSheet";
import { FirebaseSetupBanner } from "@/components/FirebaseSetupBanner";
import { NowNextCard } from "@/components/NowNextCard";
import { PushAlertBar } from "@/components/PushAlertBar";
import { useToast } from "@/components/ToastProvider";
import { CustomDatePicker } from "@/components/ui/CustomDatePicker";
import { SkeletonList } from "@/components/ui/SkeletonList";
import { VenueSheet } from "@/components/VenueSheet";
import { WelcomeOnboardingModal } from "@/components/WelcomeOnboardingModal";
import { useCourseFilter } from "@/hooks/useCourseFilter";
import { usePersonalTasks } from "@/hooks/usePersonalTasks";
import { useTimetableData } from "@/hooks/useTimetableData";
import { useUnreadAlerts } from "@/hooks/useUnreadAlerts";
import {
  addDaysToISO,
  formatHumanDate,
  formatRelativeTime,
  getAcademicWeekDatesForISO,
  getDayOfWeekFromISO,
  getLagosClock12h,
  getLagosNowMinutes,
  getLagosTodayISO,
  getTaskDueState,
  resolveMergedDaySchedule,
  selectNowOrNextSession,
  SHORT_DAY_NAMES,
  timeToMinutes,
} from "@/lib/time";
import type { Venue } from "@/lib/types";

export default function HomePage() {
  const data = useTimetableData();
  const toast = useToast();
  const { selectedCourseIds, updateFilter } = useCourseFilter();
  const { doneSet, openPersonalCount, toggleClassTaskDone } = usePersonalTasks();
  const { unreadCount } = useUnreadAlerts(data.alerts);

  const [todayISO, setTodayISO] = useState(() => getLagosTodayISO());
  const [nowMinutes, setNowMinutes] = useState(() => getLagosNowMinutes());
  const [clockLabel, setClockLabel] = useState(() => getLagosClock12h());
  const [selectedDateISO, setSelectedDateISO] = useState(() => getLagosTodayISO());
  const [activeVenue, setActiveVenue] = useState<{
    venue: Venue | null;
    customVenueName?: string;
  } | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);

  // Support deep link from Web Push notification: /?date=YYYY-MM-DD
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const dateParam = params.get("date");
    if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      queueMicrotask(() => setSelectedDateISO(dateParam));
    }
  }, []);

  // Refresh Lagos clock every 30s so Now/Next countdown stays accurate
  useEffect(() => {
    const timer = setInterval(() => {
      setTodayISO(getLagosTodayISO());
      setNowMinutes(getLagosNowMinutes());
      setClockLabel(getLagosClock12h());
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  const todayDow = useMemo(() => getDayOfWeekFromISO(todayISO), [todayISO]);
  const activeDateISO = selectedDateISO;

  // Academic Mon..Sat week pills for the currently viewed date (on Sunday -> upcoming Mon..Sat!)
  const weekDays = useMemo(
    () => getAcademicWeekDatesForISO(selectedDateISO),
    [selectedDateISO]
  );

  // Exact YYYY-MM-DD dates that have active live overrides or posted classes
  const datesWithAlerts = useMemo(() => {
    const flagged = new Set<string>();
    data.overrides.forEach((o) => {
      if (o.status !== "normal") flagged.add(o.date);
    });
    data.impromptu.forEach((imp) => {
      flagged.add(imp.date);
    });
    return flagged;
  }, [data.overrides, data.impromptu]);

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
  }, [
    data.slots,
    data.overrides,
    data.impromptu,
    data.courses,
    data.venues,
    todayISO,
    selectedCourseIds,
  ]);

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

  // Top highlight notice: prefer today's latest alert, otherwise latest pinned notice
  const highlightNotice = useMemo(() => {
    return (
      data.alerts.find((a) => a.date === todayISO) ||
      data.alerts.find((a) => a.pinned) ||
      null
    );
  }, [data.alerts, todayISO]);

  // Upcoming non-overdue, non-completed tasks for nav badge + urgent task reminder strip
  const upcomingTasks = useMemo(() => {
    const allowed = selectedCourseIds ? new Set(selectedCourseIds) : null;
    return data.tasks.filter((t) => {
      if (doneSet.has(t.id)) return false;
      if (allowed && !allowed.has(t.courseId)) return false;
      return !getTaskDueState(t.dueDate, t.dueTime).overdue;
    });
  }, [data.tasks, selectedCourseIds, doneSet]);

  const urgentTask = useMemo(
    () =>
      upcomingTasks.find((t) => getTaskDueState(t.dueDate, t.dueTime).urgent) || null,
    [upcomingTasks]
  );

  const handlePreviewNextDay = () => {
    // Saturday -> jump to Monday (+2); Sunday or Mon–Fri -> jump to tomorrow (+1)
    const offset = todayDow === 6 ? 2 : 1;
    setSelectedDateISO(addDaysToISO(todayISO, offset));
  };

  if (!data.configured) {
    return (
      <AppShell isOnline={data.isOnline}>
        <FirebaseSetupBanner />
      </AppShell>
    );
  }

  return (
    <AppShell
      isOnline={data.isOnline}
      unreadAlertCount={unreadCount}
      upcomingTaskCount={upcomingTasks.length + openPersonalCount}
    >
      <div className="space-y-4">
        <NowNextCard
          result={nowNext}
          nowMinutes={nowMinutes}
          clockLabel={clockLabel}
          onSelectVenue={(venue, customVenueName) =>
            setActiveVenue({ venue, customVenueName })
          }
          onPreviewTomorrow={handlePreviewNextDay}
        />

        {highlightNotice || urgentTask ? (
          <div className="cs-surface divide-y divide-slate-100 overflow-hidden rounded-2xl dark:divide-white/[0.06]">
            {highlightNotice ? (
              <Link
                href="/updates"
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400/20 text-amber-700 dark:bg-amber-400/15 dark:text-amber-400">
                    {highlightNotice.date === todayISO ? (
                      <Bell className="h-3.5 w-3.5" />
                    ) : (
                      <Pin className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                      {highlightNotice.headline}
                    </div>
                    <div className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {highlightNotice.date === todayISO ? "Today" : "Pinned"} ·{" "}
                      {highlightNotice.createdByName} ·{" "}
                      {formatRelativeTime(highlightNotice.createdAt)}
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              </Link>
            ) : null}

            {urgentTask ? (
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 transition hover:bg-slate-50 dark:hover:bg-slate-800/60">
                <button
                  type="button"
                  onClick={() => {
                    toggleClassTaskDone(urgentTask.id);
                    toast.success(`Completed "${urgentTask.title}"!`);
                  }}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-rose-300/80 bg-rose-500/10 text-rose-600 transition hover:bg-emerald-600 hover:border-emerald-600 hover:text-white active:scale-95 dark:border-rose-500/35 dark:text-rose-400"
                  title="Mark task done"
                  aria-label={`Mark ${urgentTask.title} as done`}
                >
                  <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                </button>
                <Link href="/tasks" className="flex min-w-0 flex-1 items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                      {urgentTask.courseCode}: {urgentTask.title}
                    </div>
                    <div className="truncate text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                      {getTaskDueState(urgentTask.dueDate, urgentTask.dueTime).label} · Tap
                      to view tasks
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                </Link>
              </div>
            ) : null}
          </div>
        ) : null}

        <PushAlertBar
          selectedCourseIds={selectedCourseIds}
          totalCoursesCount={data.courses.filter((c) => c.active).length}
          onOpenFilter={() => setFilterOpen(true)}
        />

        {/* Day Switcher (Mon–Sat of selected week; on Sunday shows upcoming Mon–Sat) */}
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedDateISO(todayISO)}
            className={`relative shrink-0 rounded-xl px-3.5 py-2 text-[12.5px] font-semibold transition active:scale-95 ${
              activeDateISO === todayISO
                ? "bg-slate-900 text-white shadow-xs dark:bg-amber-400 dark:text-slate-950"
                : "border border-slate-200/80 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-slate-300 dark:hover:bg-white/[0.07]"
            }`}
          >
            Today
            {datesWithAlerts.has(todayISO) ? (
              <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-amber-400 dark:bg-slate-950" />
            ) : null}
          </button>
          {weekDays.map((day) => {
            const isActive = activeDateISO === day.dateISO;
            const hasAlert = datesWithAlerts.has(day.dateISO);
            return (
              <button
                key={day.dateISO}
                type="button"
                onClick={() => setSelectedDateISO(day.dateISO)}
                className={`relative shrink-0 rounded-xl px-3 py-2 text-[12.5px] font-semibold transition active:scale-95 ${
                  isActive
                    ? "bg-slate-900 text-white shadow-xs dark:bg-amber-400 dark:text-slate-950"
                    : "border border-slate-200/80 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-slate-300 dark:hover:bg-white/[0.07]"
                }`}
              >
                <span>{SHORT_DAY_NAMES[day.dayOfWeek]}</span>
                <span
                  className={`ml-1 font-mono text-[10.5px] ${
                    isActive ? "opacity-75" : "text-slate-400 dark:text-slate-500"
                  }`}
                >
                  {day.dayNumber}
                </span>
                {hasAlert ? (
                  <span
                    className={`ml-1.5 inline-block h-1.5 w-1.5 rounded-full ${
                      isActive ? "bg-amber-400 dark:bg-slate-950" : "bg-amber-500"
                    }`}
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Manual Date Picker & Prev/Next Day Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedDateISO(addDaysToISO(activeDateISO, -1))}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 active:scale-95 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-slate-300 dark:hover:bg-white/[0.08]"
              title="Previous day"
              aria-label="Previous day"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <CustomDatePicker
              value={activeDateISO}
              onChange={setSelectedDateISO}
              compact
              className="w-40 sm:w-44"
            />

            <button
              type="button"
              onClick={() => setSelectedDateISO(addDaysToISO(activeDateISO, 1))}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 active:scale-95 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-slate-300 dark:hover:bg-white/[0.08]"
              title="Next day"
              aria-label="Next day"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            {activeDateISO === todayISO ? (
              <span className="hidden rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-amber-300 sm:inline-block">
                Today
              </span>
            ) : null}
          </div>

          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {displayedSessions.length}{" "}
            {displayedSessions.length === 1 ? "class" : "classes"}
          </span>
        </div>

        {/* Schedule List */}
        {data.loading ? (
          <SkeletonList count={3} />
        ) : data.courses.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Schedule Coming Soon
            </h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Your Course Reps haven&apos;t published courses yet. Turn on alerts above to
              get notified as soon as classes go live.
            </p>
          </div>
        ) : displayedSessions.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              No classes scheduled for {formatHumanDate(activeDateISO)}.
            </p>
            {selectedCourseIds !== null ? (
              <button
                type="button"
                onClick={() => setFilterOpen(true)}
                className="mt-2 text-xs font-bold text-slate-900 underline dark:text-amber-400"
              >
                Adjust My Courses filter
              </button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3">
            {displayedSessions.map((session) => {
              const isSessionOngoing =
                activeDateISO === todayISO &&
                nowMinutes >= timeToMinutes(session.startTime) &&
                nowMinutes < timeToMinutes(session.endTime);

              return (
                <ClassCard
                  key={session.key}
                  session={session}
                  isOngoing={isSessionOngoing}
                  onSelectVenue={(venue, customVenueName) =>
                    setActiveVenue({ venue, customVenueName })
                  }
                />
              );
            })}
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

      <WelcomeOnboardingModal
        courses={data.courses}
        selectedCourseIds={selectedCourseIds}
        onChangeCourses={updateFilter}
      />
    </AppShell>
  );
}
