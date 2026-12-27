"use client";

import { useState } from "react";
import { Search, CheckCircle2, Clock, XCircle, Ban, AlertCircle, Loader2 } from "lucide-react";
import { formatTime12h, formatCurrency } from "@/lib/pricing";

interface LookedUpReservation {
  reference_code: string;
  court_name: string;
  reservation_date: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  number_of_players: number;
  total_amount: number;
  status: "pending_verification" | "confirmed" | "rejected" | "cancelled";
  admin_notes?: string;
}

export default function StatusLookup() {
  const [referenceCode, setReferenceCode] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState<LookedUpReservation[]>([]);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setResults([]);
    setLoading(true);

    try {
      const res = await fetch("/api/reservations/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referenceCode, email }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Reservation not found.");
      } else if (Array.isArray(json.reservations) && json.reservations.length > 0) {
        setResults(json.reservations as LookedUpReservation[]);
      } else if (json.reservation) {
        setResults([json.reservation as LookedUpReservation]);
      } else {
        setError("Reservation not found.");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const statusConfig = {
    pending_verification: {
      label: "Pending Verification",
      bg: "bg-amber-50 border-amber-300 text-amber-900",
      badge: "bg-amber-500 text-white",
      icon: Clock,
      desc: "We received your payment screenshot and our team is verifying it.",
    },
    confirmed: {
      label: "Confirmed",
      bg: "bg-blue-50 border-blue-300 text-blue-900",
      badge: "bg-[#1D4ED8] text-white",
      icon: CheckCircle2,
      desc: "Your payment is verified and your court is reserved. See you soon!",
    },
    rejected: {
      label: "Rejected",
      bg: "bg-red-50 border-red-300 text-red-900",
      badge: "bg-red-600 text-white",
      icon: XCircle,
      desc: "Your payment could not be verified. Please check the note below or contact us.",
    },
    cancelled: {
      label: "Cancelled",
      bg: "bg-stone-100 border-stone-300 text-stone-800",
      badge: "bg-stone-600 text-white",
      icon: Ban,
      desc: "This reservation has been cancelled.",
    },
  };

  return (
    <section
      id="check-status"
      data-aos="fade-up"
      className="scroll-mt-24 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pb-20"
    >
      <div className="glass-card rounded-3xl p-6 sm:p-10 transition-all duration-300">
        <div className="text-center mb-8">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F2557]">
            Check Your Reservation Status
          </h2>
          <p className="text-base sm:text-lg text-stone-600 mt-2">
            Enter your booking reference number and email address to check your
            court status anytime.
          </p>
        </div>

        <form
          onSubmit={handleLookup}
          className="grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <div>
            <label
              htmlFor="lookup-ref"
              className="block text-sm font-bold text-stone-700 mb-1.5"
            >
              Booking Reference
            </label>
            <input
              id="lookup-ref"
              type="text"
              required
              placeholder="e.g. EZD-8K4M2P"
              value={referenceCode}
              onChange={(e) => setReferenceCode(e.target.value.toUpperCase())}
              className="w-full px-4 py-3.5 text-base rounded-xl border border-stone-300 focus:ring-2 focus:ring-[#1D4ED8] focus:border-[#1D4ED8] outline-none uppercase"
            />
          </div>
          <div>
            <label
              htmlFor="lookup-email"
              className="block text-sm font-bold text-stone-700 mb-1.5"
            >
              Email Address
            </label>
            <input
              id="lookup-email"
              type="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-3.5 text-base rounded-xl border border-stone-300 focus:ring-2 focus:ring-[#1D4ED8] focus:border-[#1D4ED8] outline-none"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 bg-[#0F2557] hover:bg-[#1D4ED8] disabled:opacity-60 text-white font-bold text-base px-6 py-3.5 rounded-xl transition-colors min-h-[52px]"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Checking...
                </>
              ) : (
                <>
                  <Search className="w-5 h-5" />
                  Check Status
                </>
              )}
            </button>
          </div>
        </form>

        {error && (
          <div className="mt-6 flex items-center gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-base">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {results.length > 0 && (() => {
          const primary = results[0];
          const baseRef = primary.reference_code.replace(/-\d+$/, "");
          const combinedTotal = results.reduce(
            (sum, item) => sum + Number(item.total_amount || 0),
            0
          );
          const cfg = statusConfig[primary.status];
          const Icon = cfg.icon;

          return (
            <div className={`mt-6 p-6 rounded-2xl border ${cfg.bg}`}>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2.5">
                  <Icon className="w-6 h-6" />
                  <span className="text-lg font-extrabold">{baseRef}</span>
                </div>
                <span
                  className={`px-4 py-1.5 rounded-full text-sm font-bold ${cfg.badge}`}
                >
                  {cfg.label}
                </span>
              </div>
              <p className="text-base mb-4">{cfg.desc}</p>
              {primary.admin_notes && (
                <p className="text-sm font-semibold mb-4 p-3 rounded-xl bg-white/70 border border-current/20">
                  Note: {primary.admin_notes}
                </p>
              )}

              {results.length === 1 ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-current/15 text-sm">
                  <div>
                    <span className="block opacity-75">Court</span>
                    <span className="font-bold text-base">
                      {primary.court_name}
                    </span>
                  </div>
                  <div>
                    <span className="block opacity-75">Date</span>
                    <span className="font-bold text-base">
                      {primary.reservation_date}
                    </span>
                  </div>
                  <div>
                    <span className="block opacity-75">Time</span>
                    <span className="font-bold text-base">
                      {formatTime12h(primary.start_time)} -{" "}
                      {formatTime12h(primary.end_time)}
                    </span>
                  </div>
                  <div>
                    <span className="block opacity-75">Total Paid</span>
                    <span className="font-bold text-base">
                      {formatCurrency(combinedTotal)}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="pt-4 border-t border-current/15 space-y-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="opacity-75">Date: </span>
                      <span className="font-bold text-base">
                        {primary.reservation_date}
                      </span>
                    </div>
                    <div>
                      <span className="opacity-75">Total Paid: </span>
                      <span className="font-extrabold text-base">
                        {formatCurrency(combinedTotal)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="block text-xs font-bold uppercase tracking-wider opacity-75">
                      Booked Courts &amp; Time Slots
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {results.map((slot) => (
                        <div
                          key={slot.reference_code}
                          className="p-3 rounded-xl bg-white/70 border border-current/15 flex items-center justify-between gap-2"
                        >
                          <div>
                            <span className="block font-extrabold">
                              {slot.court_name}
                            </span>
                            <span className="block text-xs font-semibold opacity-90">
                              {formatTime12h(slot.start_time)} -{" "}
                              {formatTime12h(slot.end_time)}
                            </span>
                          </div>
                          <span className="font-bold text-sm">
                            {formatCurrency(slot.total_amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </div>
    </section>
  );
}
