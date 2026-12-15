"use client";

import { Loader2, UserPlus } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { Toggle } from "@/components/ui/Toggle";
import { getFriendlyErrorMessage } from "@/lib/errors";
import type { RepProfile } from "@/lib/types";

interface TeamManagerProps {
  currentRep: RepProfile;
  reps: RepProfile[];
  getIdToken: () => Promise<string>;
  onRefresh: () => Promise<void>;
}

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
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
        >
          <h3 className="text-sm font-extrabold text-slate-900">
            Add Assistant Course Rep
          </h3>
          <p className="text-xs text-slate-500">
            Assistant Reps can post virtual links, tasks, announcements, and answer
            OpenDesk messages, with their name shown on every update.
          </p>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full Name"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>

          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Initial password (min 6 chars, if new account)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />

          {errorMsg ? (
            <p className="text-xs font-semibold text-rose-600">{errorMsg}</p>
          ) : null}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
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
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Authorized Course Reps ({reps.length})
        </h3>

        {reps.map((r) => (
          <div
            key={r.uid}
            className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3"
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-900">{r.name}</span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                  {r.role === "lead_rep" ? "Lead Rep" : "Assistant"}
                </span>
                {!r.active ? (
                  <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                    Inactive
                  </span>
                ) : null}
              </div>
              <div className="text-xs text-slate-500">{r.email}</div>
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
