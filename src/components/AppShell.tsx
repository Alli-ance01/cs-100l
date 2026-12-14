"use client";

import { Bell, CalendarDays, MapPin, ShieldCheck, WifiOff } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { LivePushToast } from "./LivePushToast";

interface AppShellProps {
  children: ReactNode;
  isOnline?: boolean;
  unreadAlertCount?: number;
}

export function AppShell({
  children,
  isOnline = true,
  unreadAlertCount = 0,
}: AppShellProps) {
  const pathname = usePathname();

  const navItems = [
    { href: "/", label: "Timetable", icon: CalendarDays },
    { href: "/updates", label: "Updates", icon: Bell, badge: unreadAlertCount },
    { href: "/venues", label: "Venues", icon: MapPin },
    { href: "/rep", label: "Rep", icon: ShieldCheck },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-22 text-slate-900 sm:pb-10">
      <LivePushToast />

      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 font-mono text-xs font-extrabold tracking-tight text-amber-400 shadow-xs">
              CS
            </span>
            <div>
              <div className="text-sm font-extrabold leading-none tracking-tight text-slate-900">
                CS 100L Tracker
              </div>
              <div className="mt-1 text-[11px] font-medium text-slate-500">
                University of Ibadan · WAT
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            {!isOnline ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                <WifiOff className="h-3.5 w-3.5" />
                Offline
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                Live
              </span>
            )}

            <nav className="hidden items-center gap-1 sm:flex">
              {navItems.map((item) => {
                const active =
                  item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`relative rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      active
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    {item.label}
                    {item.badge && item.badge > 0 ? (
                      <span className="ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white">
                        {item.badge > 9 ? "9+" : item.badge}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-4">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur sm:hidden">
        <div className="grid grid-cols-4 pb-[env(safe-area-inset-bottom)]">
          {navItems.map((item) => {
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
                  {item.badge && item.badge > 0 ? (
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
