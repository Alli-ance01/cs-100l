"use client";

import { Bell, ExternalLink, Pin, Share2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { FirebaseSetupBanner } from "@/components/FirebaseSetupBanner";
import { RepContactsCard } from "@/components/RepContactsCard";
import { SkeletonList } from "@/components/ui/SkeletonList";
import { usePersonalTasks } from "@/hooks/usePersonalTasks";
import { useTimetableData } from "@/hooks/useTimetableData";
import { useUnreadAlerts } from "@/hooks/useUnreadAlerts";
import { formatRelativeTime, getTaskDueState } from "@/lib/time";
import type { AlertItem } from "@/lib/types";
import { buildWhatsAppShareUrl } from "@/lib/whatsapp";

type FilterKind = "all" | "general" | "virtual_venue" | "task" | "cancelled";

export default function UpdatesPage() {
  const data = useTimetableData();
  const { doneSet, openPersonalCount } = usePersonalTasks();
  const { unreadCount, markAllSeen } = useUnreadAlerts(data.alerts);
  const [filter, setFilter] = useState<FilterKind>("all");

  useEffect(() => {
    if (data.alerts.length > 0) {
      markAllSeen();
    }
  }, [data.alerts.length, markAllSeen]);

  const upcomingTaskCount = useMemo(
    () =>
      data.tasks.filter(
        (t) => !doneSet.has(t.id) && !getTaskDueState(t.dueDate, t.dueTime).overdue
      ).length + openPersonalCount,
    [data.tasks, doneSet, openPersonalCount]
  );

  const pinnedAlerts = useMemo(
    () => data.alerts.filter((a) => a.pinned),
    [data.alerts]
  );

  const filtered = useMemo(() => {
    const base = data.alerts.filter((a) => !a.pinned || filter !== "all");
    if (filter === "all") return base;
    if (filter === "general") {
      return data.alerts.filter(
        (a) =>
          a.type === "general" ||
          a.type === "impromptu" ||
          a.type === "lecturer_in_class" ||
          a.type === "opendesk"
      );
    }
    if (filter === "virtual_venue") {
      return data.alerts.filter(
        (a) => a.type === "virtual_link" || a.type === "venue_changed" || a.type === "delayed"
      );
    }
    if (filter === "task") {
      return data.alerts.filter((a) => a.type === "task" || a.type === "resource");
    }
    return data.alerts.filter((a) => a.type === filter);
  }, [data.alerts, filter]);

  if (!data.configured) {
    return (
      <AppShell isOnline={data.isOnline}>
        <FirebaseSetupBanner />
      </AppShell>
    );
  }

  const renderCard = (alert: AlertItem, highlightPinned = false) => {
    const badgeColor =
      alert.type === "cancelled"
        ? "bg-rose-600 text-white"
        : alert.type === "virtual_link"
        ? "bg-sky-600 text-white"
        : alert.type === "venue_changed"
        ? "bg-amber-100 text-amber-950"
        : alert.type === "lecturer_in_class"
        ? "bg-emerald-600 text-white"
        : alert.type === "delayed"
        ? "bg-indigo-100 text-indigo-950"
        : alert.type === "impromptu"
        ? "bg-violet-600 text-white"
        : alert.type === "task"
        ? "bg-amber-400 text-slate-950"
        : alert.type === "resource"
        ? "bg-cyan-600 text-white"
        : alert.type === "opendesk"
        ? "bg-teal-600 text-white"
        : "bg-slate-900 text-white";

    return (
      <article
        key={alert.id}
        className={`cs-surface rounded-2xl p-4 sm:p-5 transition-all duration-200 ${
          highlightPinned ? "ring-2 ring-amber-400/75" : ""
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {alert.pinned ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-900 dark:bg-amber-400/20 dark:text-amber-300">
                <Pin className="h-3 w-3" /> Pinned
              </span>
            ) : null}
            {alert.scope === "faculty" ? (
              <span className="rounded-md bg-indigo-600 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                Faculty Notice
              </span>
            ) : alert.targetCohortIds && alert.targetCohortIds.length > 0 ? (
              <span className="rounded-md bg-indigo-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-indigo-900 dark:bg-indigo-500/20 dark:text-indigo-300">
                Faculty Rep
              </span>
            ) : null}
            <span
              className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold uppercase ${badgeColor}`}
            >
              {alert.type === "general"
                ? "Announcement"
                : alert.type === "resource"
                ? "Library"
                : alert.type.replace(/_/g, " ")}
            </span>
          </div>
          <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
            {formatRelativeTime(alert.createdAt)}
          </span>
        </div>

        <h2 className="mt-2 text-base font-extrabold text-slate-900 dark:text-white">
          {alert.headline}
        </h2>
        <p className="mt-1 whitespace-pre-line text-sm text-slate-600 dark:text-slate-300">
          {alert.details}
        </p>

        {alert.venueLandmark ? (
          <p className="mt-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-600 dark:bg-slate-950 dark:text-slate-400">
            <strong>Landmark:</strong> {alert.venueLandmark}
          </p>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs dark:border-slate-800">
          <span className="inline-flex flex-wrap items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <span>
              Posted by{" "}
              <strong className="text-slate-800 dark:text-slate-200">
                {alert.createdByName}
              </strong>
            </span>
            {alert.createdByCohortLabel ? (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                {alert.createdByCohortLabel}
              </span>
            ) : null}
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {alert.linkUrl ? (
              <a
                href={alert.linkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 font-bold text-white hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
              >
                {alert.linkLabel || "Open Link"} <ExternalLink className="h-3 w-3" />
              </a>
            ) : null}
            {alert.mapsUrl ? (
              <a
                href={alert.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Map <ExternalLink className="h-3 w-3" />
              </a>
            ) : null}
            <a
              href={buildWhatsAppShareUrl(alert.whatsappText)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white hover:bg-emerald-700"
            >
              <Share2 className="h-3 w-3" />
              Forward
            </a>
          </div>
        </div>
      </article>
    );
  };

  return (
    <AppShell
      isOnline={data.isOnline}
      unreadAlertCount={unreadCount}
      upcomingTaskCount={upcomingTaskCount}
    >
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold tracking-[-0.025em] text-slate-900 dark:text-white">
            Announcements &amp; Live Notices
          </h1>
          <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">
            Official departmental info, virtual class links, deadlines, and urgent rep
            alerts.
          </p>
        </div>

        <RepContactsCard />

        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
          {(
            [
              { id: "all", label: "All" },
              { id: "general", label: "Announcements" },
              { id: "virtual_venue", label: "Links & Venues" },
              { id: "task", label: "Tasks & Library" },
              { id: "cancelled", label: "Cancelled" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                filter === item.id
                  ? "bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {filter === "all" && pinnedAlerts.length > 0 ? (
          <section className="space-y-2.5">
            <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-400">
              <Pin className="h-3.5 w-3.5" /> Pinned Notices
            </h2>
            {pinnedAlerts.map((a) => renderCard(a, true))}
          </section>
        ) : null}

        {data.loading ? (
          <SkeletonList count={3} />
        ) : filtered.length === 0 && (filter !== "all" || pinnedAlerts.length === 0) ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
            <Bell className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-700" />
            <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
              No notices in this category yet.
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Whenever a Course Rep posts an announcement or virtual link, it appears here
              instantly.
            </p>
          </div>
        ) : (
          <div className="space-y-3">{filtered.map((a) => renderCard(a, false))}</div>
        )}
      </div>
    </AppShell>
  );
}
