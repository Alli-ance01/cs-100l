"use client";

import { BellRing, BookOpen, CheckSquare, MessageSquareHeart } from "lucide-react";
import { useMemo } from "react";
import { getTaskDueState } from "@/lib/time";
import type { Course, CourseResource, CourseTask } from "@/lib/types";

export interface RepAnalyticsData {
  totalSubscribers: number;
  allCoursesSubscribers: number;
  customCourseSubscribers: Record<string, number>;
  openDesk: {
    total: number;
    pending: number;
    replied: number;
    published: number;
  };
  totalPushesDelivered: number;
}

interface RepInsightsStripProps {
  analytics: RepAnalyticsData;
  courses: Course[];
  tasks: CourseTask[];
  resources: CourseResource[];
}

export function RepInsightsStrip({
  analytics,
  courses,
  tasks,
  resources,
}: RepInsightsStripProps) {
  const activeCourses = useMemo(
    () => courses.filter((c) => c.active),
    [courses]
  );

  const activeTaskCount = useMemo(
    () =>
      tasks.filter((t) => !getTaskDueState(t.dueDate, t.dueTime).overdue).length,
    [tasks]
  );

  const resourceCountByCourse = useMemo(() => {
    const map = new Map<string, number>();
    resources.forEach((r) => {
      map.set(r.courseId, (map.get(r.courseId) || 0) + 1);
    });
    return map;
  }, [resources]);

  const replyRate =
    analytics.openDesk.total > 0
      ? Math.round((analytics.openDesk.replied / analytics.openDesk.total) * 100)
      : 100;

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      {/* 4 Clean KPI Cells */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/70">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
            <BellRing className="h-3.5 w-3.5 text-emerald-500" />
            Push Reach
          </div>
          <div className="mt-1 font-mono text-lg font-extrabold text-slate-900 dark:text-white">
            {analytics.totalSubscribers}
          </div>
          <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
            {analytics.totalPushesDelivered} pushes sent
          </div>
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/70">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
            <BookOpen className="h-3.5 w-3.5 text-sky-500" />
            Library Files
          </div>
          <div className="mt-1 font-mono text-lg font-extrabold text-slate-900 dark:text-white">
            {resources.length}
          </div>
          <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
            Across {activeCourses.length} courses
          </div>
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/70">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
            <CheckSquare className="h-3.5 w-3.5 text-amber-500" />
            Active Tasks
          </div>
          <div className="mt-1 font-mono text-lg font-extrabold text-slate-900 dark:text-white">
            {activeTaskCount}
          </div>
          <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
            {tasks.length} total posted
          </div>
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/70">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
            <MessageSquareHeart className="h-3.5 w-3.5 text-rose-500" />
            OpenDesk
          </div>
          <div className="mt-1 font-mono text-lg font-extrabold text-slate-900 dark:text-white">
            {analytics.openDesk.total === 0 ? "—" : `${replyRate}%`}
          </div>
          <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
            {analytics.openDesk.replied}/{analytics.openDesk.total} replied ·{" "}
            {analytics.openDesk.published} public
          </div>
        </div>
      </div>

      {/* Per-Course Reach & Library Breakdown */}
      {activeCourses.length > 0 ? (
        <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            <span>Course Breakdown</span>
            <span>Subscribers · Materials</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {activeCourses.map((course) => {
              const reach =
                analytics.allCoursesSubscribers +
                (analytics.customCourseSubscribers[course.id] || 0);
              const pct =
                analytics.totalSubscribers > 0
                  ? Math.round((reach / analytics.totalSubscribers) * 100)
                  : 0;
              const fileCount = resourceCountByCourse.get(course.id) || 0;

              return (
                <div
                  key={course.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-extrabold text-slate-900 dark:text-white">
                      {course.code}
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {reach} {reach === 1 ? "device" : "devices"} · {fileCount}{" "}
                      {fileCount === 1 ? "file" : "files"}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{ width: `${Math.max(pct, reach > 0 ? 6 : 0)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
