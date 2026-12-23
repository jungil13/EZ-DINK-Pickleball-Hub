"use client";

import { useState } from "react";
import { Plus, Save, Power, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Court } from "@/types/database";

export default function CourtsManager({
  initialCourts,
}: {
  initialCourts: Court[];
}) {
  const [courts, setCourts] = useState<Court[]>(initialCourts);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [surfaceType, setSurfaceType] = useState("Indoor Cushioned Acrylic");
  const [isIndoor, setIsIndoor] = useState(true);
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [saving, setSaving] = useState(false);

  async function handleAddCourt(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("courts")
      .insert({
        name: name.trim(),
        description: description.trim(),
        surface_type: surfaceType.trim(),
        is_indoor: isIndoor,
        max_players: maxPlayers,
        display_order: courts.length + 1,
        is_active: true,
      })
      .select()
      .single();

    if (!error && data) {
      setCourts((prev) => [...prev, data as Court]);
      setName("");
      setDescription("");
    }
    setSaving(false);
  }

  async function handleUpdateCourt(court: Court) {
    const supabase = createClient();
    await supabase
      .from("courts")
      .update({
        name: court.name,
        description: court.description,
        surface_type: court.surface_type,
        is_indoor: court.is_indoor,
        max_players: court.max_players,
        is_active: court.is_active,
        updated_at: new Date().toISOString(),
      })
      .eq("id", court.id);
  }

  async function toggleActive(court: Court) {
    const updated = { ...court, is_active: !court.is_active };
    setCourts((prev) => prev.map((c) => (c.id === court.id ? updated : c)));
    await handleUpdateCourt(updated);
  }

  async function handleDelete(id: string) {
    const supabase = createClient();
    const { error } = await supabase.from("courts").delete().eq("id", id);
    if (!error) {
      setCourts((prev) => prev.filter((c) => c.id !== id));
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#163020]">
          Court Management
        </h1>
        <p className="text-stone-600 mt-1">
          Add courts, edit details, or activate/deactivate courts in real time.
        </p>
      </div>

      {/* Add Court Form */}
      <form
        onSubmit={handleAddCourt}
        className="bg-white rounded-2xl border border-stone-200 p-6 space-y-4"
      >
        <h2 className="text-lg font-extrabold text-[#163020]">Add New Court</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <input
            type="text"
            required
            placeholder="Court Name (e.g. Court 5)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-4 py-2.5 rounded-xl border border-stone-300 text-sm"
          />
          <input
            type="text"
            placeholder="Surface Type"
            value={surfaceType}
            onChange={(e) => setSurfaceType(e.target.value)}
            className="px-4 py-2.5 rounded-xl border border-stone-300 text-sm"
          />
          <select
            value={isIndoor ? "indoor" : "outdoor"}
            onChange={(e) => setIsIndoor(e.target.value === "indoor")}
            className="px-4 py-2.5 rounded-xl border border-stone-300 text-sm bg-white"
          >
            <option value="indoor">Indoor Court</option>
            <option value="outdoor">Covered Outdoor</option>
          </select>
          <input
            type="number"
            min={2}
            max={12}
            value={maxPlayers}
            onChange={(e) => setMaxPlayers(Number(e.target.value))}
            className="px-4 py-2.5 rounded-xl border border-stone-300 text-sm"
          />
        </div>
        <div className="flex flex-col sm:flex-row gap-4">
          <input
            type="text"
            placeholder="Short court description..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="flex-1 px-4 py-2.5 rounded-xl border border-stone-300 text-sm"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 bg-[#15803D] hover:bg-[#166534] text-white font-bold px-6 py-2.5 rounded-xl text-sm"
          >
            <Plus className="w-4 h-4" />
            Add Court
          </button>
        </div>
      </form>

      {/* Courts List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {courts.map((court) => (
          <div
            key={court.id}
            className="bg-white rounded-2xl border border-stone-200 p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold ${
                  court.is_active
                    ? "bg-green-100 text-[#15803D]"
                    : "bg-stone-200 text-stone-600"
                }`}
              >
                {court.is_active ? "Active" : "Inactive"}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleActive(court)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-200 hover:bg-stone-100 text-xs font-bold"
                >
                  <Power className="w-3.5 h-3.5" />
                  {court.is_active ? "Deactivate" : "Activate"}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(court.id)}
                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                  title="Delete court"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <input
                type="text"
                value={court.name}
                onChange={(e) =>
                  setCourts((prev) =>
                    prev.map((c) =>
                      c.id === court.id ? { ...c, name: e.target.value } : c
                    )
                  )
                }
                className="w-full px-3.5 py-2 rounded-xl border border-stone-300 font-bold text-stone-900"
              />
              <input
                type="text"
                value={court.description}
                onChange={(e) =>
                  setCourts((prev) =>
                    prev.map((c) =>
                      c.id === court.id
                        ? { ...c, description: e.target.value }
                        : c
                    )
                  )
                }
                className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={court.surface_type}
                  onChange={(e) =>
                    setCourts((prev) =>
                      prev.map((c) =>
                        c.id === court.id
                          ? { ...c, surface_type: e.target.value }
                          : c
                      )
                    )
                  }
                  className="px-3.5 py-2 rounded-xl border border-stone-300 text-sm"
                />
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={court.max_players}
                  onChange={(e) =>
                    setCourts((prev) =>
                      prev.map((c) =>
                        c.id === court.id
                          ? { ...c, max_players: Number(e.target.value) }
                          : c
                      )
                    )
                  }
                  className="px-3.5 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleUpdateCourt(court)}
              className="inline-flex items-center gap-1.5 bg-[#163020] hover:bg-[#15803D] text-white text-xs font-bold px-4 py-2 rounded-xl"
            >
              <Save className="w-3.5 h-3.5" />
              Save Changes
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
