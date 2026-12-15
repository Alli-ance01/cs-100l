"use client";

import { Loader2 } from "lucide-react";

interface ToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  loading?: boolean;
  size?: "sm" | "md";
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  loading = false,
  size = "md",
}: ToggleProps) {
  const isSmall = size === "sm";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled || loading}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2.5 text-left disabled:opacity-60"
    >
      <span
        className={`relative inline-flex shrink-0 items-center rounded-full transition-colors ${
          isSmall ? "h-5 w-9" : "h-6 w-11"
        } ${
          checked
            ? "bg-slate-900 dark:bg-amber-400"
            : "bg-slate-300 dark:bg-slate-700"
        }`}
      >
        <span
          className={`inline-flex items-center justify-center rounded-full bg-white shadow-xs transition-transform dark:bg-slate-950 ${
            isSmall ? "h-4 w-4" : "h-5 w-5"
          } ${
            checked
              ? isSmall
                ? "translate-x-4.5"
                : "translate-x-5.5"
              : "translate-x-0.5"
          }`}
        >
          {loading ? (
            <Loader2 className="h-2.5 w-2.5 animate-spin text-slate-700 dark:text-amber-400" />
          ) : null}
        </span>
      </span>

      {label ? (
        <span className="min-w-0">
          <span className="block text-xs font-bold text-slate-800 dark:text-slate-200">
            {label}
          </span>
          {description ? (
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {description}
            </span>
          ) : null}
        </span>
      ) : null}
    </button>
  );
}
