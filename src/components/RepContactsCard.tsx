"use client";

import { Mail, MessageCircle, Phone, ShieldCheck } from "lucide-react";
import { usePlatform } from "@/components/PlatformProvider";
import { normalizeWhatsAppDigits } from "@/lib/platform";

export function RepContactsCard() {
  const { showRepContacts, activeRepContacts, activeCohort } = usePlatform();

  if (!showRepContacts || activeRepContacts.length === 0) {
    return null;
  }

  return (
    <section className="cs-surface overflow-hidden rounded-2xl">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-white/[0.06]">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-amber-400 dark:bg-amber-400/15 dark:text-amber-300">
            <ShieldCheck className="h-3.5 w-3.5" />
          </span>
          <div>
            <h2 className="text-xs font-bold tracking-[-0.01em] text-slate-900 dark:text-white">
              {activeCohort.shortLabel} Course Reps
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Need direct help? Reach out to your class leadership.
            </p>
          </div>
        </div>
      </div>

      <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
        {activeRepContacts.map((contact) => {
          const waDigits = contact.phone ? normalizeWhatsAppDigits(contact.phone) : "";
          const initials = contact.name
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((part) => part[0]?.toUpperCase() || "")
            .join("");

          return (
            <div
              key={contact.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 font-mono text-xs font-bold text-slate-800 dark:bg-white/[0.07] dark:text-amber-300">
                  {initials || "CR"}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-xs font-bold text-slate-900 dark:text-white">
                      {contact.name}
                    </span>
                    <span className="rounded-md bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                      {contact.roleTitle}
                    </span>
                  </div>
                  {contact.note ? (
                    <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {contact.note}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {waDigits ? (
                  <a
                    href={`https://wa.me/${waDigits}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-emerald-700 active:scale-95"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp
                  </a>
                ) : null}
                {contact.phone ? (
                  <a
                    href={`tel:${contact.phone.replace(/\s+/g, "")}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08]"
                    title={`Call ${contact.name}`}
                    aria-label={`Call ${contact.name}`}
                  >
                    <Phone className="h-3.5 w-3.5" />
                  </a>
                ) : null}
                {contact.email ? (
                  <a
                    href={`mailto:${contact.email}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08]"
                    title={`Email ${contact.name}`}
                    aria-label={`Email ${contact.name}`}
                  >
                    <Mail className="h-3.5 w-3.5" />
                  </a>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
