"use client";

import { usePlatform } from "@/components/PlatformProvider";
import { splitBrandWordmark } from "@/lib/platform";

interface BrandLogoProps {
  size?: "sm" | "md";
  showSubtitle?: boolean;
}

export function BrandLogo({ size = "md", showSubtitle = true }: BrandLogoProps) {
  const { config, multiDeptActive, isPreviewMode, activeDepartment, activeCohort } =
    usePlatform();
  const iconBox = size === "sm" ? "h-8 w-8 rounded-lg" : "h-9 w-9 rounded-xl";
  const { prefix, accent } = splitBrandWordmark(config.brandName);

  const emblemCode =
    multiDeptActive || isPreviewMode
      ? activeDepartment.code.slice(0, 3).toUpperCase()
      : "FOC";

  const pillBadge =
    multiDeptActive || isPreviewMode ? `${activeCohort.level}L` : "2K31";

  const subtitle =
    multiDeptActive || isPreviewMode
      ? `UI · ${activeDepartment.name} ${activeCohort.level}L`
      : config.brandTagline || "UI Faculty of Computing · WAT";

  return (
    <div className="flex items-center gap-2.5">
      <div
        className={`relative flex ${iconBox} shrink-0 items-center justify-center overflow-hidden border border-slate-800/80 bg-[#0A0F1C] shadow-xs ring-1 ring-inset ring-white/10`}
      >
        <svg viewBox="0 0 64 64" fill="none" className="h-full w-full" aria-hidden="true">
          <path
            d="M21 19L11 28L21 37"
            stroke="#F59E0B"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M43 19L53 28L43 37"
            stroke="#F59E0B"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M35.5 15L28.5 41"
            stroke="#F8FAFC"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <rect x="14" y="46" width="36" height="10" rx="5" fill="#F59E0B" />
          <text
            x="32"
            y="53.5"
            textAnchor="middle"
            fill="#090D16"
            fontFamily="ui-monospace, monospace"
            fontSize={emblemCode.length > 2 ? "7.2" : "8"}
            fontWeight="900"
            letterSpacing="0.6"
          >
            {emblemCode}
          </text>
        </svg>
      </div>

      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[15.5px] font-bold leading-none tracking-[-0.025em] text-slate-900 dark:text-white">
            {prefix}
            {accent ? <span className="text-amber-500">{accent}</span> : null}
          </span>
          <span className="shrink-0 rounded-md bg-slate-900 px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wider text-amber-400 dark:bg-amber-400/15 dark:text-amber-300">
            {pillBadge}
          </span>
        </div>
        {showSubtitle ? (
          <div className="mt-1 truncate text-[11px] font-medium tracking-[-0.005em] text-slate-500 dark:text-slate-400">
            {subtitle}
          </div>
        ) : null}
      </div>
    </div>
  );
}
