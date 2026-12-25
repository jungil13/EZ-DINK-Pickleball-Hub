"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import Image from "next/image";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ShoppingCart,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Upload,
  QrCode,
  AlertCircle,
  X,
  Info,
  Hand,
  Loader2,
  Copy,
  Check,
  ZoomIn,
} from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  generateTimeSlotsForCourt,
  getHourlyRateForSlot,
  formatCurrency,
  formatTime12h,
} from "@/lib/pricing";
import type {
  BlockedSlot,
  Court,
  CourtAvailabilitySlot,
  OperatingHour,
  PaymentSettings,
  PricingRule,
} from "@/types/database";

interface ReservationClientProps {
  initialCourts: Court[];
  initialOperatingHours: OperatingHour[];
  initialPricingRules: PricingRule[];
  initialPaymentSettings: PaymentSettings | null;
}

interface SelectedSlotItem {
  key: string; // `${courtId}|${startTime}`
  courtId: string;
  courtName: string;
  startTime: string;
  endTime: string;
  label: string;
  price: number;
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

export default function ReservationClient({
  initialCourts,
  initialOperatingHours,
  initialPricingRules,
  initialPaymentSettings,
}: ReservationClientProps) {
  const [courts, setCourts] = useState<Court[]>(initialCourts);
  const [operatingHours, setOperatingHours] = useState<OperatingHour[]>(
    initialOperatingHours
  );
  const [pricingRules, setPricingRules] =
    useState<PricingRule[]>(initialPricingRules);
  const [paymentSettings, setPaymentSettings] =
    useState<PaymentSettings | null>(initialPaymentSettings);

  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);
  const todayStr = useMemo(() => toDateStr(today), [today]);

  // Date & Calendar Popover
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState<Date>(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );

  // Availability for selectedDate
  const [dateReservations, setDateReservations] = useState<
    CourtAvailabilitySlot[]
  >([]);
  const [dateBlockedSlots, setDateBlockedSlots] = useState<BlockedSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  // Cart & Step ("grid" | "review")
  const [selectedSlots, setSelectedSlots] = useState<SelectedSlotItem[]>([]);
  const [step, setStep] = useState<"grid" | "review">("grid");

  // Customer Details (no number of players)
  const [customerName, setCustomerName] = useState("");
  const [customerMobile, setCustomerMobile] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");

  // Payment Screenshot
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState("");
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [bookingSuccess, setBookingSuccess] = useState<{
    referenceCodes: string[];
    totalAmount: number;
  } | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  const fetchAvailability = useCallback(async (dateStr: string) => {
    setLoadingSlots(true);
    try {
      const res = await fetch(`/api/availability?date=${dateStr}`);
      if (res.ok) {
        const json = await res.json();
        setDateReservations(json.reservations ?? []);
        setDateBlockedSlots(json.blockedSlots ?? []);
      }
    } catch (err) {
      console.error("Availability fetch error:", err);
    } finally {
      setLoadingSlots(false);
    }
  }, []);

  useEffect(() => {
    fetchAvailability(selectedDate);
    setSelectedSlots([]);
  }, [selectedDate, fetchAvailability]);

  useEffect(() => {
    if (!qrModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setQrModalOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [qrModalOpen]);

  // Supabase Realtime
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();

    const channel = supabase
      .channel("public-grid-updates")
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
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payment_settings" },
        async () => {
          const { data } = await supabase
            .from("payment_settings")
            .select("*")
            .limit(1)
            .single();
          if (data) setPaymentSettings(data as PaymentSettings);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [selectedDate, fetchAvailability]);

  // Limit to active courts (up to 2 courts as configured)
  const activeCourts = useMemo(
    () => courts.filter((c) => c.is_active).slice(0, 2),
    [courts]
  );

  // Generate slot matrix per court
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

  // Master time rows from the first court
  const timeRows = useMemo(() => {
    const firstCourt = activeCourts[0];
    if (!firstCourt) return [];
    return courtSlotsMap.get(firstCourt.id) ?? [];
  }, [activeCourts, courtSlotsMap]);

  // Automatically remove any selected slot that becomes pending/booked/blocked
  useEffect(() => {
    setSelectedSlots((prev) => {
      if (prev.length === 0) return prev;
      const filtered = prev.filter((item) => {
        const slot = courtSlotsMap
          .get(item.courtId)
          ?.find((s) => s.startTime === item.startTime);
        return slot?.status === "available";
      });
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [courtSlotsMap]);

  // Calendar grid days
  const calendarDays = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDayOfMonth = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{
      dateStr: string;
      dayNum: number;
      isPast: boolean;
      isOpen: boolean;
    } | null> = [];
    for (let i = 0; i < firstDayOfMonth; i++) cells.push(null);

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
    if (nextStr >= todayStr) {
      setSelectedDate(nextStr);
    }
  }

  function toggleSlot(
    court: Court,
    startTime: string,
    endTime: string,
    label: string,
    price: number
  ) {
    const key = `${court.id}|${startTime}`;
    setSelectedSlots((prev) => {
      const exists = prev.some((s) => s.key === key);
      if (exists) return prev.filter((s) => s.key !== key);
      return [
        ...prev,
        {
          key,
          courtId: court.id,
          courtName: court.name,
          startTime,
          endTime,
          label,
          price,
        },
      ];
    });
  }

  const totalAmount = useMemo(
    () => selectedSlots.reduce((sum, s) => sum + s.price, 0),
    [selectedSlots]
  );

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setSubmitError("");
    if (!file) {
      setReceiptFile(null);
      setReceiptPreviewUrl("");
      return;
    }
    const allowed = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      setSubmitError("Please upload a JPG, PNG, or WEBP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setSubmitError("Screenshot file size must be under 5MB.");
      return;
    }
    setReceiptFile(file);
    const reader = new FileReader();
    reader.onload = () => setReceiptPreviewUrl(String(reader.result));
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError("");
    if (selectedSlots.length === 0) {
      setSubmitError("Please select at least one time slot.");
      return;
    }
    if (!receiptFile) {
      setSubmitError("Please upload your payment screenshot.");
      return;
    }

    setSubmitting(true);
    try {
      const referenceCodes: string[] = [];
      let submittedTotal = 0;

      for (const slot of selectedSlots) {
        const formData = new FormData();
        formData.append("courtId", slot.courtId);
        formData.append("reservationDate", selectedDate);
        formData.append("startTime", slot.startTime);
        formData.append("endTime", slot.endTime);
        formData.append("durationMinutes", "60");
        formData.append("customerName", customerName);
        formData.append("customerMobile", customerMobile);
        formData.append("customerEmail", customerEmail);
        formData.append("receipt", receiptFile);

        const res = await fetch("/api/reservations", {
          method: "POST",
          body: formData,
        });
        const json = await res.json();
        if (!res.ok) {
          setSubmitError(
            json.error || `Failed to book ${slot.courtName} (${slot.label}).`
          );
          await fetchAvailability(selectedDate);
          setSubmitting(false);
          return;
        }
        referenceCodes.push(json.referenceCode);
        submittedTotal += Number(json.totalAmount || slot.price);
      }

      setBookingSuccess({
        referenceCodes,
        totalAmount: submittedTotal,
      });
      await fetchAvailability(selectedDate);
    } catch {
      setSubmitError("Network error while submitting. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function resetBooking() {
    setBookingSuccess(null);
    setSelectedSlots([]);
    setStep("grid");
    setCustomerName("");
    setCustomerMobile("");
    setCustomerEmail("");
    setReceiptFile(null);
    setReceiptPreviewUrl("");
    setSubmitError("");
  }

  if (bookingSuccess) {
    return (
      <section
        id="reserve"
        className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16"
      >
        <div className="bg-white rounded-3xl border-2 border-[#1D4ED8] shadow-lg p-8 sm:p-12 text-center">
          <div className="w-20 h-20 rounded-full bg-blue-100 text-[#1D4ED8] flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 className="w-12 h-12" />
          </div>
          <h2 className="text-3xl font-extrabold text-[#0F2557]">
            Reservation Submitted!
          </h2>
          <p className="text-lg text-stone-600 mt-3 max-w-xl mx-auto">
            Thank you, <span className="font-bold text-stone-900">{customerName}</span>!
            Your booking is now{" "}
            <span className="font-bold text-amber-700">Pending Verification</span>.
          </p>

          <div className="my-8 p-6 rounded-2xl bg-[#FAF9F5] border border-stone-200 inline-block min-w-[280px]">
            <span className="block text-xs font-bold uppercase tracking-wider text-stone-500">
              Booking Reference {bookingSuccess.referenceCodes.length > 1 ? "Numbers" : "Number"}
            </span>
            <div className="space-y-1 mt-2">
              {bookingSuccess.referenceCodes.map((code) => (
                <span
                  key={code}
                  className="block text-3xl font-black text-[#1D4ED8] tracking-wider"
                >
                  {code}
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(
                  bookingSuccess.referenceCodes.join(", ")
                );
                setCopiedRef(true);
                setTimeout(() => setCopiedRef(false), 2500);
              }}
              className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#1D4ED8] text-xs font-bold transition-colors"
            >
              {copiedRef ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Reference Number
                </>
              )}
            </button>
            <span className="block text-sm text-stone-600 mt-3">
              Total Amount: {formatCurrency(bookingSuccess.totalAmount)}
            </span>
          </div>

          <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm sm:text-base font-bold max-w-lg mx-auto">
            Notice: Copy this reference number or screenshot to track your
            status.
          </div>

          <p className="text-base text-stone-600 mb-8">
            Confirmation sent to{" "}
            <span className="font-semibold text-stone-900">{customerEmail}</span>.
          </p>

          <button
            type="button"
            onClick={resetBooking}
            className="inline-flex items-center justify-center bg-[#0F2557] hover:bg-[#1D4ED8] text-white font-bold text-base px-8 py-4 rounded-xl transition-colors"
          >
            Book Another Court
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      id="reserve"
      className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20"
    >
      {step === "grid" ? (
        <div
          data-aos="fade-up"
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          {/* LEFT: CLEAN TIME x 2 COURTS GRID */}
          <div
            data-aos="fade-up"
            className="lg:col-span-8 glass-card rounded-3xl p-5 sm:p-8 transition-all duration-300"
          >
            {/* Top Date Switcher + Calendar Dropdown */}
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
                onClick={() => setCalendarOpen((prev) => !prev)}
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

              {/* Calendar Popover */}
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

            {/* Tap to select header & Legend */}
            <div className="pt-5 pb-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-extrabold tracking-wider text-stone-600 uppercase">
                <span className="grid grid-cols-2 gap-0.5 w-3.5 h-3.5 text-stone-400">
                  <span className="bg-current rounded-[1px]" />
                  <span className="bg-current rounded-[1px]" />
                  <span className="bg-current rounded-[1px]" />
                  <span className="bg-current rounded-[1px]" />
                </span>
                TAP TO SELECT SLOTS — {formatShortDate(selectedDate)}
              </div>

              <div className="flex items-center gap-2 text-xs font-semibold text-amber-700">
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span>Select any open slot below to add it to your booking.</span>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-semibold text-stone-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs border-2 border-blue-400 bg-blue-50" />
                  Open
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-[#0F2557]" />
                  Selected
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

            {/* Grid Header + Rows */}
            {loadingSlots && timeRows.length === 0 ? (
              <div className="py-12 text-center text-stone-500 text-sm">
                Loading available slots...
              </div>
            ) : timeRows.length === 0 ? (
              <div className="py-12 text-center text-stone-500 bg-stone-50 rounded-2xl text-sm">
                No open slots available for this date. Please choose another date
                from the calendar.
              </div>
            ) : (
              <div className="mt-2">
                {/* Column Headers */}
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

                {/* Time Rows */}
                <div className="divide-y divide-stone-100">
                  {timeRows.map((row) => {
                    const shortLabel = `${formatTime12h(row.startTime).replace(
                      " AM",
                      ""
                    ).replace(" PM", "")} – ${formatTime12h(row.endTime)}`;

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

                          const key = `${court.id}|${slot.startTime}`;
                          const isSelected = selectedSlots.some(
                            (s) => s.key === key
                          );
                          const rate = getHourlyRateForSlot({
                            dateStr: selectedDate,
                            startTime: slot.startTime,
                            courtId: court.id,
                            pricingRules,
                          });

                          if (slot.status === "available") {
                            return (
                              <button
                                key={court.id}
                                type="button"
                                onClick={() =>
                                  toggleSlot(
                                    court,
                                    slot.startTime,
                                    slot.endTime,
                                    slot.label,
                                    rate
                                  )
                                }
                                className={`col-span-4 h-11 rounded-xl font-extrabold text-xs sm:text-sm transition-all ${
                                  isSelected
                                    ? "bg-[#0F2557] text-white shadow-sm ring-2 ring-blue-400"
                                    : "bg-blue-50/70 hover:bg-blue-100/80 text-[#1D4ED8] border border-blue-400/70"
                                }`}
                              >
                                {isSelected
                                  ? `✓ ₱${rate}`
                                  : `₱${rate}`}
                              </button>
                            );
                          }

                          return (
                            <div
                              key={court.id}
                              className={`col-span-4 h-11 rounded-xl flex items-center justify-center text-[11px] font-bold uppercase tracking-wider ${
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

          {/* RIGHT: SELECTED SLOTS CART */}
          <div
            data-aos="fade-up"
            data-aos-delay="100"
            className="lg:col-span-4 space-y-4 lg:sticky lg:top-24"
          >
            <div className="glass-card rounded-3xl p-6 transition-all duration-300">
              <div className="flex items-center gap-2 text-xs font-extrabold tracking-wider text-stone-500 uppercase mb-4">
                <ShoppingCart className="w-4 h-4" />
                SELECTED SLOTS
              </div>

              {selectedSlots.length === 0 ? (
                <div className="py-10 text-center text-stone-400 space-y-2">
                  <Hand className="w-6 h-6 mx-auto opacity-60" />
                  <p className="text-sm leading-relaxed">
                    Tap cells on the grid to
                    <br />
                    select your time slots
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {selectedSlots.map((s) => (
                    <div
                      key={s.key}
                      className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#FAF9F5] border border-stone-200"
                    >
                      <div>
                        <p className="text-xs font-extrabold text-[#0F2557]">
                          {s.courtName}
                        </p>
                        <p className="text-xs text-stone-600">{s.label}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-[#1D4ED8]">
                          {formatCurrency(s.price)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedSlots((prev) =>
                              prev.filter((item) => item.key !== s.key)
                            )
                          }
                          aria-label="Remove slot"
                          className="p-1 rounded-lg hover:bg-stone-200 text-stone-500"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}

                  <div className="pt-3 border-t border-stone-200 flex items-center justify-between">
                    <span className="text-sm font-bold text-stone-600">
                      Total
                    </span>
                    <span className="text-xl font-black text-[#0F2557]">
                      {formatCurrency(totalAmount)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={selectedSlots.length === 0}
              onClick={() => setStep("review")}
              className="w-full inline-flex items-center justify-center gap-2 bg-[#0F2557] hover:bg-[#1D4ED8] disabled:bg-stone-200 disabled:text-stone-400 text-white font-bold text-base py-4 px-6 rounded-2xl transition-colors shadow-sm"
            >
              Review Booking
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Mobile Sticky Checkout Bar */}
          {selectedSlots.length > 0 && (
            <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 px-4 py-3 shadow-2xl flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-slate-500 uppercase">
                  {selectedSlots.length}{" "}
                  {selectedSlots.length === 1 ? "slot" : "slots"} selected
                </p>
                <p className="text-lg font-black text-[#0F2557]">
                  {formatCurrency(totalAmount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep("review")}
                className="inline-flex items-center gap-2 bg-[#0F2557] hover:bg-[#1D4ED8] text-white font-bold text-sm px-5 py-3.5 rounded-xl shadow-sm"
              >
                Review Booking
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      ) : (
        /* STEP 2: REVIEW BOOKING, CUSTOMER DETAILS (NO PLAYERS) & PAYMENT */
        <form
          onSubmit={handleSubmit}
          className="max-w-4xl mx-auto bg-white rounded-3xl border border-stone-200 shadow-sm p-6 sm:p-10 space-y-8"
        >
          <div className="flex items-center justify-between border-b border-stone-200 pb-5">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F2557]">
                Complete Your Reservation
              </h2>
              <p className="text-stone-600 text-base mt-1">
                {formatShortDate(selectedDate)} • {selectedSlots.length}{" "}
                {selectedSlots.length === 1 ? "slot" : "slots"} selected
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStep("grid")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-stone-300 hover:bg-stone-50 font-bold text-sm"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
          </div>

          {/* Summary */}
          <div className="bg-[#FAF9F5] rounded-2xl border border-stone-200 p-5 space-y-3">
            {selectedSlots.map((s) => (
              <div
                key={s.key}
                className="flex justify-between text-sm sm:text-base"
              >
                <span>
                  <strong className="text-[#0F2557]">{s.courtName}</strong> —{" "}
                  {s.label}
                </span>
                <span className="font-bold">{formatCurrency(s.price)}</span>
              </div>
            ))}
            <div className="pt-3 border-t border-stone-200 flex justify-between items-center">
              <span className="font-extrabold text-[#0F2557] text-lg">
                Total Amount
              </span>
              <span className="font-black text-[#1D4ED8] text-2xl">
                {formatCurrency(totalAmount)}
              </span>
            </div>
          </div>

          {/* Customer Details (No Number of Players) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <label
                htmlFor="customer-name"
                className="block text-sm font-bold text-stone-800 mb-1.5"
              >
                Full Name *
              </label>
              <input
                id="customer-name"
                type="text"
                required
                placeholder="Juan Dela Cruz"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full px-4 py-3.5 text-base rounded-xl border border-stone-300 focus:ring-2 focus:ring-[#1D4ED8] outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="customer-mobile"
                className="block text-sm font-bold text-stone-800 mb-1.5"
              >
                Mobile Number *
              </label>
              <input
                id="customer-mobile"
                type="tel"
                required
                placeholder="0917 123 4567"
                value={customerMobile}
                onChange={(e) => setCustomerMobile(e.target.value)}
                className="w-full px-4 py-3.5 text-base rounded-xl border border-stone-300 focus:ring-2 focus:ring-[#1D4ED8] outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="customer-email"
                className="block text-sm font-bold text-stone-800 mb-1.5"
              >
                Email Address *
              </label>
              <input
                id="customer-email"
                type="email"
                required
                placeholder="juan@email.com"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                className="w-full px-4 py-3.5 text-base rounded-xl border border-stone-300 focus:ring-2 focus:ring-[#1D4ED8] outline-none"
              />
            </div>
          </div>

          {/* Payment QR & Upload */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center bg-[#FAF9F5] p-5 rounded-2xl border border-stone-200">
            <div className="flex flex-col items-center justify-center bg-white p-4 rounded-2xl border border-stone-200">
              {paymentSettings?.qr_image_url ? (
                <button
                  type="button"
                  onClick={() => setQrModalOpen(true)}
                  aria-label="Enlarge payment QR code"
                  className="group relative flex flex-col items-center cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded-xl"
                >
                  <div className="relative w-44 h-44 rounded-lg overflow-hidden">
                    <Image
                      src={paymentSettings.qr_image_url}
                      alt="Payment QR Code"
                      fill
                      className="object-contain rounded-lg transition-transform duration-200 group-hover:scale-105"
                    />
                  </div>
                  <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] group-hover:underline">
                    <ZoomIn className="w-3.5 h-3.5" />
                    Tap to enlarge QR
                  </span>
                </button>
              ) : (
                <div className="w-40 h-40 flex flex-col items-center justify-center text-stone-400 text-center p-3">
                  <QrCode className="w-12 h-12 mb-2 text-[#1D4ED8]" />
                  <span className="text-xs font-semibold">
                    QR Code set by Admin
                  </span>
                </div>
              )}
              <p className="text-sm font-bold text-[#0F2557] mt-2">
                {paymentSettings?.provider_name || "GCash"}:{" "}
                {paymentSettings?.account_name || "EZ DINK Pickleball Hub"}
              </p>
              {paymentSettings?.account_number && (
                <p className="text-sm text-stone-600">
                  {paymentSettings.account_number}
                </p>
              )}
            </div>

            <div className="space-y-4">
              <div className="text-sm text-stone-700">
                <p className="font-extrabold text-[#0F2557] mb-2">
                  Payment Instructions:
                </p>
                <div className="space-y-1.5 leading-relaxed">
                  {(
                    paymentSettings?.instructions ||
                    "1. Scan the QR code.\n2. Pay the exact total amount.\n3. Upload your payment screenshot below."
                  )
                    .split(/\\n|\r?\n/)
                    .map((line) => line.trim())
                    .filter(Boolean)
                    .map((line, i) => (
                      <p key={i} className="m-0">
                        {line}
                      </p>
                    ))}
                </div>
              </div>

              <label className="flex flex-col items-center justify-center w-full min-h-[120px] border-2 border-dashed border-[#1D4ED8]/50 hover:border-[#1D4ED8] rounded-2xl bg-white cursor-pointer p-4 transition-colors text-center">
                <Upload className="w-6 h-6 text-[#1D4ED8] mb-1.5" />
                <span className="text-sm font-bold text-[#0F2557]">
                  {receiptFile
                    ? receiptFile.name
                    : "Upload Payment Screenshot (JPG, PNG, WEBP)"}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              {receiptPreviewUrl && (
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white border border-stone-200">
                  <img
                    src={receiptPreviewUrl}
                    alt="Receipt preview"
                    className="w-14 h-14 object-cover rounded-lg"
                  />
                  <span className="text-xs font-bold text-[#1D4ED8]">
                    Screenshot ready to submit
                  </span>
                </div>
              )}
            </div>
          </div>

          {submitError && (
            <div className="flex items-center gap-2.5 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !receiptFile}
            className="w-full inline-flex items-center justify-center gap-2 bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-stone-300 text-white font-extrabold text-lg py-4 px-8 rounded-2xl shadow-md transition-all"
          >
            {submitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Submitting Reservation...
              </>
            ) : (
              "Submit Reservation"
            )}
          </button>
        </form>
      )}

      {/* QR Code Preview Modal */}
      {qrModalOpen && paymentSettings?.qr_image_url && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Payment QR Code Preview"
          onClick={() => setQrModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 sm:p-8 flex flex-col items-center text-center"
          >
            <button
              type="button"
              onClick={() => setQrModalOpen(false)}
              aria-label="Close QR code preview"
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 flex items-center justify-center transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <p className="text-xs font-extrabold uppercase tracking-wider text-stone-500 mb-1">
              Scan to Pay
            </p>
            <h3 className="text-xl font-black text-[#0F2557]">
              {paymentSettings.provider_name || "GCash"}
            </h3>

            <div className="relative w-72 h-72 sm:w-80 sm:h-80 my-4 p-2 rounded-2xl border border-stone-200 bg-white">
              <Image
                src={paymentSettings.qr_image_url}
                alt="Payment QR Code enlarged"
                fill
                className="object-contain p-2 rounded-xl"
              />
            </div>

            <p className="text-base font-bold text-[#0F2557]">
              {paymentSettings.account_name || "EZ DINK Pickleball Hub"}
            </p>
            {paymentSettings.account_number && (
              <p className="text-sm font-medium text-stone-600 mt-0.5">
                {paymentSettings.account_number}
              </p>
            )}
            <div className="mt-4 px-4 py-2 rounded-xl bg-blue-50 border border-blue-200">
              <span className="text-xs font-bold uppercase tracking-wider text-stone-500 block">
                Amount to Pay
              </span>
              <span className="text-xl font-black text-[#1D4ED8]">
                {formatCurrency(totalAmount)}
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
