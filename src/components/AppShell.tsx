"use client";

import { onAuthStateChanged } from "firebase/auth";
import {
  ArrowLeft,
  Bell,
  BookOpen,
  CalendarDays,
  CheckSquare,
  ChevronDown,
  Eye,
  GraduationCap,
  MapPin,
  MessageSquareHeart,
  Moon,
  ShieldCheck,
  Sun,
  WifiOff,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BrandLogo } from "./BrandLogo";
import { DepartmentSwitcherModal } from "./DepartmentSwitcherModal";
import { LivePushToast } from "./LivePushToast";
import { usePlatform } from "./PlatformProvider";
import { useTheme } from "./ThemeProvider";
import { getFirebaseClient } from "@/lib/firebase-client";

interface AppShellProps {
  children: ReactNode;
  isOnline?: boolean;
  unreadAlertCount?: number;
  upcomingTaskCount?: number;
}

export function AppShell({
  children,
  isOnline = true,
  unreadAlertCount = 0,
  upcomingTaskCount = 0,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const {
    multiDeptActive,
    activeCohort,
    activeDepartment,
    isPreviewMode,
    exitPreviewMode,
  } = usePlatform();
  const [deptPickerOpen, setDeptPickerOpen] = useState(false);
  const [hasSignedInRep, setHasSignedInRep] = useState(false);
  const logoTapRef = useRef<{ count: number; lastTap: number }>({
    count: 0,
    lastTap: 0,
  });

  useEffect(() => {
    const client = getFirebaseClient();
    if (!client) return;
    const unsub = onAuthStateChanged(client.auth, (user) => {
      setHasSignedInRep(Boolean(user));
    });
    return () => unsub();
  }, []);

  const handleLogoTap = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const now = Date.now();
    if (now - logoTapRef.current.lastTap > 2200) {
      logoTapRef.current = { count: 1, lastTap: now };
      return;
    }
    const nextCount = logoTapRef.current.count + 1;
    logoTapRef.current = { count: nextCount, lastTap: now };
    if (nextCount >= 5) {
      e.preventDefault();
      logoTapRef.current = { count: 0, lastTap: 0 };
      router.push("/rep");
    }
  };

  const isOpenDeskMode = pathname.startsWith("/opendesk");
  const isRepMode = pathname.startsWith("/rep");
  const isHqMode = pathname.startsWith("/hq");
  const isConsoleMode = isRepMode || isHqMode;

  const bottomNav = [
    { href: "/", label: "Schedule", icon: CalendarDays, badge: 0 },
    { href: "/tasks", label: "Tasks", icon: CheckSquare, badge: upcomingTaskCount },
    { href: "/resources", label: "Library", icon: BookOpen, badge: 0 },
    { href: "/updates", label: "Notices", icon: Bell, badge: unreadAlertCount },
    { href: "/opendesk", label: "OpenDesk", icon: MessageSquareHeart, badge: 0 },
  ];

  const canvasClass = isConsoleMode
    ? "cs-canvas-rep"
    : isOpenDeskMode
    ? "cs-canvas-opendesk"
    : "cs-canvas-hub";

  return (
    <div
      className={`min-h-screen bg-[#f7f8fa] pb-24 text-slate-900 transition-colors duration-300 dark:bg-[#070a12] dark:text-slate-100 sm:pb-12 ${canvasClass}`}
    >
      <LivePushToast />
      <DepartmentSwitcherModal
        open={deptPickerOpen}
        onClose={() => setDeptPickerOpen(false)}
      />

      {isPreviewMode && !isHqMode ? (
        <div className="border-b border-amber-300/70 bg-amber-400/95 px-4 py-1.5 text-xs font-semibold text-slate-950">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5" />
              Previewing <strong>{activeDepartment.name} ({activeCohort.level}L)</strong>
            </span>
            <div className="flex items-center gap-2">
              <Link
                href="/hq"
                className="rounded-lg bg-slate-950/15 px-2 py-0.5 text-[11px] font-bold hover:bg-slate-950/25"
              >
                Back to HQ
              </Link>
              <button
                type="button"
                onClick={exitPreviewMode}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-950 px-2 py-0.5 text-[11px] font-bold text-amber-300 hover:bg-slate-900"
              >
                <X className="h-3 w-3" />
                Exit
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <header className="sticky top-0 z-30 border-b border-slate-200/75 bg-white/80 backdrop-blur-xl transition-colors duration-300 dark:border-white/[0.07] dark:bg-[#080C16]/80">
        <div className="mx-auto max-w-3xl px-4 py-3 sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/"
              onClick={handleLogoTap}
              className="min-w-0 select-none transition-opacity hover:opacity-90"
            >
              <BrandLogo />
            </Link>

            <div className="flex shrink-0 items-center gap-1.5">
              {!isOnline ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300">
                  <WifiOff className="h-3 w-3" />
                  <span className="hidden xs:inline">Offline</span>
                </span>
              ) : (
                <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/80 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300 sm:inline-flex">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  Live
                </span>
              )}

              <button
                type="button"
                onClick={toggleTheme}
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-amber-400 dark:hover:bg-white/[0.08]"
                aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                title={theme === "dark" ? "Light mode" : "Dark mode"}
              >
                {theme === "dark" ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>

              {isConsoleMode ? (
                <Link
                  href="/"
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-950 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Student Hub</span>
                </Link>
              ) : (
                <>
                  {multiDeptActive ? (
                    <button
                      type="button"
                      onClick={() => setDeptPickerOpen(true)}
                      className="inline-flex h-8 items-center gap-1 rounded-xl border border-amber-300/80 bg-amber-50/90 px-2.5 text-xs font-bold text-amber-950 transition hover:bg-amber-100 active:scale-95 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-200 dark:hover:bg-amber-400/20"
                      title="Switch department"
                    >
                      <GraduationCap className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                      <span>{activeCohort.shortLabel}</span>
                      <ChevronDown className="h-3 w-3 opacity-70" />
                    </button>
                  ) : null}

                  <Link
                    href="/venues"
                    className={`inline-flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition active:scale-95 ${
                      pathname.startsWith("/venues")
                        ? "border-slate-900 bg-slate-900 text-white dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950"
                        : "border-slate-200/80 bg-white/80 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08]"
                    }`}
                    title="Campus Venues Directory"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Venues</span>
                  </Link>

                  {hasSignedInRep ? (
                    <Link
                      href="/rep"
                      className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-100/70 px-2.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-200/70 active:scale-95 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:bg-white/[0.1]"
                      title="Course Rep Console"
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-amber-500" />
                      <span>Rep</span>
                    </Link>
                  ) : null}
                </>
              )}
            </div>
          </div>

          {/* Primary 2-Mode Switcher + Desktop Sub-links */}
          {!isConsoleMode ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200/60 pt-2.5 dark:border-white/[0.06]">
              <div className="relative grid w-full grid-cols-2 rounded-xl bg-slate-200/65 p-1 dark:bg-white/[0.05] sm:w-[244px]">
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute bottom-1 left-1 top-1 w-[calc(50%-4px)] rounded-[10px] shadow-xs transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isOpenDeskMode
                      ? "translate-x-full bg-slate-900 dark:bg-amber-400"
                      : "translate-x-0 bg-white dark:bg-slate-800"
                  }`}
                />
                <Link
                  href="/"
                  className={`relative z-10 flex items-center justify-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                    !isOpenDeskMode
                      ? "text-slate-950 dark:text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  <CalendarDays className="h-3.5 w-3.5" />
                  Course Hub
                </Link>
                <Link
                  href="/opendesk"
                  className={`relative z-10 flex items-center justify-center gap-1.5 rounded-[10px] px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                    isOpenDeskMode
                      ? "text-white dark:text-slate-950"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  <MessageSquareHeart
                    className={`h-3.5 w-3.5 ${
                      isOpenDeskMode ? "text-amber-400 dark:text-slate-950" : "text-amber-500"
                    }`}
                  />
                  OpenDesk
                </Link>
              </div>

              {!isOpenDeskMode ? (
                <nav className="hidden items-center gap-1 sm:flex">
                  {bottomNav.slice(0, 4).map((item) => {
                    const active =
                      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12.5px] font-semibold transition active:scale-[0.97] ${
                          active
                            ? "bg-slate-900 text-white shadow-xs dark:bg-white/10 dark:text-white"
                            : "text-slate-600 hover:bg-slate-100/90 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
                        }`}
                      >
                        {item.label}
                        {item.badge > 0 ? (
                          <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                            {item.badge > 9 ? "9+" : item.badge}
                          </span>
                        ) : null}
                      </Link>
                    );
                  })}
                </nav>
              ) : (
                <span className="hidden text-xs font-medium text-slate-500 dark:text-slate-400 sm:inline">
                  Anonymous Feedback &amp; Class Q&amp;A
                </span>
              )}
            </div>
          ) : null}
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-5 sm:px-5 sm:py-6">
        <div
          key={pathname}
          className={isOpenDeskMode || isConsoleMode ? "animate-mode-enter" : "animate-page-enter"}
        >
          {children}
        </div>
      </main>

      {!isConsoleMode ? (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/88 backdrop-blur-xl dark:border-white/[0.07] dark:bg-[#080C16]/90 sm:hidden">
          <div className="grid grid-cols-5 px-1 pb-[env(safe-area-inset-bottom)] pt-1.5">
            {bottomNav.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex flex-col items-center justify-center pb-2 pt-0.5 text-[10.5px] font-semibold transition active:scale-95 ${
                    active
                      ? "text-slate-950 dark:text-amber-400"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  <div
                    className={`relative flex items-center justify-center rounded-full px-3.5 py-1 transition-colors ${
                      active ? "bg-slate-900/[0.08] dark:bg-amber-400/15" : ""
                    }`}
                  >
                    <Icon className={`h-[19px] w-[19px] ${active ? "stroke-[2.25]" : "stroke-[1.75]"}`} />
                    {item.badge > 0 ? (
                      <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9.5px] font-bold text-white ring-2 ring-white dark:ring-[#080C16]">
                        {item.badge > 9 ? "9+" : item.badge}
                      </span>
                    ) : null}
                  </div>
                  <span className="mt-0.5 truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      ) : null}
    </div>
  );
}
