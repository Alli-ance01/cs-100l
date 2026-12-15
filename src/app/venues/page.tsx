"use client";

import { Building2, ExternalLink, MapPin, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { FirebaseSetupBanner } from "@/components/FirebaseSetupBanner";
import { SkeletonList } from "@/components/ui/SkeletonList";
import { useTimetableData } from "@/hooks/useTimetableData";
import { useUnreadAlerts } from "@/hooks/useUnreadAlerts";

export default function VenuesPage() {
  const data = useTimetableData();
  const { unreadCount } = useUnreadAlerts(data.alerts);
  const [queryText, setQueryText] = useState("");

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return data.venues;
    return data.venues.filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        v.shortCode.toLowerCase().includes(q) ||
        v.building.toLowerCase().includes(q) ||
        v.landmarkNote.toLowerCase().includes(q)
    );
  }, [data.venues, queryText]);

  if (!data.configured) {
    return (
      <AppShell isOnline={data.isOnline}>
        <FirebaseSetupBanner />
      </AppShell>
    );
  }

  return (
    <AppShell isOnline={data.isOnline} unreadAlertCount={unreadCount}>
      <div className="space-y-4">
        <div>
          <h1 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
            UI Campus Venue Directory
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Quick landmarks and Google Maps directions for 100L lecture theatres &amp; labs.
          </p>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search SLT, LLT, Trenchard, CBT..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm font-medium text-slate-900 outline-none focus:border-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400"
          />
        </div>

        {data.loading ? (
          <SkeletonList count={3} />
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            No venues match your search.
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((venue) => (
              <article
                key={venue.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-amber-400 dark:bg-slate-800">
                        {venue.shortCode}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <Building2 className="h-3.5 w-3.5" />
                        {venue.building}
                      </span>
                    </div>
                    <h2 className="mt-1.5 text-base font-extrabold text-slate-900 dark:text-white">
                      {venue.name}
                    </h2>
                  </div>

                  <a
                    href={venue.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
                  >
                    <MapPin className="h-3.5 w-3.5 text-amber-400 dark:text-slate-950" />
                    Maps
                    <ExternalLink className="h-3 w-3 opacity-75" />
                  </a>
                </div>

                <p className="mt-2.5 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                  {venue.landmarkNote}
                </p>
              </article>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
