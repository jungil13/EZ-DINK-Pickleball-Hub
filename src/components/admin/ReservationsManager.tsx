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
} from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { formatTime12h, formatCurrency } from "@/lib/pricing";
import type { Court, Reservation } from "@/types/database";

export default function ReservationsManager({
  initialReservations,
  courts,
}: {
  initialReservations: Reservation[];
  courts: Court[];
}) {
  const [reservations, setReservations] =
    useState<Reservation[]>(initialReservations);
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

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
      } else if (action === "move_to_trash") {
        setReservations((prev) => prev.filter((item) => item.id !== target.id));
        if (selected?.id === target.id) setSelected(null);
      } else {
        setReservations((prev) =>
          prev.map((item) => {
            if (item.id !== target.id) return item;
            if (action === "confirm_payment")
              return { ...item, status: "confirmed", admin_notes: actionNotes };
            if (action === "reject_payment")
              return { ...item, status: "rejected", admin_notes: actionNotes };
            if (action === "cancel")
              return { ...item, status: "cancelled", admin_notes: actionNotes };
            return {
              ...item,
              reservation_date: newDate,
              start_time: `${newStartTime}:00`,
              end_time: `${newEndTime}:00`,
              court_id: newCourtId,
              admin_notes: actionNotes,
            };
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
      r.reference_code,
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

      {/* Table */}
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
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-stone-500"
                  >
                    No matching reservations found.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => {
                  const payment = r.payments?.[0];
                  const hasFlags =
                    payment?.is_duplicate_reference ||
                    payment?.is_amount_mismatch;
                  return (
                    <tr key={r.id} className="hover:bg-stone-50">
                      <td className="px-5 py-4 font-bold text-[#163020]">
                        {r.reference_code}
                        {hasFlags && (
                          <span
                            title="OCR Flag"
                            className="ml-2 inline-flex items-center text-amber-600"
                          >
                            <AlertTriangle className="w-4 h-4" />
                          </span>
                        )}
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
                        <div className="font-semibold">
                          {r.courts?.name || "Court"}
                        </div>
                        <div className="text-xs text-stone-500">
                          {r.reservation_date}
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        {formatTime12h(r.start_time)} –{" "}
                        {formatTime12h(r.end_time)}
                      </td>
                      <td className="px-5 py-4 font-bold">
                        {formatCurrency(r.total_amount)}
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
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Move booking ${r.reference_code} to Trash? You can restore or permanently delete it from Admin Settings.`
                                )
                              ) {
                                void runAction("move_to_trash", r);
                              }
                            }}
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
                  {selected.reference_code}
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
                  <span className="text-stone-500">Court:</span>{" "}
                  <strong>{selected.courts?.name}</strong>
                </p>
                <p>
                  <span className="text-stone-500">Date & Time:</span>{" "}
                  <strong>
                    {selected.reservation_date} •{" "}
                    {formatTime12h(selected.start_time)} –{" "}
                    {formatTime12h(selected.end_time)}
                  </strong>
                </p>
                <p>
                  <span className="text-stone-500">Total Amount:</span>{" "}
                  <strong className="text-[#15803D] text-base">
                    {formatCurrency(selected.total_amount)}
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
                onClick={() => runAction("move_to_trash")}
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
    </div>
  );
}
