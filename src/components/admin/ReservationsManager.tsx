"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import {
  Search,
  Eye,
  CheckCircle2,
  XCircle,
  Ban,
  CalendarClock,
  X,
  AlertTriangle,
  Loader2,
  FileSpreadsheet,
  Trash2,
  CalendarDays,
  List,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  formatTime12h,
  formatCurrency,
  minutesToTime,
  timeToMinutes,
} from "@/lib/pricing";
import type {
  BlockedSlot,
  Court,
  OperatingHour,
  Reservation,
} from "@/types/database";

function formatDisplayRef(code: string): string {
  return code.replace(/-\d+$/, "");
}

export default function ReservationsManager({
  initialReservations,
  courts,
  initialOperatingHours = [],
  initialBlockedSlots = [],
}: {
  initialReservations: Reservation[];
  courts: Court[];
  initialOperatingHours?: OperatingHour[];
  initialBlockedSlots?: BlockedSlot[];
}) {
  const [reservations, setReservations] =
    useState<Reservation[]>(initialReservations);
  const [operatingHours, setOperatingHours] = useState<OperatingHour[]>(
    initialOperatingHours
  );
  const [blockedSlots, setBlockedSlots] =
    useState<BlockedSlot[]>(initialBlockedSlots);
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [viewMode, setViewMode] = useState<"table" | "calendar">("table");
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selectedDayStr, setSelectedDayStr] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(d.getDate()).padStart(2, "0")}`;
  });

  const [selected, setSelected] = useState<Reservation | null>(null);
  const [receiptUrl, setReceiptUrl] = useState<string>("");
  const [loadingReceipt, setLoadingReceipt] = useState(false);

  const [actionNotes, setActionNotes] = useState("");
  const [rescheduleMode, setRescheduleMode] = useState(false);
  const [newDate, setNewDate] = useState("");
  const [newStartTime, setNewStartTime] = useState("");
  const [newEndTime, setNewEndTime] = useState("");
  const [newCourtId, setNewCourtId] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [trashConfirmTarget, setTrashConfirmTarget] =
    useState<Reservation | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
    undoReservation?: Reservation;
  } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const fetchLatestReservations = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/reservations", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.reservations)) {
          setReservations(json.reservations as Reservation[]);
        }
      }
    } catch (err) {
      console.error("Failed to refresh reservations:", err);
    }
  }, []);

  // Live Realtime updates + polling fallback when new reservations or payments arrive
  useEffect(() => {
    const pollTimer = setInterval(() => {
      fetchLatestReservations();
    }, 10000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        fetchLatestReservations();
      }
    };
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    if (!isSupabaseConfigured()) {
      return () => {
        clearInterval(pollTimer);
        window.removeEventListener("focus", handleVisibilityOrFocus);
        document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      };
    }

    const supabase = createClient();

    const channel = supabase
      .channel("admin-reservations-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "reservations" },
        () => {
          fetchLatestReservations();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payments" },
        () => {
          fetchLatestReservations();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "blocked_slots" },
        async () => {
          const { data } = await supabase
            .from("blocked_slots")
            .select("*")
            .order("blocked_date", { ascending: false });
          if (data) setBlockedSlots(data as BlockedSlot[]);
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
      .subscribe();

    return () => {
      clearInterval(pollTimer);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      supabase.removeChannel(channel);
    };
  }, [fetchLatestReservations]);

  const filtered = useMemo(() => {
    return reservations.filter((r) => {
      if (dateFilter && r.reservation_date !== dateFilter) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const match =
          r.reference_code.toLowerCase().includes(q) ||
          r.customer_name.toLowerCase().includes(q) ||
          r.customer_email.toLowerCase().includes(q) ||
          r.customer_mobile.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [reservations, search, dateFilter, statusFilter]);

  const groupedFiltered = useMemo(() => {
    const groups = new Map<string, Reservation[]>();
    for (const r of filtered) {
      const baseRef = formatDisplayRef(r.reference_code);
      const list = groups.get(baseRef);
      if (list) {
        list.push(r);
      } else {
        groups.set(baseRef, [r]);
      }
    }
    return Array.from(groups.entries()).map(([baseRef, items]) => {
      const sorted = [...items].sort((a, b) =>
        a.start_time.localeCompare(b.start_time)
      );
      const primary = sorted[0];
      const combinedTotal = sorted.reduce(
        (sum, item) => sum + Number(item.total_amount || 0),
        0
      );
      const courtNames = [
        ...new Set(sorted.map((item) => item.courts?.name || "Court")),
      ].join(", ");
      return {
        baseRef,
        primary,
        items: sorted,
        combinedTotal,
        courtNames,
      };
    });
  }, [filtered]);

  const selectedGroup = useMemo(() => {
    if (!selected) return [];
    const baseRef = formatDisplayRef(selected.reference_code);
    return reservations
      .filter((r) => formatDisplayRef(r.reference_code) === baseRef)
      .sort((a, b) => a.start_time.localeCompare(b.start_time));
  }, [selected, reservations]);

  const todayStr = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(d.getDate()).padStart(2, "0")}`;
  }, []);

  const reservationsByDate = useMemo(() => {
    const map = new Map<string, Reservation[]>();
    for (const r of filtered) {
      const existing = map.get(r.reservation_date);
      if (existing) {
        existing.push(r);
      } else {
        map.set(r.reservation_date, [r]);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.start_time.localeCompare(b.start_time));
    }
    return map;
  }, [filtered]);

  const calendarCells = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ dateStr: string; dayNum: number } | null> = [];
    for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(
        day
      ).padStart(2, "0")}`;
      cells.push({ dateStr, dayNum: day });
    }
    return cells;
  }, [calendarMonth]);

  const selectedDayReservations = useMemo(
    () => reservationsByDate.get(selectedDayStr) ?? [],
    [reservationsByDate, selectedDayStr]
  );

  async function openDetails(r: Reservation) {
    setSelected(r);
    setActionNotes(r.admin_notes || "");
    setRescheduleMode(false);
    setNewDate(r.reservation_date);
    setNewStartTime(r.start_time.slice(0, 5));
    setNewEndTime(r.end_time.slice(0, 5));
    setNewCourtId(r.court_id);
    setFeedback("");
    setReceiptUrl("");

    const path = r.payments?.[0]?.receipt_storage_path;
    if (path) {
      setLoadingReceipt(true);
      try {
        const res = await fetch(
          `/api/admin/receipt-url?path=${encodeURIComponent(path)}`
        );
        if (res.ok) {
          const json = await res.json();
          setReceiptUrl(json.url);
        }
      } finally {
        setLoadingReceipt(false);
      }
    }
  }

  async function runAction(
    action:
      | "confirm_payment"
      | "reject_payment"
      | "cancel"
      | "reschedule"
      | "move_to_trash",
    targetReservation?: Reservation
  ) {
    const target = targetReservation || selected;
    if (!target) return;
    setBusyAction(action);
    setFeedback("");

    try {
      const res = await fetch("/api/admin/reservations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationId: target.id,
          action,
          adminNotes: targetReservation ? target.admin_notes : actionNotes,
          ...(action === "reschedule"
            ? { newDate, newStartTime, newEndTime, newCourtId }
            : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback(json.error || "Action failed.");
        if (targetReservation) {
          setToast({
            message: json.error || "Failed to move booking to Trash.",
            type: "error",
          });
        }
      } else if (action === "move_to_trash") {
        const baseRef = formatDisplayRef(target.reference_code);
        setReservations((prev) =>
          prev.filter((item) => formatDisplayRef(item.reference_code) !== baseRef)
        );
        if (selected && formatDisplayRef(selected.reference_code) === baseRef) {
          setSelected(null);
        }
        setToast({
          message: `Booking ${baseRef} moved to Trash.`,
          type: "success",
          undoReservation: target,
        });
      } else {
        const baseRef = formatDisplayRef(target.reference_code);
        setReservations((prev) =>
          prev.map((item) => {
            const isSameGroup =
              formatDisplayRef(item.reference_code) === baseRef;
            if (action === "reschedule") {
              if (item.id !== target.id) return item;
              return {
                ...item,
                reservation_date: newDate,
                start_time: `${newStartTime}:00`,
                end_time: `${newEndTime}:00`,
                court_id: newCourtId,
                admin_notes: actionNotes,
              };
            }
            if (!isSameGroup) return item;
            if (action === "confirm_payment")
              return { ...item, status: "confirmed", admin_notes: actionNotes };
            if (action === "reject_payment")
              return { ...item, status: "rejected", admin_notes: actionNotes };
            if (action === "cancel")
              return { ...item, status: "cancelled", admin_notes: actionNotes };
            return item;
          })
        );
        setSelected(null);
      }
    } catch {
      setFeedback("Network error.");
    } finally {
      setBusyAction(null);
    }
  }

  function exportToExcel() {
    const sanitizeCsvCell = (val: string | number | null | undefined) => {
      const str = String(val ?? "");
      // Prevent Excel formula injection
      const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };

    const headers = [
      "Reference Code",
      "Status",
      "Date",
      "Start Time",
      "End Time",
      "Duration (mins)",
      "Court",
      "Customer Name",
      "Mobile Number",
      "Email Address",
      "Total Amount (PHP)",
      "Payment Verification",
      "Admin Notes",
      "Created At",
    ];

    const rows = filtered.map((r) => [
      formatDisplayRef(r.reference_code),
      r.status.replace("_", " ").toUpperCase(),
      r.reservation_date,
      formatTime12h(r.start_time),
      formatTime12h(r.end_time),
      r.duration_minutes,
      r.courts?.name || "Court",
      r.customer_name,
      r.customer_mobile,
      r.customer_email,
      Number(r.total_amount).toFixed(2),
      r.payments?.[0]?.verification_status || "pending",
      r.admin_notes || "",
      new Date(r.created_at).toLocaleString(),
    ]);

    const csvContent =
      "\uFEFF" +
      [headers, ...rows]
        .map((row) => row.map(sanitizeCsvCell).join(","))
        .join("\r\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const dateSuffix = dateFilter || new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `ez-dink-reservations-${dateSuffix}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F2557]">
              Reservation Management
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Live
            </span>
          </div>
          <p className="text-stone-600 mt-1">
            Verify payment screenshots, confirm or reject bookings, and manage
            schedules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* View Toggle */}
          <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1 shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors ${
                viewMode === "table"
                  ? "bg-[#0F2557] text-white"
                  : "text-stone-600 hover:bg-stone-100"
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode("calendar")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors ${
                viewMode === "calendar"
                  ? "bg-[#0F2557] text-white"
                  : "text-stone-600 hover:bg-stone-100"
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Calendar
            </button>
          </div>

          <button
            type="button"
            onClick={exportToExcel}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-2 bg-[#0F2557] hover:bg-[#1D4ED8] disabled:bg-stone-300 text-white font-bold text-sm px-5 py-3 rounded-xl shadow-xs transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export Excel ({filtered.length})
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-3.5" />
          <input
            type="text"
            placeholder="Search reference, name, email, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:ring-2 focus:ring-[#15803D]"
          />
        </div>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm outline-none"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm bg-white outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="pending_verification">Pending Verification</option>
          <option value="confirmed">Confirmed</option>
          <option value="rejected">Rejected</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {viewMode === "table" ? (
        /* Table View */
        <div className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
            <thead className="bg-stone-50 text-stone-600 font-bold border-b border-stone-200">
              <tr>
                <th className="px-5 py-3.5">Reference</th>
                <th className="px-5 py-3.5">Customer</th>
                <th className="px-5 py-3.5">Court & Date</th>
                <th className="px-5 py-3.5">Time</th>
                <th className="px-5 py-3.5">Total</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {groupedFiltered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-stone-500"
                  >
                    No matching reservations found.
                  </td>
                </tr>
              ) : (
                groupedFiltered.map((group) => {
                  const r = group.primary;
                  const payment = r.payments?.[0];
                  const hasFlags =
                    payment?.is_duplicate_reference ||
                    payment?.is_amount_mismatch;
                  return (
                    <tr key={group.baseRef} className="hover:bg-stone-50">
                      <td className="px-5 py-4 font-bold text-[#163020]">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span>{group.baseRef}</span>
                          {group.items.length > 1 && (
                            <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#1D4ED8] text-[10px] font-extrabold">
                              {group.items.length} slots
                            </span>
                          )}
                          {hasFlags && (
                            <span
                              title="OCR Flag"
                              className="inline-flex items-center text-amber-600"
                            >
                              <AlertTriangle className="w-4 h-4" />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <div className="font-semibold text-stone-900">
                          {r.customer_name}
                        </div>
                        <div className="text-xs text-stone-500">
                          {r.customer_email} • {r.customer_mobile}
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <div className="font-semibold">{group.courtNames}</div>
                        <div className="text-xs text-stone-500">
                          {r.reservation_date}
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <div className="space-y-0.5">
                          {group.items.map((slot) => (
                            <div
                              key={slot.id}
                              className="text-xs sm:text-sm whitespace-nowrap"
                            >
                              {group.items.length > 1 && (
                                <span className="font-bold text-[#0F2557]">
                                  {slot.courts?.name || "Court"}:{" "}
                                </span>
                              )}
                              {formatTime12h(slot.start_time)} –{" "}
                              {formatTime12h(slot.end_time)}
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="px-5 py-4 font-bold">
                        {formatCurrency(group.combinedTotal)}
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-xs font-bold ${
                            r.status === "confirmed"
                              ? "bg-green-100 text-[#15803D]"
                              : r.status === "pending_verification"
                              ? "bg-amber-100 text-amber-800"
                              : r.status === "rejected"
                              ? "bg-red-100 text-red-700"
                              : "bg-stone-200 text-stone-700"
                          }`}
                        >
                          {r.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openDetails(r)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-[#15803D] hover:text-white font-semibold text-xs transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Review
                          </button>
                          <button
                            type="button"
                            title="Move to Trash"
                            disabled={Boolean(busyAction)}
                            onClick={() => setTrashConfirmTarget(r)}
                            className="p-1.5 rounded-lg bg-stone-100 hover:bg-red-100 text-stone-500 hover:text-red-600 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      ) : (
        /* Calendar View */
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-stone-200 shadow-xs p-4 sm:p-6">
            {/* Month Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setCalendarMonth(
                      (prev) =>
                        new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                    )
                  }
                  aria-label="Previous month"
                  className="p-2 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-700"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <h2 className="text-lg sm:text-xl font-extrabold text-[#0F2557] min-w-[170px] text-center">
                  {calendarMonth.toLocaleString("en-US", {
                    month: "long",
                    year: "numeric",
                  })}
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setCalendarMonth(
                      (prev) =>
                        new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                    )
                  }
                  aria-label="Next month"
                  className="p-2 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-700"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    setCalendarMonth(
                      new Date(now.getFullYear(), now.getMonth(), 1)
                    );
                    setSelectedDayStr(todayStr);
                  }}
                  className="ml-1 px-3 py-1.5 rounded-xl border border-stone-200 hover:bg-stone-50 text-xs font-bold text-[#0F2557]"
                >
                  Today
                </button>
              </div>

              {/* Status Legend */}
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-stone-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  Pending
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#15803D]" />
                  Confirmed
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
                  Rejected
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-stone-400" />
                  Cancelled
                </span>
              </div>
            </div>

            {/* Day-of-Week Headers */}
            <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-extrabold uppercase tracking-wider text-stone-400 pb-2">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            {/* Calendar Grid */}
            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((cell, idx) => {
                if (!cell) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="min-h-[92px] sm:min-h-[115px] rounded-xl bg-stone-50/60"
                    />
                  );
                }

                const dayList = reservationsByDate.get(cell.dateStr) ?? [];
                const isToday = cell.dateStr === todayStr;
                const isSelected = cell.dateStr === selectedDayStr;

                return (
                  <div
                    key={cell.dateStr}
                    onClick={() => setSelectedDayStr(cell.dateStr)}
                    className={`min-h-[92px] sm:min-h-[115px] rounded-xl border p-1.5 sm:p-2 cursor-pointer transition-colors flex flex-col ${
                      isSelected
                        ? "border-[#1D4ED8] bg-blue-50/40 ring-1 ring-[#1D4ED8]"
                        : isToday
                        ? "border-blue-300 bg-blue-50/20 hover:bg-stone-50"
                        : "border-stone-200 bg-white hover:bg-stone-50"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span
                        className={`text-xs font-extrabold w-6 h-6 rounded-full flex items-center justify-center ${
                          isToday
                            ? "bg-[#0F2557] text-white"
                            : "text-stone-700"
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                      {dayList.length > 0 && (
                        <span className="text-[10px] font-bold text-stone-400">
                          {dayList.length}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1 flex-1 overflow-hidden">
                      {dayList.slice(0, 3).map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDayStr(cell.dateStr);
                            void openDetails(r);
                          }}
                          className={`w-full text-left px-1.5 py-0.5 rounded-md text-[10px] sm:text-[11px] font-bold truncate transition-opacity hover:opacity-85 ${
                            r.status === "confirmed"
                              ? "bg-green-100 text-[#15803D]"
                              : r.status === "pending_verification"
                              ? "bg-amber-100 text-amber-800"
                              : r.status === "rejected"
                              ? "bg-red-100 text-red-700"
                              : "bg-stone-200 text-stone-600"
                          }`}
                          title={`${formatTime12h(r.start_time)} • ${r.courts?.name || "Court"} • ${r.customer_name}`}
                        >
                          {formatTime12h(r.start_time).replace(":00 ", "")}{" "}
                          {r.customer_name.split(" ")[0]}
                        </button>
                      ))}
                      {dayList.length > 3 && (
                        <span className="block text-[10px] font-extrabold text-[#1D4ED8] px-1">
                          +{dayList.length - 3} more
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Day Bookings - Time x Courts Grid (matches customer view) */}
          <div className="bg-white rounded-2xl border border-stone-200 shadow-xs p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-100">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-[#0F2557]">
                  Bookings for{" "}
                  {new Date(`${selectedDayStr}T00:00:00`).toLocaleDateString(
                    "en-US",
                    {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    }
                  )}
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Click any booked slot to review payment or manage the
                  reservation.
                </p>
              </div>
              <span className="text-xs font-bold text-stone-500">
                {selectedDayReservations.length}{" "}
                {selectedDayReservations.length === 1 ? "slot" : "slots"} booked
              </span>
            </div>

            {(() => {
              const dayObj = new Date(`${selectedDayStr}T00:00:00`);
              const dow = dayObj.getDay();
              const dayConfig = operatingHours.find(
                (oh) => oh.day_of_week === dow
              );

              if (dayConfig && !dayConfig.is_open) {
                return (
                  <div className="mt-4 py-10 text-center text-stone-500 bg-stone-50 rounded-2xl text-sm font-semibold">
                    Closed on this day according to Operating Hours.
                  </div>
                );
              }

              const isExtendedDay = dow === 0 || dow === 5 || dow === 6;
              const openMin = dayConfig
                ? timeToMinutes(dayConfig.open_time)
                : 6 * 60;
              let closeMin = dayConfig
                ? timeToMinutes(dayConfig.close_time)
                : (isExtendedDay ? 24 : 22) * 60;
              if (closeMin <= openMin) {
                closeMin += 24 * 60;
              }
              const interval = dayConfig?.slot_interval_minutes || 60;
              const duration = dayConfig?.default_duration_minutes || 60;

              const activeCourts = courts
                .filter((c) => c.is_active)
                .slice(0, 2);

              const dayBlocks = blockedSlots.filter(
                (b) => b.blocked_date === selectedDayStr
              );
              const now = new Date();
              const isPastDate = selectedDayStr < todayStr;
              const isSelectedToday = selectedDayStr === todayStr;
              const currentMinutes = now.getHours() * 60 + now.getMinutes();

              const timeRows: Array<{
                startMin: number;
                endMin: number;
                startTime: string;
                endTime: string;
                shortLabel: string;
              }> = [];
              for (
                let start = openMin;
                start + duration <= closeMin;
                start += interval
              ) {
                const end = start + duration;
                const startTime = minutesToTime(start);
                const endTime = minutesToTime(end);
                const shortLabel = `${formatTime12h(startTime)
                  .replace(" AM", "")
                  .replace(" PM", "")} – ${formatTime12h(endTime)}`;
                timeRows.push({
                  startMin: start,
                  endMin: end,
                  startTime,
                  endTime,
                  shortLabel,
                });
              }

              return (
                <div className="mt-4">
                  {/* Column Headers */}
                  <div className="grid grid-cols-12 gap-2 sm:gap-3 pb-3 border-b border-stone-100 items-center text-center">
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

                  {/* Time Rows */}
                  <div className="divide-y divide-stone-100">
                    {timeRows.map((row) => (
                      <div
                        key={row.startTime}
                        className="grid grid-cols-12 gap-2 sm:gap-3 py-2 items-center"
                      >
                        <div className="col-span-4 text-[11px] sm:text-sm font-semibold text-stone-600 text-center leading-tight">
                          {row.shortLabel}
                        </div>

                        {activeCourts.map((court) => {
                          const match = selectedDayReservations.find((r) => {
                            if (r.court_id !== court.id) return false;
                            const rStart = timeToMinutes(r.start_time);
                            let rEnd = timeToMinutes(r.end_time);
                            if (rEnd <= rStart) rEnd += 24 * 60;
                            return rStart < row.endMin && rEnd > row.startMin;
                          });

                          if (match) {
                            const statusStyles =
                              match.status === "confirmed"
                                ? "bg-green-100 hover:bg-green-200/80 text-[#15803D] border-green-300"
                                : match.status === "pending_verification"
                                ? "bg-amber-100 hover:bg-amber-200/80 text-amber-800 border-amber-300"
                                : match.status === "rejected"
                                ? "bg-red-100 hover:bg-red-200/80 text-red-700 border-red-300"
                                : "bg-stone-200 hover:bg-stone-300 text-stone-700 border-stone-300";

                            return (
                              <button
                                key={court.id}
                                type="button"
                                onClick={() => void openDetails(match)}
                                title={`${formatDisplayRef(match.reference_code)} • ${match.customer_name} (${match.status.replace("_", " ")})`}
                                className={`col-span-4 h-12 px-2 rounded-xl border text-center transition-colors flex flex-col items-center justify-center leading-tight ${statusStyles}`}
                              >
                                <span className="text-[11px] sm:text-xs font-extrabold truncate max-w-full">
                                  {match.customer_name.split(" ")[0]} •{" "}
                                  {formatDisplayRef(match.reference_code)}
                                </span>
                                <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider opacity-85">
                                  {match.status === "pending_verification"
                                    ? "Pending"
                                    : match.status}
                                </span>
                              </button>
                            );
                          }

                          const blocked = dayBlocks.find((b) => {
                            if (b.court_id !== null && b.court_id !== court.id)
                              return false;
                            if (!b.start_time || !b.end_time) return true;
                            const bStart = timeToMinutes(b.start_time);
                            let bEnd = timeToMinutes(b.end_time);
                            if (bEnd <= bStart) bEnd += 24 * 60;
                            return bStart < row.endMin && bEnd > row.startMin;
                          });

                          if (blocked) {
                            return (
                              <div
                                key={court.id}
                                title={blocked.reason || "Blocked"}
                                className="col-span-4 h-12 px-2 rounded-xl bg-slate-200/80 border border-slate-300 flex flex-col items-center justify-center text-slate-600 leading-tight"
                              >
                                <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider">
                                  BLOCKED
                                </span>
                                {blocked.reason && (
                                  <span className="text-[9px] font-semibold truncate max-w-full opacity-80">
                                    {blocked.reason}
                                  </span>
                                )}
                              </div>
                            );
                          }

                          if (
                            isPastDate ||
                            (isSelectedToday &&
                              row.startMin <= currentMinutes + 15)
                          ) {
                            return (
                              <div
                                key={court.id}
                                title="Past time"
                                className="col-span-4 h-12 px-2 rounded-xl bg-slate-100 border border-slate-200 flex flex-col items-center justify-center text-slate-400 leading-tight"
                              >
                                <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider">
                                  BLOCKED
                                </span>
                              </div>
                            );
                          }

                          return (
                            <div
                              key={court.id}
                              className="col-span-4 h-12 rounded-xl bg-stone-50 border border-stone-200/70 flex items-center justify-center text-[11px] font-semibold text-stone-400"
                            >
                              Open
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Review Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-200 pb-4 mb-6">
              <div>
                <span className="text-xs font-bold uppercase text-stone-500">
                  Booking Review
                </span>
                <h2 className="text-2xl font-extrabold text-[#163020]">
                  {formatDisplayRef(selected.reference_code)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-2 rounded-xl hover:bg-stone-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Details */}
              <div className="space-y-3 text-sm">
                <p>
                  <span className="text-stone-500">Customer:</span>{" "}
                  <strong className="text-stone-900">
                    {selected.customer_name}
                  </strong>
                </p>
                <p>
                  <span className="text-stone-500">Mobile:</span>{" "}
                  <strong>{selected.customer_mobile}</strong>
                </p>
                <p>
                  <span className="text-stone-500">Email:</span>{" "}
                  <strong>{selected.customer_email}</strong>
                </p>
                <p>
                  <span className="text-stone-500">Players:</span>{" "}
                  <strong>{selected.number_of_players}</strong>
                </p>
                <p>
                  <span className="text-stone-500">Date:</span>{" "}
                  <strong>{selected.reservation_date}</strong>
                </p>
                {selectedGroup.length > 1 ? (
                  <div>
                    <span className="text-stone-500 block mb-1">
                      Booked Courts &amp; Time Slots ({selectedGroup.length}):
                    </span>
                    <div className="space-y-1.5">
                      {selectedGroup.map((slot) => (
                        <div
                          key={slot.id}
                          className="flex items-center justify-between px-3 py-2 rounded-xl bg-stone-50 border border-stone-200 text-xs font-semibold"
                        >
                          <span>
                            <strong className="text-[#0F2557]">
                              {slot.courts?.name || "Court"}
                            </strong>{" "}
                            • {formatTime12h(slot.start_time)} –{" "}
                            {formatTime12h(slot.end_time)}
                          </span>
                          <span className="font-bold text-stone-700">
                            {formatCurrency(slot.total_amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    <p>
                      <span className="text-stone-500">Court:</span>{" "}
                      <strong>{selected.courts?.name}</strong>
                    </p>
                    <p>
                      <span className="text-stone-500">Time:</span>{" "}
                      <strong>
                        {formatTime12h(selected.start_time)} –{" "}
                        {formatTime12h(selected.end_time)}
                      </strong>
                    </p>
                  </>
                )}
                <p>
                  <span className="text-stone-500">Total Amount:</span>{" "}
                  <strong className="text-[#15803D] text-base">
                    {formatCurrency(
                      selectedGroup.reduce(
                        (sum, item) => sum + Number(item.total_amount || 0),
                        0
                      )
                    )}
                  </strong>
                </p>

                {selected.payments?.[0]?.is_duplicate_reference && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                    Warning: Duplicate OCR reference number detected!
                  </div>
                )}
                {selected.payments?.[0]?.is_amount_mismatch && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                    Warning: OCR amount does not match booking total.
                  </div>
                )}

                <div className="pt-2">
                  <label className="block text-xs font-bold text-stone-600 mb-1">
                    Admin Notes / Reason
                  </label>
                  <textarea
                    rows={3}
                    value={actionNotes}
                    onChange={(e) => setActionNotes(e.target.value)}
                    placeholder="Optional note sent to customer on rejection/cancellation..."
                    className="w-full p-3 rounded-xl border border-stone-300 text-sm outline-none"
                  />
                </div>
              </div>

              {/* Payment Receipt */}
              <div className="bg-stone-50 rounded-2xl border border-stone-200 p-4 flex flex-col items-center justify-center min-h-[260px]">
                {loadingReceipt ? (
                  <span className="text-sm text-stone-500">
                    Loading receipt screenshot...
                  </span>
                ) : receiptUrl ? (
                  <a
                    href={receiptUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block"
                  >
                    <img
                      src={receiptUrl}
                      alt="Payment Receipt"
                      className="max-h-72 rounded-xl border border-stone-300 object-contain"
                    />
                    <span className="block text-center text-xs text-[#15803D] font-bold mt-2">
                      Click to open full receipt
                    </span>
                  </a>
                ) : (
                  <span className="text-sm text-stone-500">
                    No receipt image available.
                  </span>
                )}
              </div>
            </div>

            {rescheduleMode && (
              <div className="mt-6 p-4 rounded-2xl bg-blue-50 border border-blue-200 grid grid-cols-1 sm:grid-cols-4 gap-3">
                <select
                  value={newCourtId}
                  onChange={(e) => setNewCourtId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-blue-300 bg-white text-sm"
                >
                  {courts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-blue-300 bg-white text-sm"
                />
                <input
                  type="time"
                  value={newStartTime}
                  onChange={(e) => setNewStartTime(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-blue-300 bg-white text-sm"
                />
                <input
                  type="time"
                  value={newEndTime}
                  onChange={(e) => setNewEndTime(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-blue-300 bg-white text-sm"
                />
              </div>
            )}

            {feedback && (
              <div className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
                {feedback}
              </div>
            )}

            <div className="mt-6 pt-5 border-t border-stone-200 flex flex-wrap gap-3 justify-end">
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => setTrashConfirmTarget(selected)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 disabled:opacity-60 text-red-700 text-sm font-bold mr-auto"
              >
                {busyAction === "move_to_trash" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                Move to Trash
              </button>

              {!rescheduleMode ? (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => setRescheduleMode(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-stone-300 hover:bg-stone-100 disabled:opacity-60 text-sm font-bold"
                >
                  <CalendarClock className="w-4 h-4" />
                  Reschedule
                </button>
              ) : (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => runAction("reschedule")}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-bold"
                >
                  {busyAction === "reschedule" && (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  )}
                  Save New Schedule
                </button>
              )}

              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => runAction("cancel")}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-stone-200 hover:bg-stone-300 disabled:opacity-60 text-stone-800 text-sm font-bold"
              >
                {busyAction === "cancel" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Ban className="w-4 h-4" />
                )}
                Cancel Booking
              </button>

              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => runAction("reject_payment")}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-bold"
              >
                {busyAction === "reject_payment" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <XCircle className="w-4 h-4" />
                )}
                Reject Payment
              </button>

              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => runAction("confirm_payment")}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-sm font-bold"
              >
                {busyAction === "confirm_payment" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                Confirm Payment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Move to Trash Confirmation Pop-Up */}
      {trashConfirmTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Delete Booking"
          onClick={() => !busyAction && setTrashConfirmTarget(null)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 sm:p-7 text-center"
          >
            <div className="w-14 h-14 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-7 h-7" />
            </div>
            <h3 className="text-xl font-extrabold text-[#0F2557]">
              Are you sure you want to delete?
            </h3>
            <p className="text-xs font-bold uppercase tracking-wider text-red-600 mt-1">
              {formatDisplayRef(trashConfirmTarget.reference_code)} •{" "}
              {trashConfirmTarget.customer_name}
            </p>
            <p className="text-sm text-stone-600 mt-3 leading-relaxed">
              This booking will be moved to Trash. You can restore it anytime in{" "}
              <strong className="text-[#0F2557]">Trash on Settings</strong>.
            </p>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => setTrashConfirmTarget(null)}
                className="flex-1 px-4 py-3 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-sm font-bold text-stone-700 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={async () => {
                  const target = trashConfirmTarget;
                  await runAction("move_to_trash", target);
                  setTrashConfirmTarget(null);
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-sm font-bold text-white transition-colors"
              >
                {busyAction === "move_to_trash" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Alert */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl shadow-2xl border text-sm font-bold ${
            toast.type === "error"
              ? "bg-red-600 text-white border-red-700"
              : "bg-[#0F2557] text-white border-blue-900"
          }`}
        >
          <Trash2 className="w-4 h-4 shrink-0 text-blue-200" />
          <span>{toast.message}</span>
          {toast.undoReservation && (
            <button
              type="button"
              onClick={async () => {
                const restoreTarget = toast.undoReservation!;
                setToast(null);
                const res = await fetch("/api/admin/reservations", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    reservationId: restoreTarget.id,
                    action: "restore",
                  }),
                });
                if (res.ok) {
                  await fetchLatestReservations();
                  setToast({
                    message: `Restored ${formatDisplayRef(restoreTarget.reference_code)}.`,
                    type: "success",
                  });
                }
              }}
              className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-extrabold uppercase tracking-wider transition-colors"
            >
              Undo
            </button>
          )}
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Close toast"
            className="p-1 rounded-lg hover:bg-white/15"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
