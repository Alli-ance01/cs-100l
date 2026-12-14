"use client";

import { deleteDoc, doc, setDoc } from "firebase/firestore";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { getFirebaseClient } from "@/lib/firebase-client";
import type { Venue } from "@/lib/types";

interface VenueManagerProps {
  venues: Venue[];
}

export function VenueManager({ venues }: VenueManagerProps) {
  const [name, setName] = useState("");
  const [shortCode, setShortCode] = useState("");
  const [building, setBuilding] = useState("");
  const [landmarkNote, setLandmarkNote] = useState("");
  const [mapsUrl, setMapsUrl] = useState("");

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = getFirebaseClient();
    if (!client || !name.trim() || !shortCode.trim()) return;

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

    setName("");
    setShortCode("");
    setBuilding("");
    setLandmarkNote("");
    setMapsUrl("");
  };

  const handleDelete = async (id: string) => {
    const client = getFirebaseClient();
    if (!client) return;
    await deleteDoc(doc(client.db, "venues", id));
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSave}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"
      >
        <h3 className="text-sm font-extrabold text-slate-900">
          Add / Update UI Campus Venue
        </h3>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="text"
            value={shortCode}
            onChange={(e) => setShortCode(e.target.value)}
            placeholder="Short Code (e.g. SLT)"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full Venue Name"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
            required
          />
        </div>

        <input
          type="text"
          value={building}
          onChange={(e) => setBuilding(e.target.value)}
          placeholder="Building / Faculty (e.g. Faculty of Science)"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />

        <input
          type="text"
          value={landmarkNote}
          onChange={(e) => setLandmarkNote(e.target.value)}
          placeholder="Landmark note for 100L students (e.g. Behind Chemistry block)"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />

        <input
          type="url"
          value={mapsUrl}
          onChange={(e) => setMapsUrl(e.target.value)}
          placeholder="Google Maps link (auto-generated if left blank)"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />

        <button
          type="submit"
          className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white"
        >
          <Plus className="h-3.5 w-3.5" /> Save Venue
        </button>
      </form>

      <div className="space-y-2">
        {venues.map((v) => (
          <div
            key={v.id}
            className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5"
          >
            <div>
              <div className="text-sm font-bold text-slate-900">
                <span className="mr-2 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
                  {v.shortCode}
                </span>
                {v.name}
              </div>
              <div className="text-xs text-slate-500">{v.landmarkNote}</div>
            </div>

            <button
              type="button"
              onClick={() => handleDelete(v.id)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              aria-label="Delete venue"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
