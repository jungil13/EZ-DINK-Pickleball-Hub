"use client";

import { useState } from "react";
import { Save, Plus, Trash2, Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { BlockedSlot, Court, OperatingHour } from "@/types/database";

export default function SchedulesManager({
  initialHours,
  initialBlocked,
  courts,
}: {
  initialHours: OperatingHour[];
  initialBlocked: BlockedSlot[];
  courts: Court[];
}) {
  const [hours, setHours] = useState<OperatingHour[]>(initialHours);
  const [blocked, setBlocked] = useState<BlockedSlot[]>(initialBlocked);
  const [savedMsg, setSavedMsg] = useState("");

  // New block state
  const [blockCourtId, setBlockCourtId] = useState<string>("");
  const [blockDate, setBlockDate] = useState("");
  const [blockStart, setBlockStart] = useState("");
  const [blockEnd, setBlockEnd] = useState("");
  const [blockReason, setBlockReason] = useState("Court Maintenance");

  async function saveOperatingHours() {
    const supabase = createClient();
    for (const h of hours) {
      await supabase
        .from("operating_hours")
        .update({
          is_open: h.is_open,
          open_time: h.open_time,
          close_time: h.close_time,
          slot_interval_minutes: h.slot_interval_minutes,
          default_duration_minutes: h.default_duration_minutes,
          updated_at: new Date().toISOString(),
        })
        .eq("id", h.id);
    }
    setSavedMsg("Operating hours saved and synced!");
    setTimeout(() => setSavedMsg(""), 3000);
  }

  async function addBlockedSlot(e: React.FormEvent) {
    e.preventDefault();
    if (!blockDate) return;
    const supabase = createClient();
    const { data, error } = await supabase
      .from("blocked_slots")
      .insert({
        court_id: blockCourtId || null,
        blocked_date: blockDate,
        start_time: blockStart ? `${blockStart}:00` : null,
        end_time: blockEnd ? `${blockEnd}:00` : null,
        reason: blockReason.trim() || "Maintenance",
      })
      .select()
      .single();

    if (!error && data) {
      setBlocked((prev) => [data as BlockedSlot, ...prev]);
      setBlockDate("");
      setBlockStart("");
      setBlockEnd("");
    }
  }

  async function removeBlockedSlot(id: string) {
    const supabase = createClient();
    await supabase.from("blocked_slots").delete().eq("id", id);
    setBlocked((prev) => prev.filter((b) => b.id !== id));
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#163020]">
          Schedules & Maintenance
        </h1>
        <p className="text-stone-600 mt-1">
          Configure weekly operating hours, time intervals, and blocked
          maintenance dates.
        </p>
      </div>

      {/* Operating Hours */}
      <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-[#163020]">
            Weekly Operating Hours
          </h2>
          <button
            type="button"
            onClick={saveOperatingHours}
            className="inline-flex items-center gap-2 bg-[#15803D] hover:bg-[#166534] text-white font-bold px-5 py-2.5 rounded-xl text-sm"
          >
            <Save className="w-4 h-4" />
            Save All Hours
          </button>
        </div>

        {savedMsg && (
          <div className="flex items-center gap-2 text-sm font-bold text-[#15803D] bg-green-50 p-3 rounded-xl">
            <Check className="w-4 h-4" />
            {savedMsg}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-stone-50 text-stone-600 font-bold border-b border-stone-200">
              <tr>
                <th className="px-4 py-3">Day</th>
                <th className="px-4 py-3">Open</th>
                <th className="px-4 py-3">Opening</th>
                <th className="px-4 py-3">Closing</th>
                <th className="px-4 py-3">Interval</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {hours.map((h) => (
                <tr key={h.id}>
                  <td className="px-4 py-3 font-bold">{h.day_name}</td>
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={h.is_open}
                      onChange={(e) =>
                        setHours((prev) =>
                          prev.map((x) =>
                            x.id === h.id
                              ? { ...x, is_open: e.target.checked }
                              : x
                          )
                        )
                      }
                      className="w-4 h-4 accent-[#15803D]"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="time"
                      value={h.open_time.slice(0, 5)}
                      onChange={(e) =>
                        setHours((prev) =>
                          prev.map((x) =>
                            x.id === h.id
                              ? { ...x, open_time: `${e.target.value}:00` }
                              : x
                          )
                        )
                      }
                      className="px-3 py-1.5 rounded-lg border border-stone-300"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="time"
                      value={h.close_time.slice(0, 5)}
                      onChange={(e) =>
                        setHours((prev) =>
                          prev.map((x) =>
                            x.id === h.id
                              ? { ...x, close_time: `${e.target.value}:00` }
                              : x
                          )
                        )
                      }
                      className="px-3 py-1.5 rounded-lg border border-stone-300"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={h.slot_interval_minutes}
                      onChange={(e) =>
                        setHours((prev) =>
                          prev.map((x) =>
                            x.id === h.id
                              ? {
                                  ...x,
                                  slot_interval_minutes: Number(e.target.value),
                                }
                              : x
                          )
                        )
                      }
                      className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white"
                    >
                      <option value={30}>30 mins</option>
                      <option value={60}>60 mins</option>
                      <option value={90}>90 mins</option>
                      <option value={120}>120 mins</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Block Dates / Time Slots */}
      <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-5">
        <h2 className="text-lg font-extrabold text-[#163020]">
          Block Dates or Maintenance Slots
        </h2>
        <form
          onSubmit={addBlockedSlot}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
        >
          <select
            value={blockCourtId}
            onChange={(e) => setBlockCourtId(e.target.value)}
            className="px-3 py-2.5 rounded-xl border border-stone-300 bg-white text-sm"
          >
            <option value="">All Courts</option>
            {courts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            required
            value={blockDate}
            onChange={(e) => setBlockDate(e.target.value)}
            className="px-3 py-2.5 rounded-xl border border-stone-300 text-sm"
          />
          <input
            type="time"
            placeholder="Start (optional)"
            value={blockStart}
            onChange={(e) => setBlockStart(e.target.value)}
            className="px-3 py-2.5 rounded-xl border border-stone-300 text-sm"
          />
          <input
            type="time"
            placeholder="End (optional)"
            value={blockEnd}
            onChange={(e) => setBlockEnd(e.target.value)}
            className="px-3 py-2.5 rounded-xl border border-stone-300 text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 bg-[#163020] hover:bg-[#15803D] text-white font-bold px-4 py-2.5 rounded-xl text-sm"
          >
            <Plus className="w-4 h-4" />
            Block Slot
          </button>
        </form>

        <div className="divide-y divide-stone-100">
          {blocked.map((b) => {
            const courtName =
              courts.find((c) => c.id === b.court_id)?.name || "All Courts";
            return (
              <div
                key={b.id}
                className="py-3 flex items-center justify-between text-sm"
              >
                <div>
                  <span className="font-bold text-stone-900">
                    {b.blocked_date}
                  </span>{" "}
                  • <span className="font-semibold">{courtName}</span> •{" "}
                  <span className="text-stone-600">
                    {b.start_time
                      ? `${b.start_time.slice(0, 5)} - ${b.end_time?.slice(0, 5)}`
                      : "Full Day"}
                  </span>{" "}
                  <span className="text-xs text-stone-500">({b.reason})</span>
                </div>
                <button
                  type="button"
                  onClick={() => removeBlockedSlot(b.id)}
                  className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
