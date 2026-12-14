"use client";

import { Bell, ExternalLink, Share2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { FirebaseSetupBanner } from "@/components/FirebaseSetupBanner";
import { useTimetableData } from "@/hooks/useTimetableData";
import { formatRelativeTime } from "@/lib/time";
import { buildWhatsAppShareUrl } from "@/lib/whatsapp";

export default function UpdatesPage() {
  const data = useTimetableData();

  if (!data.configured) {
    return (
      <AppShell isOnline={data.isOnline}>
        <FirebaseSetupBanner />
      </AppShell>
    );
  }

  return (
    <AppShell isOnline={data.isOnline} alertCount={data.alerts.length}>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
              Live Class Updates
            </h1>
            <p className="text-xs text-slate-500">
              Official venue changes, cancellations, and notices from your Course Reps.
            </p>
          </div>
        </div>

        {data.alerts.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <Bell className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-700">
              No updates posted yet.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Whenever a Course Rep changes a venue or cancels a lecture, it appears here
              instantly.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {data.alerts.map((alert) => {
              const badgeColor =
                alert.type === "cancelled"
                  ? "bg-rose-600 text-white"
                  : alert.type === "venue_changed"
                  ? "bg-amber-100 text-amber-950"
                  : alert.type === "lecturer_in_class"
                  ? "bg-emerald-600 text-white"
                  : alert.type === "delayed"
                  ? "bg-indigo-100 text-indigo-950"
                  : alert.type === "impromptu"
                  ? "bg-violet-600 text-white"
                  : "bg-slate-100 text-slate-800";

              return (
                <article
                  key={alert.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold uppercase ${badgeColor}`}
                    >
                      {alert.type.replace(/_/g, " ")}
                    </span>
                    <span className="text-xs font-medium text-slate-400">
                      {formatRelativeTime(alert.createdAt)}
                    </span>
                  </div>

                  <h2 className="mt-2 text-base font-extrabold text-slate-900">
                    {alert.headline}
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">{alert.details}</p>

                  {alert.venueLandmark ? (
                    <p className="mt-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-600">
                      <strong>Landmark:</strong> {alert.venueLandmark}
                    </p>
                  ) : null}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                    <span className="text-slate-500">
                      Posted by{" "}
                      <strong className="text-slate-800">{alert.createdByName}</strong>
                    </span>

                    <div className="flex items-center gap-2">
                      {alert.mapsUrl ? (
                        <a
                          href={alert.mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-bold text-slate-700 hover:bg-slate-50"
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
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
