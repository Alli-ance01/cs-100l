"use client";

import { deleteDoc, doc, setDoc } from "firebase/firestore";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { getFriendlyErrorMessage } from "@/lib/errors";
import { getFirebaseClient } from "@/lib/firebase-client";
import type { Venue } from "@/lib/types";

interface VenueManagerProps {
  venues: Venue[];
}

const INPUT_CLS =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-amber-400";

export function VenueManager({ venues }: VenueManagerProps) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [shortCode, setShortCode] = useState("");
  const [building, setBuilding] = useState("");
  const [landmarkNote, setLandmarkNote] = useState("");
  const [mapsUrl, setMapsUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = getFirebaseClient();
    if (!client || !name.trim() || !shortCode.trim()) return;

    setSaving(true);
    try {
      const id = shortCode.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const fallbackMaps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${name.trim()} University of Ibadan`
      )}`;

      await setDoc(doc(client.db, "venues", id), {
        name: name.trim(),
        shortCode: shortCode.trim(),
        building: building.trim() || "University of Ibadan",
        landmarkNote: landmarkNote.trim() || "Main campus lecture venue.",
        mapsUrl: mapsUrl.trim() || fallbackMaps,
      });

      toast.success(`Saved venue "${shortCode.trim()}"!`);
      setName("");
      setShortCode("");
      setBuilding("");
      setLandmarkNote("");
      setMapsUrl("");
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "Could not save venue."));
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
    const client = getFirebaseClient();
    if (!client) return;
    try {
      await deleteDoc(doc(client.db, "venues", id));
      setConfirmDeleteId(null);
      toast.success("Venue removed.");
    } catch (err) {
      toast.error(getFriendlyErrorMessage(err, "Could not delete venue."));
    }
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSave}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
      >
        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
          Add / Update UI Campus Venue
        </h3>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="text"
            value={shortCode}
            onChange={(e) => setShortCode(e.target.value)}
            placeholder="Short Code (e.g. SLT)"
            className={INPUT_CLS}
            required
          />
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full Venue Name"
            className={`${INPUT_CLS} sm:col-span-2`}
            required
          />
        </div>

        <input
          type="text"
          value={building}
          onChange={(e) => setBuilding(e.target.value)}
          placeholder="Building / Faculty (e.g. Faculty of Science)"
          className={INPUT_CLS}
        />

        <input
          type="text"
          value={landmarkNote}
          onChange={(e) => setLandmarkNote(e.target.value)}
          placeholder="Landmark note for 100L students (e.g. Behind Chemistry block)"
          className={INPUT_CLS}
        />

        <input
          type="url"
          value={mapsUrl}
          onChange={(e) => setMapsUrl(e.target.value)}
          placeholder="Google Maps link (auto-generated if left blank)"
          className={INPUT_CLS}
        />

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 dark:bg-amber-400 dark:text-slate-950"
        >
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Plus className="h-3.5 w-3.5" />
          )}
          {saving ? "Saving..." : "Save Venue"}
        </button>
      </form>

      <div className="space-y-2">
        {venues.map((v) => (
          <div
            key={v.id}
            className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                <span className="mr-2 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs dark:bg-slate-800 dark:text-amber-300">
                  {v.shortCode}
                </span>
                {v.name}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {v.landmarkNote}
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleDelete(v.id)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold ${
                confirmDeleteId === v.id
                  ? "bg-rose-600 text-white"
                  : "text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
              }`}
              aria-label="Delete venue"
            >
              <Trash2 className="h-4 w-4" />
              {confirmDeleteId === v.id ? "Confirm?" : null}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
