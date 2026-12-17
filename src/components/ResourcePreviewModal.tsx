"use client";

import { Download, ExternalLink, Loader2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { resolveResourceLink } from "@/lib/resource-links";
import type { CourseResource } from "@/lib/types";

interface ResourcePreviewModalProps {
  resource: CourseResource | null;
  onClose: () => void;
}

export function ResourcePreviewModal({
  resource,
  onClose,
}: ResourcePreviewModalProps) {
  const [loadedUrl, setLoadedUrl] = useState<string>("");

  useEffect(() => {
    if (!resource) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [resource, onClose]);

  if (!resource) return null;

  const resolved = resolveResourceLink(resource.url);
  const frameLoaded = loadedUrl === resolved.previewUrl;

  return (
    <div
      className="animate-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-0 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-modal-enter flex h-full w-full max-w-4xl flex-col overflow-hidden bg-white shadow-2xl dark:bg-slate-950 sm:h-[90vh] sm:rounded-2xl sm:border sm:border-slate-700"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Reader Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#090D16] px-4 py-3 text-white">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-slate-950">
                {resource.courseCode}
              </span>
              {resource.fileSize ? (
                <span className="font-mono text-[11px] text-slate-400">
                  {resource.fileSize}
                </span>
              ) : null}
            </div>
            <h3 className="mt-0.5 truncate text-sm font-extrabold">{resource.title}</h3>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {resolved.downloadUrl ? (
              <a
                href={resolved.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                download
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-amber-300"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </a>
            ) : null}

            <a
              href={resolved.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
              title="Open in new tab"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Open</span>
            </a>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Close reader"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Embedded Viewer Body */}
        <div className="relative flex-1 bg-slate-100 dark:bg-slate-900">
          {!frameLoaded ? (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin text-amber-500" />
              Loading document preview...
            </div>
          ) : null}

          <iframe
            src={resolved.previewUrl}
            title={resource.title}
            onLoad={() => setLoadedUrl(resolved.previewUrl)}
            className="h-full w-full border-0"
            allow="autoplay"
          />
        </div>
      </div>
    </div>
  );
}
