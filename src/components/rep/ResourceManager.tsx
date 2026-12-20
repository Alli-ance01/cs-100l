"use client";

import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  FolderOpen,
  Info,
  Layers,
  Loader2,
  Pencil,
  Pin,
  Plus,
  Search,
  Share2,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { Toggle } from "@/components/ui/Toggle";
import { getFriendlyErrorMessage } from "@/lib/errors";
import { parseBulkResourceText } from "@/lib/resource-bulk";
import { resolveResourceLink } from "@/lib/resource-links";
import { formatRelativeTime } from "@/lib/time";
import type { Course, CourseResource, ResourceCategory } from "@/lib/types";
import { buildWhatsAppShareUrl } from "@/lib/whatsapp";

interface ResourceManagerProps {
  getIdToken: () => Promise<string>;
  courses: Course[];
  resources: CourseResource[];
  targetCohortId?: string;
  onPublished: (res: {
    pushSentCount: number;
    pushWarning?: string;
    whatsappText: string;
  }) => void;
}

const INPUT_CLS =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400";

const CATEGORY_OPTIONS: { value: ResourceCategory; label: string }[] = [
  { value: "lecture_note", label: "Lecture Notes / Slides" },
  { value: "textbook", label: "Textbook / PDF Book" },
  { value: "past_questions", label: "Past Questions" },
  { value: "lab_manual", label: "Lab / Practical Manual" },
  { value: "video", label: "Video Tutorial / Recording" },
  { value: "other", label: "Other Material" },
];

const CATEGORY_SHORT_LABELS: Record<ResourceCategory, string> = {
  lecture_note: "Lecture Notes",
  textbook: "Textbook",
  past_questions: "Past Questions",
  lab_manual: "Lab Manual",
  video: "Video",
  other: "Material",
};

export function ResourceManager({
  getIdToken,
  courses,
  resources,
  targetCohortId,
  onPublished,
}: ResourceManagerProps) {
  const toast = useToast();
  const [courseId, setCourseId] = useState(courses[0]?.id || "");
  const [category, setCategory] = useState<ResourceCategory>("lecture_note");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [fileSize, setFileSize] = useState("");
  const [description, setDescription] = useState("");
  const [pinned, setPinned] = useState(false);
  const [sendPush, setSendPush] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [filterCourseId, setFilterCourseId] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(25);
  const [pinningId, setPinningId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Edit modal state
  const [editingItem, setEditingItem] = useState<CourseResource | null>(null);
  const [editCourseId, setEditCourseId] = useState("");
  const [editCategory, setEditCategory] = useState<ResourceCategory>("lecture_note");
  const [editTitle, setEditTitle] = useState("");
  const [editUrl, setEditUrl] = useState("");
  const [editFileSize, setEditFileSize] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editPinned, setEditPinned] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");

  // Bulk import modal state
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkCourseId, setBulkCourseId] = useState("");
  const [bulkCategory, setBulkCategory] = useState<ResourceCategory>("lecture_note");
  const [bulkText, setBulkText] = useState("");
  const [bulkSendPush, setBulkSendPush] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState("");

  useEffect(() => {
    if (!editingItem && !bulkOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (editingItem && !savingEdit) setEditingItem(null);
        if (bulkOpen && !bulkBusy) setBulkOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [editingItem, savingEdit, bulkOpen, bulkBusy]);

  const courseOptions = useMemo(
    () => courses.map((c) => ({ value: c.id, label: c.code, sublabel: c.title })),
    [courses]
  );

  const filterCourseOptions = useMemo(
    () => [
      { value: "all", label: "All Courses", sublabel: `${resources.length} total files` },
      ...courses.map((c) => ({ value: c.id, label: c.code, sublabel: c.title })),
    ],
    [courses, resources.length]
  );

  const liveLinkPreview = useMemo(() => {
    const trimmed = url.trim();
    if (!/^https?:\/\/\S+/i.test(trimmed)) return null;
    return resolveResourceLink(trimmed);
  }, [url]);

  const editLinkPreview = useMemo(() => {
    const trimmed = editUrl.trim();
    if (!/^https?:\/\/\S+/i.test(trimmed)) return null;
    return resolveResourceLink(trimmed);
  }, [editUrl]);

  const bulkParsed = useMemo(() => parseBulkResourceText(bulkText), [bulkText]);

  const filteredResources = useMemo(() => {
    let list =
      filterCourseId === "all"
        ? resources
        : resources.filter((r) => r.courseId === filterCourseId);
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (r) =>
          r.title.toLowerCase().includes(q) ||
          r.courseCode.toLowerCase().includes(q) ||
          (r.description || "").toLowerCase().includes(q)
      );
    }
    return list.slice().sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [resources, filterCourseId, searchQuery]);

  const paginatedResources = useMemo(
    () => filteredResources.slice(0, visibleCount),
    [filteredResources, visibleCount]
  );

  const openEditModal = (item: CourseResource) => {
    setEditingItem(item);
    setEditCourseId(item.courseId);
    setEditCategory(item.category);
    setEditTitle(item.title);
    setEditUrl(item.url);
    setEditFileSize(item.fileSize || "");
    setEditDescription(item.description || "");
    setEditPinned(Boolean(item.pinned));
    setEditError("");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setEditError("");
    setSavingEdit(true);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/resources", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: editingItem.id,
          courseId: editCourseId,
          category: editCategory,
          title: editTitle.trim(),
          url: editUrl.trim(),
          fileSize: editFileSize.trim(),
          description: editDescription.trim(),
          pinned: editPinned,
        }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) throw new Error(json.error || "Failed to update material.");
      setEditingItem(null);
      toast.success("Material updated!");
    } catch (err) {
      const msg = getFriendlyErrorMessage(err, "Failed to update material.");
      setEditError(msg);
      toast.error(msg);
    } finally {
      setSavingEdit(false);
    }
  };

  const openBulkModal = () => {
    setBulkCourseId(courseId || courses[0]?.id || "");
    setBulkCategory("lecture_note");
    setBulkText("");
    setBulkSendPush(false);
    setBulkError("");
    setBulkOpen(true);
  };

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveCourse = bulkCourseId || courses[0]?.id;
    if (!effectiveCourse) {
      setBulkError("Add courses in Setup first.");
      return;
    }
    if (bulkParsed.items.length === 0) {
      setBulkError("Paste at least one valid URL line to import.");
      return;
    }
    if (bulkParsed.items.length > 50) {
      setBulkError("Import up to 50 files at a time.");
      return;
    }

    setBulkError("");
    setBulkBusy(true);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/resources", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode: "bulk",
          courseId: effectiveCourse,
          ...(targetCohortId ? { targetCohortId } : {}),
          defaultCategory: bulkCategory,
          items: bulkParsed.items.map((item) => ({
            title: item.title,
            url: item.url,
            ...(item.fileSize ? { fileSize: item.fileSize } : {}),
          })),
          sendPush: bulkSendPush,
        }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) throw new Error(json.error || "Failed to bulk import materials.");

      setBulkOpen(false);
      setBulkText("");
      if (bulkSendPush) {
        onPublished({
          pushSentCount: json.pushSentCount ?? 0,
          pushWarning: json.pushWarning,
          whatsappText: json.whatsappText ?? "",
        });
      }
      toast.success(`Imported ${json.importedCount ?? bulkParsed.items.length} materials!`);
    } catch (err) {
      const msg = getFriendlyErrorMessage(err, "Bulk import failed.");
      setBulkError(msg);
      toast.error(msg);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveCourse = courseId || courses[0]?.id;
    if (!effectiveCourse) {
      setErrorMsg("Add courses in Setup first.");
      return;
    }

    setErrorMsg("");
    setBusy(true);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/resources", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          courseId: effectiveCourse,
          ...(targetCohortId ? { targetCohortId } : {}),
          category,
          title: title.trim(),
          url: url.trim(),
          fileSize: fileSize.trim() || undefined,
          description: description.trim() || undefined,
          pinned,
          sendPush,
        }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) throw new Error(json.error || "Failed to save study material.");

      setTitle("");
      setUrl("");
      setFileSize("");
      setDescription("");
      setPinned(false);

      if (sendPush) {
        onPublished({
          pushSentCount: json.pushSentCount ?? 0,
          pushWarning: json.pushWarning,
          whatsappText: json.whatsappText ?? "",
        });
      }
      toast.success("Material added to Library!");
    } catch (err) {
      const msg = getFriendlyErrorMessage(err, "Failed to save study material.");
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePin = async (item: CourseResource) => {
    setPinningId(item.id);
    try {
      const token = await getIdToken();
      const nextPinned = !item.pinned;
      const res = await fetch("/api/resources", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id: item.id, pinned: nextPinned }),
      });
      if (!res.ok) throw new Error("Could not update pin state.");
      toast.success(nextPinned ? "Material pinned to top." : "Material unpinned.");
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "Failed to update pin."));
    } finally {
      setPinningId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      setTimeout(() => setConfirmDeleteId((c) => (c === id ? null : c)), 3500);
      return;
    }
    setDeletingId(id);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/resources", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error("Could not delete material.");
      setConfirmDeleteId(null);
      toast.success("Material removed from Library.");
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "Failed to delete material."));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-amber-500" />
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Add Study Material / PDF to Library
            </h3>
          </div>

          <button
            type="button"
            disabled={courses.length === 0}
            onClick={openBulkModal}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Layers className="h-3.5 w-3.5 text-amber-500" />
            Bulk Import
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <CustomSelect
            value={courseId || courses[0]?.id || ""}
            onChange={setCourseId}
            options={courseOptions}
            placeholder="Select course"
          />

          <CustomSelect
            value={category}
            onChange={(v) => setCategory(v as ResourceCategory)}
            options={CATEGORY_OPTIONS}
          />
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Material title (e.g. MTH 101 — Set Theory & Logic Notes)"
          className={INPUT_CLS}
          required
        />

        <div className="space-y-1.5">
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Paste Google Drive PDF link, direct .pdf URL, or YouTube/LMS link"
            className={INPUT_CLS}
            required
          />

          {liveLinkPreview ? (
            <div
              className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-bold ${
                liveLinkPreview.canEmbedPreview
                  ? "border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                  : "border border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>
                {liveLinkPreview.provider === "gdrive_file"
                  ? "Google Drive PDF detected — In-app Reader & 1-Tap Download enabled!"
                  : liveLinkPreview.provider === "direct_pdf"
                  ? "Direct PDF detected — In-app Reader & 1-Tap Download enabled!"
                  : liveLinkPreview.provider === "gdrive_folder"
                  ? "Google Drive folder detected — Opens directly in Drive."
                  : liveLinkPreview.provider === "youtube"
                  ? "YouTube link detected — Opens directly in YouTube."
                  : "External link detected — Opens cleanly in a new tab."}
              </span>
            </div>
          ) : (
            <p className="flex items-start gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:bg-slate-950 dark:text-slate-400">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
              <span>
                <strong>Google Drive Tip:</strong> Set file sharing to{" "}
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Anyone with the link → Viewer
                </span>{" "}
                so coursemates can read in-app and download in 1 tap.
              </span>
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="text"
            value={fileSize}
            onChange={(e) => setFileSize(e.target.value)}
            placeholder="Size (optional, e.g. 4.2 MB)"
            className={INPUT_CLS}
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short note (optional, e.g. Weeks 1–3 chapters + exercises)"
            className={`${INPUT_CLS} sm:col-span-2`}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4">
            <Toggle size="sm" checked={sendPush} onChange={setSendPush} label="Send Push" />
            <Toggle size="sm" checked={pinned} onChange={setPinned} label="Pin Material" />
          </div>

          <button
            type="submit"
            disabled={busy || courses.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            {busy ? "Saving..." : "Add to Library"}
          </button>
        </div>

        {errorMsg ? (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
            {errorMsg}
          </p>
        ) : null}
      </form>

      {/* Uploaded Resources List */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Uploaded Materials ({filteredResources.length})
          </h3>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative flex-1 sm:w-52 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleCount(25);
                }}
                placeholder="Search files..."
                className={`${INPUT_CLS} pl-8 py-1.5 text-xs`}
              />
            </div>
            <div className="w-44">
              <CustomSelect
                value={filterCourseId}
                onChange={(v) => {
                  setFilterCourseId(v);
                  setVisibleCount(25);
                }}
                options={filterCourseOptions}
                placeholder="Filter course"
              />
            </div>
          </div>
        </div>

        {filteredResources.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            No study materials uploaded in this view yet.
          </div>
        ) : (
          <>
          {paginatedResources.map((item) => {
            const resolved = resolveResourceLink(item.url);
            const shareText = [
              `📚 *${item.courseCode} — ${item.title}*`,
              ...(item.description ? [item.description] : []),
              `Link: ${item.url}`,
            ].join("\n");

            return (
              <div
                key={item.id}
                className={`flex items-start justify-between gap-3 rounded-xl bg-white px-3.5 py-3 dark:bg-slate-900 ${
                  item.pinned
                    ? "border-2 border-amber-400"
                    : "border border-slate-200 dark:border-slate-800"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-400 dark:bg-slate-800">
                      {item.courseCode}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {CATEGORY_SHORT_LABELS[item.category] || "Material"}
                    </span>
                    {item.fileSize ? (
                      <span className="font-mono text-[10px] font-semibold text-slate-400">
                        {item.fileSize}
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-1 flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                    {item.category === "video" ? (
                      <Video className="h-3.5 w-3.5 shrink-0 text-violet-500" />
                    ) : resolved.provider === "gdrive_folder" ? (
                      <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                    )}
                    <span className="truncate">{item.title}</span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>
                      {resolved.providerLabel} · {formatRelativeTime(item.createdAt)}
                    </span>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 font-bold text-sky-700 hover:underline dark:text-sky-400"
                    >
                      Source <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    title="Edit material"
                    aria-label="Edit material"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>

                  <a
                    href={buildWhatsAppShareUrl(shareText)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg p-1.5 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/15"
                    title="Share on WhatsApp"
                    aria-label="Share material on WhatsApp"
                  >
                    <Share2 className="h-4 w-4" />
                  </a>

                  <button
                    type="button"
                    disabled={pinningId === item.id}
                    onClick={() => handleTogglePin(item)}
                    className={`rounded-lg p-1.5 transition ${
                      item.pinned
                        ? "bg-amber-100 text-amber-700 dark:bg-amber-400/20 dark:text-amber-300"
                        : "text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    }`}
                    title={item.pinned ? "Unpin material" : "Pin material"}
                    aria-label={item.pinned ? "Unpin material" : "Pin material"}
                  >
                    {pinningId === item.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Pin className="h-4 w-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={deletingId === item.id}
                    onClick={() => handleDelete(item.id)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold transition ${
                      confirmDeleteId === item.id
                        ? "bg-rose-600 text-white"
                        : "text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                    }`}
                    aria-label="Delete material"
                  >
                    {deletingId === item.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                    {confirmDeleteId === item.id ? "Confirm?" : null}
                  </button>
                </div>
              </div>
            );
          })}
          {filteredResources.length > paginatedResources.length ? (
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + 25)}
              className="flex w-full items-center justify-center rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Show 25 more ({filteredResources.length - paginatedResources.length} remaining)
            </button>
          ) : null}
          </>
        )}
      </div>

      {/* Edit Material Modal */}
      {editingItem ? (
        <div
          className="animate-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => !savingEdit && setEditingItem(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-enter cs-surface max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-3xl p-5 shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Edit Study Material
              </h3>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingItem(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Close edit modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <CustomSelect
                value={editCourseId}
                onChange={setEditCourseId}
                options={courseOptions}
                placeholder="Select course"
              />
              <CustomSelect
                value={editCategory}
                onChange={(v) => setEditCategory(v as ResourceCategory)}
                options={CATEGORY_OPTIONS}
              />
            </div>

            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder="Material title"
              className={INPUT_CLS}
              required
              minLength={2}
            />

            <div className="space-y-1.5">
              <input
                type="url"
                value={editUrl}
                onChange={(e) => setEditUrl(e.target.value)}
                placeholder="Resource URL"
                className={INPUT_CLS}
                required
              />
              {editLinkPreview ? (
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  <span>
                    {editLinkPreview.providerLabel}
                    {editLinkPreview.canEmbedPreview ? " · In-app reader ready" : ""}
                  </span>
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                type="text"
                value={editFileSize}
                onChange={(e) => setEditFileSize(e.target.value)}
                placeholder="Size (e.g. 4.2 MB)"
                className={INPUT_CLS}
              />
              <input
                type="text"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Short note (optional)"
                className={`${INPUT_CLS} sm:col-span-2`}
              />
            </div>

            <div className="pt-1">
              <Toggle
                size="sm"
                checked={editPinned}
                onChange={setEditPinned}
                label="Pin Material"
              />
            </div>

            {editError ? (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                {editError}
              </p>
            ) : null}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingItem(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
              >
                {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Bulk Import Modal */}
      {bulkOpen ? (
        <div
          className="animate-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => !bulkBusy && setBulkOpen(false)}
        >
          <form
            onSubmit={handleBulkSubmit}
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-enter cs-surface max-h-[90vh] w-full max-w-xl space-y-3 overflow-y-auto rounded-t-3xl p-5 shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                  <Layers className="h-4 w-4 text-amber-500" />
                  Bulk Import Materials
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Paste up to 50 Google Drive or PDF links at once (one per line).
                </p>
              </div>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => setBulkOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Close bulk import modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <CustomSelect
                value={bulkCourseId || courses[0]?.id || ""}
                onChange={setBulkCourseId}
                options={courseOptions}
                placeholder="Target course"
              />
              <CustomSelect
                value={bulkCategory}
                onChange={(v) => setBulkCategory(v as ResourceCategory)}
                options={CATEGORY_OPTIONS}
              />
            </div>

            <div>
              <textarea
                rows={6}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={
                  "Algebra Cheat Sheet | https://drive.google.com/file/d/.../view | 50 KB\nPure Math Textbook | https://drive.google.com/file/d/.../view | 12.3 MB\nhttps://example.com/Week1-Notes.pdf"
                }
                className={`${INPUT_CLS} font-mono text-xs`}
                required
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Format: <code className="font-mono">Title | URL | Size (optional)</code> or
                paste raw URLs one per line.
              </p>
            </div>

            {/* Live parsed preview */}
            {bulkParsed.items.length > 0 || bulkParsed.invalidLines.length > 0 ? (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-extrabold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {bulkParsed.items.length}{" "}
                    {bulkParsed.items.length === 1 ? "material" : "materials"} ready
                  </span>
                  {bulkParsed.invalidLines.length > 0 ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-400">
                      <AlertCircle className="h-3.5 w-3.5" />
                      {bulkParsed.invalidLines.length} skipped (no valid URL)
                    </span>
                  ) : null}
                </div>

                {bulkParsed.items.length > 0 ? (
                  <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                    {bulkParsed.items.map((item) => (
                      <div
                        key={`${item.lineNumber}-${item.url}`}
                        className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs dark:bg-slate-900"
                      >
                        <span className="truncate font-bold text-slate-800 dark:text-slate-100">
                          {item.title}
                        </span>
                        <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {item.fileSize || item.resolved.providerLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <Toggle
                size="sm"
                checked={bulkSendPush}
                onChange={setBulkSendPush}
                label="Send 1 summary push"
              />

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => setBulkOpen(false)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bulkBusy || bulkParsed.items.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
                >
                  {bulkBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  {bulkBusy
                    ? "Importing..."
                    : `Import ${bulkParsed.items.length || ""} Files`}
                </button>
              </div>
            </div>

            {bulkError ? (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                {bulkError}
              </p>
            ) : null}
          </form>
        </div>
      ) : null}
    </div>
  );
}
