"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Info,
  Loader2,
} from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  generateTimeSlotsForCourt,
  getHourlyRateForSlot,
  formatTime12h,
} from "@/lib/pricing";
import type {
  BlockedSlot,
  Court,
  CourtAvailabilitySlot,
  OperatingHour,
  PricingRule,
} from "@/types/database";

interface SchedulesClientProps {
  initialCourts: Court[];
  initialOperatingHours: OperatingHour[];
  initialPricingRules: PricingRule[];
}

function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatShortDate(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  return d
    .toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    })
    .toUpperCase();
}

export default function SchedulesClient({
  initialCourts,
  initialOperatingHours,
  initialPricingRules,
}: SchedulesClientProps) {
  const router = useRouter();
  const [courts, setCourts] = useState<Court[]>(initialCourts);
  const [operatingHours, setOperatingHours] = useState<OperatingHour[]>(
    initialOperatingHours
  );
  const [pricingRules, setPricingRules] =
    useState<PricingRule[]>(initialPricingRules);

  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);
  const todayStr = useMemo(() => toDateStr(today), [today]);

  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState<Date>(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );

  const [dateReservations, setDateReservations] = useState<
    CourtAvailabilitySlot[]
  >([]);
  const [dateBlockedSlots, setDateBlockedSlots] = useState<BlockedSlot[]>([]);
  const [loading, setLoading] = useState(false);
  const [redirectingSlot, setRedirectingSlot] = useState<string | null>(null);

  const fetchAvailability = useCallback(async (dateStr: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/availability?date=${dateStr}`);
      if (res.ok) {
        const json = await res.json();
        setDateReservations(json.reservations ?? []);
        setDateBlockedSlots(json.blockedSlots ?? []);
      }
    } catch (err) {
      console.error("Failed to fetch schedule:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAvailability(selectedDate);
  }, [selectedDate, fetchAvailability]);

  // Realtime sync
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();

    const channel = supabase
      .channel("public-schedules-updates")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "reservations" },
        () => fetchAvailability(selectedDate)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "blocked_slots" },
        () => fetchAvailability(selectedDate)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "courts" },
        async () => {
          const { data } = await supabase
            .from("courts")
            .select("*")
            .eq("is_active", true)
            .order("display_order");
          if (data) setCourts(data as Court[]);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "operating_hours" },
        async () => {
          const { data } = await supabase
            .from("operating_hours")
            .select("*")
            .order("day_of_week");
          if (data) setOperatingHours(data as OperatingHour[]);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "pricing_rules" },
        async () => {
          const { data } = await supabase
            .from("pricing_rules")
            .select("*")
            .eq("is_active", true);
          if (data) setPricingRules(data as PricingRule[]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [selectedDate, fetchAvailability]);

  const activeCourts = useMemo(
    () => courts.filter((c) => c.is_active).slice(0, 2),
    [courts]
  );

  const courtSlotsMap = useMemo(() => {
    const map = new Map<
      string,
      ReturnType<typeof generateTimeSlotsForCourt>
    >();
    for (const court of activeCourts) {
      map.set(
        court.id,
        generateTimeSlotsForCourt({
          dateStr: selectedDate,
          courtId: court.id,
          operatingHours,
          blockedSlots: dateBlockedSlots,
          reservations: dateReservations,
          durationMinutes: 60,
        })
      );
    }
    return map;
  }, [
    activeCourts,
    selectedDate,
    operatingHours,
    dateBlockedSlots,
    dateReservations,
  ]);

  const timeRows = useMemo(() => {
    const first = activeCourts[0];
    if (!first) return [];
    return courtSlotsMap.get(first.id) ?? [];
  }, [activeCourts, courtSlotsMap]);

  const calendarDays = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{
      dateStr: string;
      dayNum: number;
      isPast: boolean;
      isOpen: boolean;
    } | null> = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);

    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(year, month, d);
      const dateStr = toDateStr(dateObj);
      const isPast = dateStr < todayStr;
      const dow = dateObj.getDay();
      const oh = operatingHours.find((o) => o.day_of_week === dow);
      const isOpen = oh ? oh.is_open : true;
      cells.push({ dateStr, dayNum: d, isPast, isOpen });
    }
    return cells;
  }, [viewMonth, todayStr, operatingHours]);

  function shiftDate(days: number) {
    const d = new Date(`${selectedDate}T00:00:00`);
    d.setDate(d.getDate() + days);
    const nextStr = toDateStr(d);
    if (nextStr >= todayStr) setSelectedDate(nextStr);
  }

  return (
    <section
      data-aos="fade-up"
      className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16"
    >
      <div className="glass-card rounded-3xl p-5 sm:p-8 transition-all duration-300">
        {/* Top Date Controls */}
        <div className="relative flex items-center justify-between gap-3 pb-6 border-b border-stone-100">
          <button
            type="button"
            disabled={selectedDate <= todayStr}
            onClick={() => shiftDate(-1)}
            aria-label="Previous day"
            className="w-11 h-11 rounded-xl border border-stone-200 flex items-center justify-center text-stone-700 hover:bg-stone-50 disabled:opacity-35 disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setCalendarOpen((p) => !p)}
            className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 font-bold text-stone-900 text-base shadow-2xs"
          >
            <CalendarIcon className="w-4 h-4 text-stone-500" />
            <span>
              {selectedDate === todayStr
                ? "Today"
                : new Date(`${selectedDate}T00:00:00`).toLocaleDateString(
                    "en-US",
                    { month: "short", day: "numeric", year: "numeric" }
                  )}
            </span>
            <ChevronDown className="w-4 h-4 text-stone-500" />
          </button>

          <button
            type="button"
            onClick={() => shiftDate(1)}
            aria-label="Next day"
            className="w-11 h-11 rounded-xl border border-stone-200 flex items-center justify-center text-stone-700 hover:bg-stone-50"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          {calendarOpen && (
            <div className="absolute left-1/2 -translate-x-1/2 top-16 z-30 w-[min(20rem,calc(100vw-2.5rem))] bg-white rounded-2xl border border-stone-200 shadow-xl p-4">
              <div className="flex items-center justify-between mb-3">
                <button
                  type="button"
                  onClick={() =>
                    setViewMonth(
                      new Date(
                        viewMonth.getFullYear(),
                        viewMonth.getMonth() - 1,
                        1
                      )
                    )
                  }
                  className="p-1.5 rounded-lg hover:bg-stone-100"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-extrabold text-sm text-[#0F2557]">
                  {viewMonth.toLocaleString("en-US", {
                    month: "long",
                    year: "numeric",
                  })}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setViewMonth(
                      new Date(
                        viewMonth.getFullYear(),
                        viewMonth.getMonth() + 1,
                        1
                      )
                    )
                  }
                  className="p-1.5 rounded-lg hover:bg-stone-100"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-stone-400 mb-1">
                {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
                  <div key={d} className="py-1">
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {calendarDays.map((cell, idx) => {
                  if (!cell) return <div key={`e-${idx}`} />;
                  const disabled = cell.isPast || !cell.isOpen;
                  const isSel = cell.dateStr === selectedDate;
                  return (
                    <button
                      key={cell.dateStr}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setSelectedDate(cell.dateStr);
                        setCalendarOpen(false);
                      }}
                      className={`h-9 rounded-lg text-xs font-bold transition-colors ${
                        isSel
                          ? "bg-[#0F2557] text-white"
                          : disabled
                          ? "text-stone-300 cursor-not-allowed line-through"
                          : "hover:bg-blue-50 text-stone-800"
                      }`}
                    >
                      {cell.dayNum}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Subheader & Legend */}
        <div className="pt-5 pb-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-extrabold tracking-wider text-stone-600 uppercase">
            <span className="grid grid-cols-2 gap-0.5 w-3.5 h-3.5 text-stone-400">
              <span className="bg-current rounded-[1px]" />
              <span className="bg-current rounded-[1px]" />
              <span className="bg-current rounded-[1px]" />
              <span className="bg-current rounded-[1px]" />
            </span>
            COURT AVAILABILITY — {formatShortDate(selectedDate)}
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold text-amber-700">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>Click any open green slot to reserve your court.</span>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-semibold text-stone-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs border-2 border-blue-400 bg-blue-50" />
              Open
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-stone-200" />
              Booked
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-amber-100 border border-amber-300" />
              Pending
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-slate-200" />
              Blocked
            </span>
          </div>
        </div>

        {/* Schedule Grid */}
        {loading && timeRows.length === 0 ? (
          <div className="py-12 text-center text-stone-500 text-sm">
            Loading court schedules...
          </div>
        ) : timeRows.length === 0 ? (
          <div className="py-12 text-center text-stone-500 bg-stone-50 rounded-2xl text-sm">
            No open slots available for this date.
          </div>
        ) : (
          <div className="mt-2">
            <div className="grid grid-cols-12 gap-1.5 sm:gap-2.5 pb-3 border-b border-stone-100 items-center text-center">
              <div className="col-span-4 text-[10px] sm:text-[11px] font-bold tracking-wider text-stone-400 uppercase">
                TIME
              </div>
              {activeCourts.map((court) => (
                <div key={court.id} className="col-span-4">
                  <div className="text-[11px] sm:text-sm font-black text-[#0F2557] uppercase tracking-tight">
                    {court.name}
                  </div>
                  <div className="text-[9px] sm:text-[10px] font-bold tracking-widest text-stone-400 uppercase">
                    {court.is_indoor ? "INDOOR" : "COVERED"}
                  </div>
                </div>
              ))}
            </div>

            <div className="divide-y divide-stone-100">
              {timeRows.map((row) => {
                const shortLabel = `${formatTime12h(row.startTime)
                  .replace(" AM", "")
                  .replace(" PM", "")} – ${formatTime12h(row.endTime)}`;

                return (
                  <div
                    key={row.startTime}
                    className="grid grid-cols-12 gap-1.5 sm:gap-2.5 py-2 items-center"
                  >
                    <div className="col-span-4 text-[11px] sm:text-sm font-semibold text-stone-600 text-center leading-tight">
                      {shortLabel}
                    </div>

                    {activeCourts.map((court) => {
                      const slot = courtSlotsMap
                        .get(court.id)
                        ?.find((s) => s.startTime === row.startTime);

                      if (!slot) {
                        return (
                          <div
                            key={court.id}
                            className="col-span-4 h-11 rounded-xl bg-stone-100"
                          />
                        );
                      }

                      const rate = getHourlyRateForSlot({
                        dateStr: selectedDate,
                        startTime: slot.startTime,
                        courtId: court.id,
                        pricingRules,
                      });

                      if (slot.status === "available") {
                        const slotKey = `${court.id}|${slot.startTime}`;
                        return (
                          <button
                            key={court.id}
                            type="button"
                            onClick={() => {
                              setRedirectingSlot(slotKey);
                              router.push("/#reserve");
                            }}
                            className="col-span-4 h-11 rounded-xl font-extrabold text-xs sm:text-sm bg-blue-50/70 hover:bg-blue-100/80 text-[#1D4ED8] border border-blue-400/70 transition-colors inline-flex items-center justify-center gap-1.5"
                          >
                            {redirectingSlot === slotKey ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              `₱${rate}`
                            )}
                          </button>
                        );
                      }

                      return (
                        <div
                          key={court.id}
                          aria-disabled="true"
                          className={`col-span-4 h-11 rounded-xl flex items-center justify-center text-[11px] font-bold uppercase tracking-wider cursor-not-allowed select-none ${
                            slot.status === "pending"
                              ? "bg-amber-50 text-amber-600 border border-amber-200/80"
                              : slot.status === "booked"
                              ? "bg-stone-100 text-stone-400"
                              : "bg-slate-100 text-slate-400"
                          }`}
                        >
                          {slot.status === "pending"
                            ? "PENDING"
                            : slot.status === "booked"
                            ? "BOOKED"
                            : "BLOCKED"}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
