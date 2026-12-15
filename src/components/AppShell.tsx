"use client";

import {
  Bell,
  CalendarDays,
  CheckSquare,
  MapPin,
  MessageSquareHeart,
  ShieldCheck,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { LivePushToast } from "./LivePushToast";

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
  const isOpenDeskMode = pathname.startsWith("/opendesk");
  const isRepMode = pathname.startsWith("/rep");

  const bottomNav = [
    { href: "/", label: "Schedule", icon: CalendarDays, badge: 0 },
    { href: "/tasks", label: "Tasks", icon: CheckSquare, badge: upcomingTaskCount },
    { href: "/updates", label: "Notices", icon: Bell, badge: unreadAlertCount },
    { href: "/opendesk", label: "OpenDesk", icon: MessageSquareHeart, badge: 0 },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-22 text-slate-900 sm:pb-10">
      <LivePushToast />

      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-3xl px-4 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 font-mono text-xs font-extrabold tracking-tight text-amber-400 shadow-xs">
                CS
              </span>
              <div>
                <div className="text-sm font-extrabold leading-none tracking-tight text-slate-900">
                  CS 100L Hub
                </div>
                <div className="mt-1 text-[11px] font-medium text-slate-500">
                  University of Ibadan · WAT
                </div>
              </div>
            </Link>

            <div className="flex items-center gap-1.5">
              {!isOnline ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-800">
                  <WifiOff className="h-3 w-3" />
                  Offline
                </span>
              ) : (
                <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 sm:inline-flex">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  Live
                </span>
              )}

              <Link
                href="/venues"
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                  pathname.startsWith("/venues")
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                }`}
                title="Campus Venues Directory"
              >
                <MapPin className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Venues</span>
              </Link>

              <Link
                href="/rep"
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                  isRepMode
                    ? "border-slate-900 bg-slate-900 text-amber-400"
                    : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
                }`}
                title="Course Rep Admin Console"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Rep</span>
              </Link>
            </div>
          </div>

          {/* Primary 2-Mode Switcher + Desktop Sub-links */}
          {!isRepMode ? (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
              <div className="grid w-full grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:w-auto">
                <Link
                  href="/"
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                    !isOpenDeskMode
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <CalendarDays className="h-3.5 w-3.5" />
                  Course Hub
                </Link>
                <Link
                  href="/opendesk"
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                    isOpenDeskMode
                      ? "bg-slate-900 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <MessageSquareHeart className="h-3.5 w-3.5 text-amber-500" />
                  OpenDesk
                </Link>
              </div>

              {/* Desktop Course Hub Tabs */}
              {!isOpenDeskMode ? (
                <nav className="hidden items-center gap-1 sm:flex">
                  {bottomNav.slice(0, 3).map((item) => {
                    const active =
                      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                          active
                            ? "bg-slate-900 text-white"
                            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        }`}
                      >
                        {item.label}
                        {item.badge > 0 ? (
                          <span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white">
                            {item.badge > 9 ? "9+" : item.badge}
                          </span>
                        ) : null}
                      </Link>
                    );
                  })}
                </nav>
              ) : null}
            </div>
          ) : null}
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-4">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur sm:hidden">
        <div className="grid grid-cols-4 pb-[env(safe-area-inset-bottom)]">
          {bottomNav.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex flex-col items-center justify-center py-2.5 text-[11px] font-bold transition ${
                  active ? "text-slate-900" : "text-slate-500"
                }`}
              >
                {active ? (
                  <span className="absolute top-0 h-0.5 w-8 rounded-full bg-slate-900" />
                ) : null}
                <div className="relative">
                  <Icon className={`h-5 w-5 ${active ? "stroke-[2.5]" : "stroke-[1.75]"}`} />
                  {item.badge > 0 ? (
                    <span className="absolute -right-2.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white">
                      {item.badge > 9 ? "9+" : item.badge}
                    </span>
                  ) : null}
                </div>
                <span className="mt-1">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
