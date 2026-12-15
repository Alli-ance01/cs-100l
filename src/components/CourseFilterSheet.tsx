"use client";

import { Check, X } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import type { Course } from "@/lib/types";

interface CourseFilterSheetProps {
  open: boolean;
  courses: Course[];
  selectedCourseIds: string[] | null;
  onChange: (next: string[] | null) => void;
  onClose: () => void;
}

export function CourseFilterSheet({
  open,
  courses,
  selectedCourseIds,
  onChange,
  onClose,
}: CourseFilterSheetProps) {
  const toast = useToast();
  if (!open) return null;

  const activeCourses = courses.filter((c) => c.active);
  const effectiveSet = new Set(
    selectedCourseIds === null ? activeCourses.map((c) => c.id) : selectedCourseIds
  );

  const toggleCourse = (id: string) => {
    const next = new Set(effectiveSet);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    if (next.size === activeCourses.length) {
      onChange(null);
    } else {
      onChange(Array.from(next));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              My 100L Courses
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Only view and receive push alerts for the courses you offer.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => onChange(null)}
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Select All
          </button>
          <button
            type="button"
            onClick={() =>
              onChange(activeCourses.filter((c) => !c.isElective).map((c) => c.id))
            }
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Core Only (Hide Electives)
          </button>
        </div>

        <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto pr-1">
          {activeCourses.map((course) => {
            const checked = effectiveSet.has(course.id);
            return (
              <button
                key={course.id}
                type="button"
                onClick={() => toggleCourse(course.id)}
                className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left transition ${
                  checked
                    ? "border-slate-900 bg-slate-50 dark:border-amber-400 dark:bg-slate-800"
                    : "border-slate-200 bg-white opacity-70 dark:border-slate-800 dark:bg-slate-950"
                }`}
              >
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {course.code}
                    </span>
                    {course.isElective ? (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-400/20 dark:text-amber-300">
                        Elective
                      </span>
                    ) : null}
                  </div>
                  <div className="truncate text-xs text-slate-600 dark:text-slate-400">
                    {course.title}
                  </div>
                </div>
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                    checked
                      ? "border-slate-900 bg-slate-900 text-white dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950"
                      : "border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900"
                  }`}
                >
                  {checked ? <Check className="h-3.5 w-3.5" /> : null}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            toast.success("Course filter saved.");
            onClose();
          }}
          className="mt-4 w-full rounded-xl bg-slate-900 py-3 text-sm font-bold text-white hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
        >
          Done
        </button>
      </div>
    </div>
  );
}
