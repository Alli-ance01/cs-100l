"use client";

import { Building2, Check, GraduationCap, X } from "lucide-react";
import { useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { usePlatform } from "@/components/PlatformProvider";
import { useToast } from "@/components/ToastProvider";

interface DepartmentSwitcherModalProps {
  open: boolean;
  onClose: () => void;
}

export function DepartmentSwitcherModal({ open, onClose }: DepartmentSwitcherModalProps) {
  const toast = useToast();
  const {
    faculties,
    departments,
    publicCohorts,
    activeCohort,
    setSelectedCohortId,
    isPreviewMode,
    exitPreviewMode,
  } = usePlatform();

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const groupedByFaculty = useMemo(() => {
    const map = new Map<
      string,
      {
        facultyName: string;
        items: { cohortId: string; deptName: string; deptCode: string; level: number; shortLabel: string }[];
      }
    >();

    publicCohorts.forEach((cohort) => {
      const fac = faculties.find((f) => f.id === cohort.facultyId);
      const dept = departments.find((d) => d.id === cohort.departmentId);
      const key = cohort.facultyId;
      if (!map.has(key)) {
        map.set(key, {
          facultyName: fac?.name || "Faculty",
          items: [],
        });
      }
      map.get(key)!.items.push({
        cohortId: cohort.id,
        deptName: dept?.name || cohort.label,
        deptCode: dept?.code || cohort.departmentId.toUpperCase(),
        level: cohort.level,
        shortLabel: cohort.shortLabel,
      });
    });

    return Array.from(map.entries());
  }, [publicCohorts, faculties, departments]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="animate-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="animate-modal-enter cs-surface max-h-[85vh] w-full max-w-[420px] overflow-y-auto rounded-3xl p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-amber-400 dark:bg-amber-400/15 dark:text-amber-300">
              <GraduationCap className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-bold tracking-[-0.02em] text-slate-900 dark:text-white">
                Select Department
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Your timetable, notices &amp; OpenDesk follow this selection.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/[0.06] dark:hover:text-slate-200"
            aria-label="Close department picker"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {groupedByFaculty.map(([facId, group]) => (
            <div key={facId} className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Building2 className="h-3.5 w-3.5 text-amber-500" />
                {group.facultyName}
              </div>

              <div className="space-y-1.5">
                {group.items.map((item) => {
                  const selected = activeCohort.id === item.cohortId;
                  return (
                    <button
                      key={item.cohortId}
                      type="button"
                      onClick={() => {
                        if (isPreviewMode) exitPreviewMode();
                        setSelectedCohortId(item.cohortId);
                        toast.success(`Switched to ${item.deptName} (${item.level}L)`);
                        onClose();
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition active:scale-[0.99] ${
                        selected
                          ? "border-slate-900 bg-slate-900 text-white shadow-xs dark:border-amber-400/70 dark:bg-amber-400/15 dark:text-amber-100"
                          : "border-slate-200/85 bg-slate-50/70 text-slate-800 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200 dark:hover:bg-white/[0.06]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                              selected
                                ? "bg-amber-400 text-slate-950"
                                : "bg-slate-200/80 text-slate-700 dark:bg-white/10 dark:text-slate-300"
                            }`}
                          >
                            {item.deptCode}
                          </span>
                          <span className="truncate text-sm font-semibold">
                            {item.deptName}
                          </span>
                        </div>
                        <p
                          className={`mt-0.5 text-[11px] ${
                            selected
                              ? "text-slate-300 dark:text-amber-200/80"
                              : "text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          {item.level} Level
                        </p>
                      </div>
                      {selected ? (
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-400 text-slate-950">
                          <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}
