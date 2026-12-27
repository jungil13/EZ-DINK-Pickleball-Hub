"use client";

import { useState } from "react";
import { Plus, Trash2, Power, Pencil, X, Save, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency, formatTime12h } from "@/lib/pricing";
import type { Court, PricingRule } from "@/types/database";

export default function PricingManager({
  initialRules,
  courts,
}: {
  initialRules: PricingRule[];
  courts: Court[];
}) {
  const [rules, setRules] = useState<PricingRule[]>(initialRules);
  const [name, setName] = useState("");
  const [ruleType, setRuleType] =
    useState<PricingRule["rule_type"]>("weekday");
  const [courtId, setCourtId] = useState("");
  const [hourlyRate, setHourlyRate] = useState("400");

  // Edit modal state
  const [editingRule, setEditingRule] = useState<PricingRule | null>(null);
  const [editName, setEditName] = useState("");
  const [editType, setEditType] =
    useState<PricingRule["rule_type"]>("weekday");
  const [editCourtId, setEditCourtId] = useState("");
  const [editRate, setEditRate] = useState("");
  const [editStartTime, setEditStartTime] = useState("");
  const [editEndTime, setEditEndTime] = useState("");
  const [editSpecificDate, setEditSpecificDate] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  function openEdit(rule: PricingRule) {
    setEditingRule(rule);
    setEditName(rule.name);
    setEditType(rule.rule_type);
    setEditCourtId(rule.court_id || "");
    setEditRate(String(rule.hourly_rate));
    setEditStartTime(rule.start_time ? rule.start_time.slice(0, 5) : "");
    setEditEndTime(rule.end_time ? rule.end_time.slice(0, 5) : "");
    setEditSpecificDate(rule.specific_date || "");
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingRule || !editName.trim()) return;
    setSavingEdit(true);

    const updates = {
      name: editName.trim(),
      rule_type: editType,
      court_id: editCourtId || null,
      hourly_rate: Number(editRate),
      start_time:
        editType === "peak" && editStartTime ? `${editStartTime}:00` : null,
      end_time:
        editType === "peak" && editEndTime
          ? editEndTime === "00:00"
            ? "24:00:00"
            : `${editEndTime}:00`
          : null,
      specific_date:
        editType === "special" && editSpecificDate ? editSpecificDate : null,
      updated_at: new Date().toISOString(),
    };

    const supabase = createClient();
    const { data, error } = await supabase
      .from("pricing_rules")
      .update(updates)
      .eq("id", editingRule.id)
      .select()
      .single();

    setSavingEdit(false);
    if (!error && data) {
      setRules((prev) =>
        prev.map((r) => (r.id === editingRule.id ? (data as PricingRule) : r))
      );
      setEditingRule(null);
    }
  }

  async function addRule(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const supabase = createClient();
    const { data, error } = await supabase
      .from("pricing_rules")
      .insert({
        name: name.trim(),
        rule_type: ruleType,
        court_id: courtId || null,
        hourly_rate: Number(hourlyRate),
        is_active: true,
      })
      .select()
      .single();

    if (!error && data) {
      setRules((prev) => [...prev, data as PricingRule]);
      setName("");
    }
  }

  async function toggleRule(rule: PricingRule) {
    const supabase = createClient();
    const next = !rule.is_active;
    await supabase
      .from("pricing_rules")
      .update({ is_active: next })
      .eq("id", rule.id);
    setRules((prev) =>
      prev.map((r) => (r.id === rule.id ? { ...r, is_active: next } : r))
    );
  }

  async function deleteRule(id: string) {
    const supabase = createClient();
    await supabase.from("pricing_rules").delete().eq("id", id);
    setRules((prev) => prev.filter((r) => r.id !== id));
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#163020]">
          Pricing Management
        </h1>
        <p className="text-stone-600 mt-1">
          Set weekday, weekend, peak, or special hourly court rates. Changes
          reflect immediately on the booking page.
        </p>
      </div>

      <form
        onSubmit={addRule}
        className="bg-white rounded-2xl border border-stone-200 p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
      >
        <input
          type="text"
          required
          placeholder="Rule Name (e.g. Prime Evening)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
        />
        <select
          value={ruleType}
          onChange={(e) =>
            setRuleType(e.target.value as PricingRule["rule_type"])
          }
          className="px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm"
        >
          <option value="weekday">Weekday</option>
          <option value="weekend">Weekend</option>
          <option value="peak">Peak Hours</option>
          <option value="special">Special Date</option>
        </select>
        <select
          value={courtId}
          onChange={(e) => setCourtId(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm"
        >
          <option value="">All Courts</option>
          {courts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <input
          type="number"
          min={0}
          step="10"
          required
          placeholder="Hourly Rate (₱)"
          value={hourlyRate}
          onChange={(e) => setHourlyRate(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 bg-[#15803D] hover:bg-[#166534] text-white font-bold px-4 py-2.5 rounded-xl text-sm"
        >
          <Plus className="w-4 h-4" />
          Add Rate
        </button>
      </form>

      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-stone-50 text-stone-600 font-bold border-b border-stone-200">
            <tr>
              <th className="px-5 py-3.5">Rule Name</th>
              <th className="px-5 py-3.5">Type</th>
              <th className="px-5 py-3.5">Court</th>
              <th className="px-5 py-3.5">Hourly Rate</th>
              <th className="px-5 py-3.5">Status</th>
              <th className="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rules.map((r) => {
              const courtName =
                courts.find((c) => c.id === r.court_id)?.name || "All Courts";
              return (
                <tr key={r.id}>
                  <td className="px-5 py-4 font-bold">
                    <div>{r.name}</div>
                    {r.rule_type === "peak" && r.start_time && r.end_time && (
                      <div className="text-xs font-normal text-stone-500 mt-0.5">
                        {formatTime12h(r.start_time)} –{" "}
                        {formatTime12h(r.end_time)}
                      </div>
                    )}
                    {r.rule_type === "special" && r.specific_date && (
                      <div className="text-xs font-normal text-stone-500 mt-0.5">
                        Date: {r.specific_date}
                      </div>
                    )}
                  </td>
                  <td className="px-5 py-4 uppercase text-xs font-bold">
                    {r.rule_type}
                  </td>
                  <td className="px-5 py-4">{courtName}</td>
                  <td className="px-5 py-4 font-extrabold text-[#15803D]">
                    {formatCurrency(r.hourly_rate)}/hr
                  </td>
                  <td className="px-5 py-4">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        r.is_active
                          ? "bg-green-100 text-[#15803D]"
                          : "bg-stone-200 text-stone-600"
                      }`}
                    >
                      {r.is_active ? "Active" : "Disabled"}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      title="Edit Rule"
                      onClick={() => openEdit(r)}
                      className="p-1.5 rounded-lg border border-stone-200 hover:bg-blue-50 text-[#1D4ED8]"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      title={r.is_active ? "Disable Rule" : "Enable Rule"}
                      onClick={() => toggleRule(r)}
                      className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-100"
                    >
                      <Power className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      title="Delete Rule"
                      onClick={() => deleteRule(r.id)}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Edit Pricing Rule Modal */}
      {editingRule && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Pricing Rule"
          onClick={() => !savingEdit && setEditingRule(null)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={saveEdit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-4">
              <h2 className="text-xl font-extrabold text-[#163020]">
                Edit Pricing Rule
              </h2>
              <button
                type="button"
                onClick={() => setEditingRule(null)}
                className="p-1.5 rounded-xl hover:bg-stone-100 text-stone-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-stone-600 mb-1">
                  Rule Name
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-600 mb-1">
                    Type
                  </label>
                  <select
                    value={editType}
                    onChange={(e) =>
                      setEditType(e.target.value as PricingRule["rule_type"])
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm"
                  >
                    <option value="weekday">Weekday</option>
                    <option value="weekend">Weekend</option>
                    <option value="peak">Peak Hours</option>
                    <option value="special">Special Date</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-600 mb-1">
                    Court
                  </label>
                  <select
                    value={editCourtId}
                    onChange={(e) => setEditCourtId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-sm"
                  >
                    <option value="">All Courts</option>
                    {courts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-600 mb-1">
                  Hourly Rate (₱)
                </label>
                <input
                  type="number"
                  min={0}
                  step="10"
                  required
                  value={editRate}
                  onChange={(e) => setEditRate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                />
              </div>

              {editType === "peak" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-600 mb-1">
                      Start Time
                    </label>
                    <input
                      type="time"
                      value={editStartTime}
                      onChange={(e) => setEditStartTime(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-600 mb-1">
                      End Time
                    </label>
                    <input
                      type="time"
                      value={editEndTime}
                      onChange={(e) => setEditEndTime(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                    />
                  </div>
                </div>
              )}

              {editType === "special" && (
                <div>
                  <label className="block text-xs font-bold text-stone-600 mb-1">
                    Specific Date
                  </label>
                  <input
                    type="date"
                    value={editSpecificDate}
                    onChange={(e) => setEditSpecificDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                  />
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-stone-200 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingRule(null)}
                className="px-4 py-2.5 rounded-xl border border-stone-300 hover:bg-stone-50 text-sm font-bold text-stone-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex items-center gap-2 bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white font-bold px-5 py-2.5 rounded-xl text-sm"
              >
                {savingEdit ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
