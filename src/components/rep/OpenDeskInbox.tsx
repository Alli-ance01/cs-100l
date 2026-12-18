"use client";

import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  MessageSquareHeart,
  RefreshCw,
  Send,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { SkeletonList } from "@/components/ui/SkeletonList";
import { Toggle } from "@/components/ui/Toggle";
import { getFriendlyErrorMessage } from "@/lib/errors";
import { formatRelativeTime } from "@/lib/time";
import type { OpenDeskStatus, OpenDeskSubmission } from "@/lib/types";

interface OpenDeskInboxProps {
  getIdToken: () => Promise<string>;
  cohortId?: string;
  onPublished?: (res: {
    pushSentCount: number;
    pushWarning?: string;
    whatsappText: string;
  }) => void;
  onCountChange?: (newCount: number) => void;
}

export function OpenDeskInbox({
  getIdToken,
  cohortId,
  onPublished,
  onCountChange,
}: OpenDeskInboxProps) {
  const toast = useToast();
  const [items, setItems] = useState<OpenDeskSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [statusDraft, setStatusDraft] = useState<OpenDeskStatus>("replied");
  const [publishDraft, setPublishDraft] = useState(false);
  const [broadcastDraft, setBroadcastDraft] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const inboxUrl = cohortId
    ? `/api/opendesk?cohortId=${encodeURIComponent(cohortId)}`
    : "/api/opendesk";

  const loadInbox = useCallback(async () => {
    setErrorMsg("");
    setLoading(true);
    try {
      const token = await getIdToken();
      const res = await fetch(inboxUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) throw new Error(json.error || "Failed to load inbox.");
      const list = (json.submissions || []) as OpenDeskSubmission[];
      setItems(list);
      onCountChange?.(list.filter((s) => s.status === "new").length);
    } catch (err) {
      setErrorMsg(getFriendlyErrorMessage(err, "Could not load OpenDesk inbox."));
    } finally {
      setLoading(false);
    }
  }, [getIdToken, inboxUrl, onCountChange]);

  useEffect(() => {
    let cancelled = false;
    getIdToken()
      .then((token) =>
        fetch(inboxUrl, {
          headers: { Authorization: `Bearer ${token}` },
        })
      )
      .then((res) => res.text().then((raw) => ({ ok: res.ok, raw })))
      .then(({ ok, raw }) => {
        if (cancelled) return;
        const json = raw ? JSON.parse(raw) : {};
        if (!ok) {
          setErrorMsg(json.error || "Failed to load inbox.");
        } else {
          const list = (json.submissions || []) as OpenDeskSubmission[];
          setItems(list);
          onCountChange?.(list.filter((s) => s.status === "new").length);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(getFriendlyErrorMessage(err, "Could not load OpenDesk inbox."));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [getIdToken, inboxUrl, onCountChange]);

  const openReplyBox = (sub: OpenDeskSubmission) => {
    setActiveId(sub.id);
    setReplyDraft(sub.repReply || "");
    setStatusDraft(sub.status === "new" ? "replied" : sub.status);
    setPublishDraft(sub.isPublic);
    setBroadcastDraft(false);
  };

  const handleSaveModeration = async (id: string) => {
    setSaving(true);
    setErrorMsg("");
    try {
      const token = await getIdToken();
      const res = await fetch("/api/opendesk", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id,
          repReply: replyDraft,
          status: statusDraft,
          isPublic: publishDraft,
          broadcastPush: publishDraft && broadcastDraft,
        }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) throw new Error(json.error || "Failed to save response.");

      setActiveId(null);
      await loadInbox();
      toast.success(
        publishDraft
          ? "Reply saved and published anonymously to OpenDesk Board!"
          : "Private reply saved!"
      );

      if (json.whatsappText && onPublished) {
        onPublished({
          pushSentCount: json.pushSentCount ?? 0,
          pushWarning: json.pushWarning,
          whatsappText: json.whatsappText,
        });
      }
    } catch (err) {
      const msg = getFriendlyErrorMessage(err, "Failed to save response.");
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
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
      const res = await fetch("/api/opendesk", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error("Failed to delete submission.");
      setConfirmDeleteId(null);
      toast.success("Submission deleted.");
      await loadInbox();
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "Could not delete submission."));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <MessageSquareHeart className="h-4 w-4 text-amber-500" />
          <div>
            <div className="text-sm font-extrabold text-slate-900 dark:text-white">
              Private OpenDesk Inbox ({items.length})
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Only visible to Lead Rep &amp; Assistant Rep until you publish anonymized.
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => loadInbox()}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {errorMsg ? (
        <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <SkeletonList count={3} />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          No OpenDesk submissions yet.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((sub) => {
            const isEditing = activeId === sub.id;
            return (
              <article
                key={sub.id}
                className={`rounded-2xl bg-white p-4 shadow-xs dark:bg-slate-900 ${
                  sub.status === "new"
                    ? "border-2 border-amber-400"
                    : "border border-slate-200 dark:border-slate-800"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-extrabold text-slate-800 dark:bg-slate-800 dark:text-amber-300">
                      {sub.trackingCode}
                    </span>
                    <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold uppercase text-white dark:bg-slate-800">
                      {sub.category.replace("_", " ")}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {sub.status.replace("_", " ")}
                    </span>
                    {sub.isPublic ? (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-300">
                        <Eye className="h-3 w-3" /> Public Board
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        <EyeOff className="h-3 w-3" /> Private
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {formatRelativeTime(sub.createdAt)}
                  </span>
                </div>

                <div className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <Lock className="h-3 w-3" />
                  Sender:{" "}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {sub.isAnonymous
                      ? "Anonymous Student"
                      : `${sub.senderName || "Named Student"} (Private to Reps)`}
                  </strong>
                </div>

                <h4 className="mt-1.5 text-base font-extrabold text-slate-900 dark:text-white">
                  {sub.subject}
                </h4>
                <p className="mt-1 whitespace-pre-line text-sm text-slate-700 dark:text-slate-300">
                  {sub.message}
                </p>

                {sub.repReply && !isEditing ? (
                  <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-slate-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-slate-100">
                    <div className="font-extrabold text-emerald-900 dark:text-emerald-300">
                      <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                      Replied by {sub.repliedByName || "Rep"}
                    </div>
                    <p className="mt-1 whitespace-pre-line">{sub.repReply}</p>
                  </div>
                ) : null}

                {isEditing ? (
                  <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        Your Official Reply
                      </label>
                      <textarea
                        rows={3}
                        value={replyDraft}
                        onChange={(e) => setReplyDraft(e.target.value)}
                        placeholder="Write a clear, helpful reply. The student can read this privately with their tracking code..."
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-amber-400"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                          Status
                        </label>
                        <CustomSelect
                          value={statusDraft}
                          onChange={(v) => setStatusDraft(v as OpenDeskStatus)}
                          options={[
                            { value: "in_review", label: "In Review" },
                            { value: "replied", label: "Answered / Replied" },
                            { value: "resolved", label: "Resolved" },
                          ]}
                        />
                      </div>

                      <div className="flex flex-col justify-center gap-2 pt-2">
                        <Toggle
                          size="sm"
                          checked={publishDraft}
                          onChange={setPublishDraft}
                          label="Publish Anonymously to Board"
                        />
                        {publishDraft ? (
                          <Toggle
                            size="sm"
                            checked={broadcastDraft}
                            onChange={setBroadcastDraft}
                            label="Also Send Push + WhatsApp Alert"
                          />
                        ) : null}
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveId(null)}
                        className="flex-1 rounded-xl border border-slate-300 bg-white py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleSaveModeration(sub.id)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
                      >
                        {saving ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400 dark:text-slate-950" />
                        ) : (
                          <Send className="h-3.5 w-3.5 text-amber-400 dark:text-slate-950" />
                        )}
                        {saving ? "Saving..." : "Save Reply"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => openReplyBox(sub)}
                      className="rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
                    >
                      {sub.repReply ? "Edit Reply / Publish" : "Reply / Moderate"}
                    </button>

                    <button
                      type="button"
                      disabled={deletingId === sub.id}
                      onClick={() => handleDelete(sub.id)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                        confirmDeleteId === sub.id
                          ? "bg-rose-600 text-white"
                          : "text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15"
                      }`}
                    >
                      {deletingId === sub.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      {confirmDeleteId === sub.id ? "Confirm?" : "Delete"}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
