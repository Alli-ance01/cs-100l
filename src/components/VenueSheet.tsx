"use client";

import { Building2, ExternalLink, MapPin, Navigation, X } from "lucide-react";
import type { Venue } from "@/lib/types";

interface VenueSheetProps {
  venue: Venue | null;
  customVenueName?: string;
  onClose: () => void;
}

export function VenueSheet({ venue, customVenueName, onClose }: VenueSheetProps) {
  if (!venue && !customVenueName) return null;

  const title = venue?.name || customVenueName || "Venue";
  const mapsUrl =
    venue?.mapsUrl ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${title} University of Ibadan`
    )}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-amber-400 dark:bg-amber-400/15">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              {venue?.shortCode ? (
                <span className="inline-block rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-amber-300">
                  {venue.shortCode}
                </span>
              ) : null}
              <h3 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
                {title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close venue details"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {venue?.building ? (
          <div className="mt-4 flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <Building2 className="h-4 w-4 text-slate-400" />
            <span>{venue.building}</span>
          </div>
        ) : null}

        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Campus Landmark
          </div>
          <p className="mt-1 leading-relaxed">
            {venue?.landmarkNote ||
              "Custom venue set by your Course Rep. Ask in the class group if you need directions."}
          </p>
        </div>

        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white transition hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
        >
          <Navigation className="h-4 w-4 text-amber-400 dark:text-slate-950" />
          Open in Google Maps
          <ExternalLink className="h-3.5 w-3.5 opacity-70" />
        </a>
      </div>
    </div>
  );
}
