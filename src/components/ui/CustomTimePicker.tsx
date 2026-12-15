"use client";

import { Clock } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatTime12h } from "@/lib/time";

interface CustomTimePickerProps {
  value: string; // "HH:MM" 24h
  onChange: (next24h: string) => void;
  className?: string;
}

const PRESETS = [
  { label: "8:00 AM", value: "08:00" },
  { label: "10:00 AM", value: "10:00" },
  { label: "12:00 PM", value: "12:00" },
  { label: "2:00 PM", value: "14:00" },
  { label: "4:00 PM", value: "16:00" },
  { label: "11:59 PM", value: "23:59" },
];

const HOURS_12 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 59];

function split24h(hhmm: string): { hour12: number; minute: number; period: "AM" | "PM" } {
  const [hRaw, mRaw] = (hhmm || "08:00").split(":").map(Number);
  const h = Number.isNaN(hRaw) ? 8 : hRaw;
  const m = Number.isNaN(mRaw) ? 0 : mRaw;
  const period: "AM" | "PM" = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return { hour12, minute: m, period };
}

function to24h(hour12: number, minute: number, period: "AM" | "PM"): string {
  let h24 = hour12 % 12;
  if (period === "PM") h24 += 12;
  return `${String(h24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function CustomTimePicker({
  value,
  onChange,
  className = "",
}: CustomTimePickerProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { hour12, minute, period } = split24h(value);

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

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-left font-mono text-xs font-bold text-slate-900 outline-none transition hover:border-slate-400 focus:border-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-slate-600 dark:focus:border-amber-400"
      >
        <span className="inline-flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 text-amber-500" />
          {formatTime12h(value || "08:00")}
        </span>
      </button>

      {open ? (
        <div className="absolute left-0 z-50 mt-1.5 w-64 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
          {/* Quick Presets */}
          <div className="grid grid-cols-3 gap-1">
            {PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => {
                  onChange(p.value);
                  setOpen(false);
                }}
                className={`rounded-lg py-1 text-[10px] font-extrabold transition ${
                  value === p.value
                    ? "bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
            {/* Hours */}
            <div className="max-h-36 space-y-0.5 overflow-y-auto pr-0.5">
              <div className="text-center text-[10px] font-bold uppercase text-slate-400">
                Hr
              </div>
              {HOURS_12.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => onChange(to24h(h, minute, period))}
                  className={`w-full rounded-lg py-1 font-mono text-xs font-bold ${
                    hour12 === h
                      ? "bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  }`}
                >
                  {h}
                </button>
              ))}
            </div>

            {/* Minutes */}
            <div className="max-h-36 space-y-0.5 overflow-y-auto pr-0.5">
              <div className="text-center text-[10px] font-bold uppercase text-slate-400">
                Min
              </div>
              {MINUTES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onChange(to24h(hour12, m, period))}
                  className={`w-full rounded-lg py-1 font-mono text-xs font-bold ${
                    minute === m
                      ? "bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  }`}
                >
                  {String(m).padStart(2, "0")}
                </button>
              ))}
            </div>

            {/* AM/PM */}
            <div className="space-y-1">
              <div className="text-center text-[10px] font-bold uppercase text-slate-400">
                Mode
              </div>
              {(["AM", "PM"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => onChange(to24h(hour12, minute, p))}
                  className={`w-full rounded-lg py-2 text-xs font-extrabold ${
                    period === p
                      ? "bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {p}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="mt-2 w-full rounded-lg border border-slate-200 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
