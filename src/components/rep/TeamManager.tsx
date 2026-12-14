"use client";

import { UserPlus } from "lucide-react";
import { useState } from "react";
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
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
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
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not add rep.");
      setName("");
      setEmail("");
      setPassword("");
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to add rep.");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (target: RepProfile) => {
    setErrorMsg("");
    setBusy(true);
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
          active: !target.active,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not update rep.");
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update rep.");
    } finally {
      setBusy(false);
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
            Assistant Reps can post venue changes & cancellations, with their name shown
            on every update.
          </p>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full Name (e.g. Tunde A.)"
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
            <UserPlus className="h-3.5 w-3.5" />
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
              <button
                type="button"
                disabled={busy}
                onClick={() => handleToggleActive(r)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
                  r.active
                    ? "border-rose-200 text-rose-700 hover:bg-rose-50"
                    : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                }`}
              >
                {r.active ? "Deactivate" : "Reactivate"}
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
