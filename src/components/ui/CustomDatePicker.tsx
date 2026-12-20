"use client";

import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatHumanDate, getLagosTodayISO } from "@/lib/time";

interface CustomDatePickerProps {
  value: string; // YYYY-MM-DD
  onChange: (nextISO: string) => void;
  className?: string;
  compact?: boolean;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function parseISO(iso: string): { year: number; month: number; day: number } {
  const [y, m, d] = iso.split("-").map(Number);
  return {
    year: y || 2026,
    month: (m || 1) - 1,
    day: d || 1,
  };
}

function toISO(year: number, month0: number, day: number): string {
  const dt = new Date(Date.UTC(year, month0, day));
  return dt.toISOString().slice(0, 10);
}

export function CustomDatePicker({
  value,
  onChange,
  className = "",
  compact = false,
}: CustomDatePickerProps) {
  const todayISO = useMemo(() => getLagosTodayISO(), []);
  const parsed = useMemo(() => parseISO(value || todayISO), [value, todayISO]);

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(parsed.year);
  const [viewMonth, setViewMonth] = useState(parsed.month);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const handleToggle = () => {
    if (!open) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
    }
    setOpen((o) => !o);
  };

  const daysGrid = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const cells: Array<{ day: number | null; iso?: string }> = [];
    for (let i = 0; i < firstWeekday; i++) cells.push({ day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, iso: toISO(viewYear, viewMonth, d) });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    const dt = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(dt.getUTCFullYear());
    setViewMonth(dt.getUTCMonth());
  };

  const pickOffsetFromToday = (days: number) => {
    const t = parseISO(todayISO);
    const iso = toISO(t.year, t.month, t.day + days);
    onChange(iso);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={handleToggle}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white text-left text-xs font-bold text-slate-900 outline-none transition hover:border-slate-400 focus:border-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-slate-600 dark:focus:border-amber-400 ${
          compact ? "px-2.5 py-1.5" : "px-3 py-2"
        }`}
      >
        <span className="inline-flex items-center gap-2 truncate">
          <CalendarIcon className="h-3.5 w-3.5 shrink-0 text-amber-500" />
          <span className="truncate">{formatHumanDate(value || todayISO)}</span>
        </span>
        {!compact ? (
          <span className="font-mono text-[10px] font-semibold text-slate-400">
            {value || todayISO}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute left-0 z-50 mt-1.5 w-72 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
          {/* Quick Presets */}
          <div className="mb-2.5 flex gap-1.5">
            {[
              { label: "Today", offset: 0 },
              { label: "Tomorrow", offset: 1 },
              { label: "+7 Days", offset: 7 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => pickOffsetFromToday(p.offset)}
                className="flex-1 rounded-lg bg-slate-100 py-1 text-[11px] font-bold text-slate-700 transition hover:bg-slate-900 hover:text-white dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-amber-400 dark:hover:text-slate-950"
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Month Header */}
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="text-xs font-extrabold text-slate-900 dark:text-white">
              {MONTHS[viewMonth]} {viewYear}
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Weekday Labels */}
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {WEEKDAYS.map((w) => (
              <div
                key={w}
                className="py-1 text-[10px] font-extrabold uppercase text-slate-400 dark:text-slate-500"
              >
                {w}
              </div>
            ))}

            {daysGrid.map((cell, idx) => {
              if (!cell.day || !cell.iso) {
                return <div key={`empty-${idx}`} />;
              }
              const isSelected = cell.iso === value;
              const isToday = cell.iso === todayISO;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => {
                    onChange(cell.iso!);
                    setOpen(false);
                  }}
                  className={`flex h-8 w-8 items-center justify-center rounded-xl text-xs font-bold transition ${
                    isSelected
                      ? "bg-slate-900 text-white shadow-xs dark:bg-amber-400 dark:text-slate-950"
                      : isToday
                      ? "border border-amber-400 bg-amber-50 text-amber-900 dark:bg-amber-400/15 dark:text-amber-300"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
