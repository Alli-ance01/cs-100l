"use client";

import { Loader2, UserPlus } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Toggle } from "@/components/ui/Toggle";
import { getFriendlyErrorMessage } from "@/lib/errors";
import type { RepProfile } from "@/lib/types";

interface TeamManagerProps {
  currentRep: RepProfile;
  reps: RepProfile[];
  getIdToken: () => Promise<string>;
  onRefresh: () => Promise<void>;
}

const INPUT_CLS =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400";

export function TeamManager({
  currentRep,
  reps,
  getIdToken,
  onRefresh,
}: TeamManagerProps) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [togglingUid, setTogglingUid] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const isLead = currentRep.role === "lead_rep";

  const handleAddRep = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setBusy(true);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/reps", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password: password || undefined,
        }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) throw new Error(json.error || "Could not add rep.");
      toast.success(`Added ${name.trim()} as Assistant Rep!`);
      setName("");
      setEmail("");
      setPassword("");
      await onRefresh();
    } catch (err) {
      const msg = getFriendlyErrorMessage(err, "Failed to add rep.");
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (target: RepProfile, nextActive: boolean) => {
    setErrorMsg("");
    setTogglingUid(target.uid);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/reps", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          uid: target.uid,
          active: nextActive,
        }),
      });
      const raw = await res.text();
      const json = raw ? JSON.parse(raw) : {};
      if (!res.ok) throw new Error(json.error || "Could not update rep.");
      toast.success(
        nextActive ? `Reactivated ${target.name}.` : `Deactivated ${target.name}.`
      );
      await onRefresh();
    } catch (err) {
      const msg = getFriendlyErrorMessage(err, "Failed to update rep.");
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setTogglingUid(null);
    }
  };

  return (
    <div className="space-y-5">
      {isLead ? (
        <form
          onSubmit={handleAddRep}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
        >
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            Add Assistant Course Rep
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Assistant Reps can post virtual links, tasks, announcements, and answer
            OpenDesk messages, with their name shown on every update.
          </p>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full Name"
              className={INPUT_CLS}
              required
            />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className={INPUT_CLS}
              required
            />
          </div>

          <PasswordInput
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            placeholder="Initial password (min 6 chars, if new account)"
          />

          {errorMsg ? (
            <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
              {errorMsg}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <UserPlus className="h-3.5 w-3.5" />
            )}
            {busy ? "Adding..." : "Add Assistant Rep"}
          </button>
        </form>
      ) : null}

      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Authorized Course Reps ({reps.length})
        </h3>

        {reps.map((r) => (
          <div
            key={r.uid}
            className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  {r.name}
                </span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600 dark:bg-slate-800 dark:text-amber-300">
                  {r.role === "lead_rep" ? "Lead Rep" : "Assistant"}
                </span>
                {!r.active ? (
                  <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                    Inactive
                  </span>
                ) : null}
              </div>
              <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                {r.email}
              </div>
            </div>

            {isLead && r.uid !== currentRep.uid ? (
              <Toggle
                size="sm"
                checked={r.active}
                loading={togglingUid === r.uid}
                onChange={(next) => handleToggleActive(r, next)}
              />
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
