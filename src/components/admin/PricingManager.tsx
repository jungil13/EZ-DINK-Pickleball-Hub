"use client";

import { useState } from "react";
import { Plus, Trash2, Power } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/pricing";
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
                  <td className="px-5 py-4 font-bold">{r.name}</td>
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
                  <td className="px-5 py-4 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => toggleRule(r)}
                      className="p-1.5 rounded-lg border border-stone-200 hover:bg-stone-100"
                    >
                      <Power className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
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
    </div>
  );
}
