"use client";

import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Pin,
  Search,
  Share2,
  Video,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { CbtPortalCard } from "@/components/CbtPortalCard";
import { FirebaseSetupBanner } from "@/components/FirebaseSetupBanner";
import { ResourcePreviewModal } from "@/components/ResourcePreviewModal";
import { SkeletonList } from "@/components/ui/SkeletonList";
import { usePersonalTasks } from "@/hooks/usePersonalTasks";
import { useTimetableData } from "@/hooks/useTimetableData";
import { useUnreadAlerts } from "@/hooks/useUnreadAlerts";
import { resolveResourceLink } from "@/lib/resource-links";
import { formatRelativeTime, getTaskDueState } from "@/lib/time";
import type { CourseResource, ResourceCategory } from "@/lib/types";
import { buildWhatsAppShareUrl } from "@/lib/whatsapp";

const CATEGORY_META: Record<ResourceCategory, { label: string; badge: string }> = {
  lecture_note: {
    label: "Lecture Notes",
    badge: "bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-300",
  },
  textbook: {
    label: "Textbook",
    badge: "bg-amber-100 text-amber-950 dark:bg-amber-400/20 dark:text-amber-300",
  },
  past_questions: {
    label: "Past Questions",
    badge: "bg-rose-100 text-rose-900 dark:bg-rose-500/20 dark:text-rose-300",
  },
  lab_manual: {
    label: "Lab Manual",
    badge: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-300",
  },
  video: {
    label: "Video",
    badge: "bg-violet-100 text-violet-900 dark:bg-violet-500/20 dark:text-violet-300",
  },
  other: {
    label: "Material",
    badge: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
};

export default function ResourcesPage() {
  const data = useTimetableData();
  const { doneSet, openPersonalCount } = usePersonalTasks();
  const { unreadCount } = useUnreadAlerts(data.alerts);

  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [searchText, setSearchText] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | ResourceCategory>("all");
  const [visibleLimit, setVisibleLimit] = useState(30);
  const [previewItem, setPreviewItem] = useState<CourseResource | null>(null);

  // Support deep link /resources?course=mth-101
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const c = params.get("course");
    if (c) {
      queueMicrotask(() => setSelectedCourseId(c));
    }
  }, []);

  const upcomingTaskCount = useMemo(
    () =>
      data.tasks.filter(
        (t) => !doneSet.has(t.id) && !getTaskDueState(t.dueDate, t.dueTime).overdue
      ).length + openPersonalCount,
    [data.tasks, doneSet, openPersonalCount]
  );

  // Group counts per course
  const countByCourse = useMemo(() => {
    const map = new Map<string, number>();
    data.resources.forEach((r) => {
      map.set(r.courseId, (map.get(r.courseId) || 0) + 1);
    });
    return map;
  }, [data.resources]);

  const selectedCourse = useMemo(
    () => data.courses.find((c) => c.id === selectedCourseId) || null,
    [data.courses, selectedCourseId]
  );

  const searchQuery = searchText.trim().toLowerCase();

  // Base list before category chip filter (used to show accurate counts per category pill)
  const scopedResources = useMemo(() => {
    let list = data.resources;
    if (selectedCourseId) {
      list = list.filter((r) => r.courseId === selectedCourseId);
    }
    if (searchQuery) {
      list = list.filter(
        (r) =>
          r.title.toLowerCase().includes(searchQuery) ||
          r.courseCode.toLowerCase().includes(searchQuery) ||
          (r.description || "").toLowerCase().includes(searchQuery)
      );
    }
    return list;
  }, [data.resources, selectedCourseId, searchQuery]);

  const categoryCounts = useMemo(() => {
    const counts: Record<ResourceCategory, number> = {
      lecture_note: 0,
      textbook: 0,
      past_questions: 0,
      lab_manual: 0,
      video: 0,
      other: 0,
    };
    scopedResources.forEach((r) => {
      counts[r.category] = (counts[r.category] || 0) + 1;
    });
    return counts;
  }, [scopedResources]);

  const visibleResources = useMemo(() => {
    const list =
      categoryFilter === "all"
        ? scopedResources
        : scopedResources.filter((r) => r.category === categoryFilter);
    return list.slice().sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [scopedResources, categoryFilter]);

  const paginatedResources = useMemo(
    () => visibleResources.slice(0, visibleLimit),
    [visibleResources, visibleLimit]
  );

  if (!data.configured) {
    return (
      <AppShell isOnline={data.isOnline}>
        <FirebaseSetupBanner />
      </AppShell>
    );
  }

  const openMaterial = (res: CourseResource) => {
    const resolved = resolveResourceLink(res.url);
    if (resolved.canEmbedPreview) {
      setPreviewItem(res);
    } else {
      window.open(resolved.originalUrl, "_blank", "noopener,noreferrer");
    }
  };

  const renderResourceCard = (res: CourseResource) => {
    const resolved = resolveResourceLink(res.url);
    const cat = CATEGORY_META[res.category] || CATEGORY_META.other;
    const shareText = [
      `📚 *${res.courseCode} — ${res.title}*`,
      ...(res.description ? [res.description] : []),
      `Link: ${res.url}`,
    ].join("\n");

    return (
      <article
        key={res.id}
        className={`cs-surface rounded-2xl p-4 sm:p-5 transition-all duration-200 hover:border-slate-300/90 dark:hover:border-white/15 ${
          res.pinned ? "ring-2 ring-amber-400/70" : ""
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {!selectedCourseId ? (
              <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-extrabold text-amber-400 dark:bg-slate-800">
                {res.courseCode}
              </span>
            ) : null}
            <span
              className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${cat.badge}`}
            >
              {cat.label}
            </span>
            {res.pinned ? (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-400/20 dark:text-amber-300">
                <Pin className="h-2.5 w-2.5" /> Pinned
              </span>
            ) : null}
          </div>

          <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            {res.fileSize || resolved.providerLabel}
          </span>
        </div>

        {/* Clickable Title & Description -> opens PDF directly */}
        <button
          type="button"
          onClick={() => openMaterial(res)}
          className="mt-2 block w-full text-left"
        >
          <h3 className="flex items-start gap-2 text-base font-extrabold leading-snug text-slate-900 hover:text-amber-600 dark:text-white dark:hover:text-amber-400">
            {res.category === "video" ? (
              <Video className="mt-0.5 h-4 w-4 shrink-0 text-violet-500" />
            ) : resolved.provider === "gdrive_folder" ? (
              <FolderOpen className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            ) : (
              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
            )}
            <span>{res.title}</span>
          </h3>
          {res.description ? (
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {res.description}
            </p>
          ) : null}
        </button>

        {/* Action Bar: Read Directly + 1-Tap Download + Share */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {res.uploadedByName} · {formatRelativeTime(res.createdAt)}
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => openMaterial(res)}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
            >
              {resolved.canEmbedPreview ? (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  Read
                </>
              ) : (
                <>
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open
                </>
              )}
            </button>

            {resolved.downloadUrl ? (
              <a
                href={resolved.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                download
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5 text-amber-500" />
                Download
              </a>
            ) : null}

            <a
              href={buildWhatsAppShareUrl(shareText)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
              title="Share to WhatsApp"
            >
              <Share2 className="h-3 w-3" />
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
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {selectedCourseId ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedCourseId(null);
                  setCategoryFilter("all");
                  setVisibleLimit(30);
                }}
                className="mb-1 inline-flex items-center gap-1 text-xs font-extrabold text-amber-600 hover:underline dark:text-amber-400"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                All Courses
              </button>
            ) : null}

            <h1 className="text-xl font-bold tracking-[-0.025em] text-slate-900 dark:text-white">
              {selectedCourse
                ? `${selectedCourse.code} — Study Materials`
                : selectedCourseId
                ? `${selectedCourseId.toUpperCase()} — Materials`
                : "Academic Resource Library"}
            </h1>
            <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">
              {selectedCourse
                ? selectedCourse.title
                : "Tap any subject to read lecture PDFs, textbooks & past questions directly or download them."}
            </p>
          </div>

          <span className="cs-surface rounded-xl px-3 py-1.5 font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
            {selectedCourseId
              ? `${visibleResources.length} files`
              : `${data.resources.length} total files`}
          </span>
        </div>

        {/* Global Search */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={searchText}
            onChange={(e) => {
              setSearchText(e.target.value);
              setVisibleLimit(30);
            }}
            placeholder={
              selectedCourse
                ? `Search ${selectedCourse.code} notes, textbooks, past questions...`
                : "Search PDFs, past questions, textbooks across all courses..."
            }
            className="cs-surface w-full rounded-xl py-2.5 pl-10 pr-4 text-sm font-medium text-slate-900 outline-none transition focus:border-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400"
          />
        </div>

        <div key={selectedCourseId || "grid"} className="animate-page-enter">
        {/* VIEW A: COURSE GRID (when no course chosen & not searching) */}
        {!selectedCourseId && !searchQuery ? (
          <div className="space-y-5">
            <CbtPortalCard />

            {data.loading ? (
              <SkeletonList count={4} />
            ) : (
              <div className="space-y-6">
              {data.courses.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
                  <BookOpen className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-700" />
                  <p className="mt-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                    Courses not configured yet.
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Once your Course Reps add 100L subjects and PDFs, they will appear
                    here organized by course.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {data.courses
                    .filter((c) => c.active)
                    .map((course) => {
                      const fileCount = countByCourse.get(course.id) || 0;
                      return (
                        <button
                          key={course.id}
                          type="button"
                          onClick={() => {
                            setSelectedCourseId(course.id);
                            setCategoryFilter("all");
                            setVisibleLimit(30);
                          }}
                          className="cs-surface group flex items-center justify-between gap-3 rounded-2xl p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-400/70 active:scale-[0.98] dark:hover:border-amber-400/50"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="rounded-lg bg-slate-900 px-2 py-0.5 font-mono text-xs font-extrabold text-amber-400 dark:bg-amber-400/15 dark:text-amber-300">
                                {course.code}
                              </span>
                              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                {fileCount} {fileCount === 1 ? "material" : "materials"}
                              </span>
                            </div>
                            <div className="mt-1.5 truncate text-sm font-bold text-slate-900 dark:text-white">
                              {course.title}
                            </div>
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-slate-900 dark:group-hover:text-amber-400" />
                        </button>
                      );
                    })}
                </div>
              )}

              {/* Recently Uploaded Shelf */}
              {data.resources.length > 0 ? (
                <section className="space-y-3">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Recently Added Materials
                  </h2>
                  <div className="space-y-3">
                    {data.resources.slice(0, 5).map(renderResourceCard)}
                  </div>
                </section>
              ) : null}
              </div>
            )}
          </div>
        ) : (
          /* VIEW B: INSIDE A SUBJECT OR SEARCH RESULTS */
          <div className="space-y-3.5">
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter("all");
                  setVisibleLimit(30);
                }}
                className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  categoryFilter === "all"
                    ? "bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                All ({scopedResources.length})
              </button>
              {(Object.keys(CATEGORY_META) as ResourceCategory[]).map((cat) => {
                const count = categoryCounts[cat] || 0;
                if (count === 0 && categoryFilter !== cat) return null;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setCategoryFilter(cat);
                      setVisibleLimit(30);
                    }}
                    className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      categoryFilter === cat
                        ? "bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950"
                        : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    {CATEGORY_META[cat].label} ({count})
                  </button>
                );
              })}
            </div>

            {data.loading ? (
              <SkeletonList count={3} />
            ) : visibleResources.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
                <BookOpen className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-700" />
                <p className="mt-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                  No materials uploaded here yet.
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Lecture notes, PDFs, and past questions added by your Course Reps will
                  appear here right away.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {paginatedResources.map(renderResourceCard)}
                {visibleResources.length > paginatedResources.length ? (
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((prev) => prev + 30)}
                    className="cs-surface flex w-full items-center justify-center rounded-2xl py-3 text-xs font-bold text-slate-700 transition hover:border-amber-400/50 hover:text-slate-900 dark:text-slate-200 dark:hover:text-amber-300"
                  >
                    Show more ({visibleResources.length - paginatedResources.length} remaining)
                  </button>
                ) : null}
              </div>
            )}
          </div>
        )}
        </div>
      </div>

      <ResourcePreviewModal
        resource={previewItem}
        onClose={() => setPreviewItem(null)}
      />
    </AppShell>
  );
}
