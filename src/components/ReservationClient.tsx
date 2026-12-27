"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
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
  Clock,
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
  SlotHold,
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
  const [activeHolds, setActiveHolds] = useState<SlotHold[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  // Anonymous per-tab session ID for temporary 5-minute slot holds
  const [sessionId, setSessionId] = useState<string>("");
  const [holdingSlotKey, setHoldingSlotKey] = useState<string | null>(null);
  const [conflictNotice, setConflictNotice] = useState<{
    courtName: string;
    label: string;
    message: string;
    remainingSeconds?: number;
  } | null>(null);

  useEffect(() => {
    const storageKey = "ezdink_hold_session_id";
    let id = "";
    try {
      id = window.sessionStorage.getItem(storageKey) || "";
      if (!id) {
        id =
          typeof crypto !== "undefined" && crypto.randomUUID
            ? crypto.randomUUID()
            : `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        window.sessionStorage.setItem(storageKey, id);
      }
    } catch {
      id = `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
    setSessionId(id);
  }, []);

  // Cart & Step ("grid" | "review")
  const [selectedSlots, setSelectedSlots] = useState<SelectedSlotItem[]>([]);
  const [step, setStep] = useState<"grid" | "review">("grid");

  // Customer Details (no number of players)
  const [customerName, setCustomerName] = useState("");
  const [customerMobile, setCustomerMobile] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");

  // Payment Screenshot & Terms
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState("");
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [hasReadTerms, setHasReadTerms] = useState(false);
  const [termsModalOpen, setTermsModalOpen] = useState(false);
  const termsBodyRef = useRef<HTMLDivElement>(null);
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
        setActiveHolds(json.activeHolds ?? []);
      }
    } catch (err) {
      console.error("Availability fetch error:", err);
    } finally {
      setLoadingSlots(false);
    }
  }, []);

  const releaseSessionHolds = useCallback(
    async (opts?: {
      courtId?: string;
      reservationDate?: string;
      startTime?: string;
      keepalive?: boolean;
    }) => {
      if (!sessionId) return;
      try {
        await fetch("/api/slot-holds", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          keepalive: opts?.keepalive,
          body: JSON.stringify({
            sessionId,
            courtId: opts?.courtId,
            reservationDate: opts?.reservationDate,
            startTime: opts?.startTime,
          }),
        });
      } catch {
        // Best-effort cleanup
      }
    },
    [sessionId]
  );

  const [draftLoaded, setDraftLoaded] = useState(false);

  // Restore booking draft if returning from /terms in the same tab
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem("ezdink_booking_draft");
      if (raw) {
        const draft = JSON.parse(raw) as {
          selectedDate?: string;
          selectedSlots?: SelectedSlotItem[];
          step?: "grid" | "review";
          customerName?: string;
          customerMobile?: string;
          customerEmail?: string;
        };
        if (draft.selectedDate && draft.selectedDate >= todayStr) {
          setSelectedDate(draft.selectedDate);
        }
        if (Array.isArray(draft.selectedSlots) && draft.selectedSlots.length > 0) {
          setSelectedSlots(draft.selectedSlots);
        }
        if (draft.customerName) setCustomerName(draft.customerName);
        if (draft.customerMobile) setCustomerMobile(draft.customerMobile);
        if (draft.customerEmail) setCustomerEmail(draft.customerEmail);
        if (
          draft.step === "review" &&
          Array.isArray(draft.selectedSlots) &&
          draft.selectedSlots.length > 0
        ) {
          setStep("review");
          requestAnimationFrame(() => {
            document
              .getElementById("reserve")
              ?.scrollIntoView({ behavior: "smooth", block: "start" });
          });
        }
      }
    } catch {
      // Ignore storage errors
    } finally {
      setDraftLoaded(true);
    }
  }, [todayStr]);

  // Persist booking draft while selecting or reviewing
  useEffect(() => {
    if (!draftLoaded) return;
    try {
      if (bookingSuccess || selectedSlots.length === 0) {
        window.sessionStorage.removeItem("ezdink_booking_draft");
        return;
      }
      window.sessionStorage.setItem(
        "ezdink_booking_draft",
        JSON.stringify({
          selectedDate,
          selectedSlots,
          step,
          customerName,
          customerMobile,
          customerEmail,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [
    draftLoaded,
    bookingSuccess,
    selectedDate,
    selectedSlots,
    step,
    customerName,
    customerMobile,
    customerEmail,
  ]);

  useEffect(() => {
    fetchAvailability(selectedDate);
  }, [selectedDate, fetchAvailability]);

  // Best-effort release of holds when user closes/leaves the tab
  useEffect(() => {
    if (!sessionId) return;
    const handlePageHide = () => {
      releaseSessionHolds({ keepalive: true });
    };
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [sessionId, releaseSessionHolds]);

  // Close conflict notice modal on Escape
  useEffect(() => {
    if (!conflictNotice) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setConflictNotice(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [conflictNotice]);

  useEffect(() => {
    if (!termsModalOpen) return;
    const raf = requestAnimationFrame(() => {
      const el = termsBodyRef.current;
      if (el && el.scrollHeight <= el.clientHeight + 24) {
        setHasReadTerms(true);
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [termsModalOpen]);

  useEffect(() => {
    if (!qrModalOpen && !termsModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setQrModalOpen(false);
        setTermsModalOpen(false);
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [qrModalOpen, termsModalOpen]);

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
        { event: "*", schema: "public", table: "slot_holds" },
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
      releaseSessionHolds();
      setSelectedSlots([]);
      setSelectedDate(nextStr);
    }
  }

  function getOtherCustomerHold(courtId: string, startTime: string): SlotHold | undefined {
    const nowMs = Date.now();
    return activeHolds.find(
      (h) =>
        h.court_id === courtId &&
        h.start_time === startTime &&
        h.session_id !== sessionId &&
        new Date(h.expires_at).getTime() > nowMs
    );
  }

  async function toggleSlot(
    court: Court,
    startTime: string,
    endTime: string,
    label: string,
    price: number
  ) {
    const key = `${court.id}|${startTime}`;
    const alreadySelected = selectedSlots.some((s) => s.key === key);

    if (alreadySelected) {
      setSelectedSlots((prev) => prev.filter((s) => s.key !== key));
      setActiveHolds((prev) =>
        prev.filter(
          (h) =>
            !(
              h.court_id === court.id &&
              h.start_time === startTime &&
              h.session_id === sessionId
            )
        )
      );
      void releaseSessionHolds({
        courtId: court.id,
        reservationDate: selectedDate,
        startTime,
      });
      return;
    }

    // Immediate client-side check if another customer is holding this slot
    const otherHold = getOtherCustomerHold(court.id, startTime);
    if (otherHold) {
      const remainingSeconds = Math.max(
        1,
        Math.ceil((new Date(otherHold.expires_at).getTime() - Date.now()) / 1000)
      );
      setConflictNotice({
        courtName: court.name,
        label,
        message:
          "Another customer is currently reviewing this time slot. Please choose another time slot or come back again within 5 minutes.",
        remainingSeconds,
      });
      return;
    }

    // Server-side atomic 5-minute hold
    if (sessionId) {
      setHoldingSlotKey(key);
      try {
        const res = await fetch("/api/slot-holds", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            courtId: court.id,
            reservationDate: selectedDate,
            startTime,
            endTime,
            sessionId,
          }),
        });
        const json = await res.json();

        if (res.status === 409) {
          setConflictNotice({
            courtName: court.name,
            label,
            message:
              json.error ||
              "Another customer is currently reviewing this time slot. Please choose another time slot or come back again within 5 minutes.",
            remainingSeconds: json.remainingSeconds,
          });
          await fetchAvailability(selectedDate);
          return;
        }

        if (res.ok && json.expiresAt) {
          setActiveHolds((prev) => [
            ...prev.filter(
              (h) => !(h.court_id === court.id && h.start_time === startTime)
            ),
            {
              court_id: court.id,
              reservation_date: selectedDate,
              start_time: startTime,
              end_time: endTime,
              session_id: sessionId,
              expires_at: json.expiresAt,
            },
          ]);
        }
      } catch {
        // Proceed gracefully if network hiccups; reservation submit still enforces server lock
      } finally {
        setHoldingSlotKey(null);
      }
    }

    setSelectedSlots((prev) => {
      if (prev.some((s) => s.key === key)) return prev;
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

  async function goToReviewStep() {
    if (selectedSlots.length === 0) return;

    // Refresh 5-minute holds on all selected slots before entering review
    if (sessionId) {
      for (const slot of selectedSlots) {
        try {
          const res = await fetch("/api/slot-holds", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              courtId: slot.courtId,
              reservationDate: selectedDate,
              startTime: slot.startTime,
              endTime: slot.endTime,
              sessionId,
            }),
          });
          if (res.status === 409) {
            const json = await res.json();
            setConflictNotice({
              courtName: slot.courtName,
              label: slot.label,
              message:
                json.error ||
                "Another customer is currently reviewing this time slot. Please choose another time slot or come back again within 5 minutes.",
              remainingSeconds: json.remainingSeconds,
            });
            setSelectedSlots((prev) =>
              prev.filter((item) => item.key !== slot.key)
            );
            await fetchAvailability(selectedDate);
            return;
          }
          const json = await res.json();
          if (res.ok && json.expiresAt) {
            setActiveHolds((prev) => [
              ...prev.filter(
                (h) =>
                  !(
                    h.court_id === slot.courtId &&
                    h.start_time === slot.startTime
                  )
              ),
              {
                court_id: slot.courtId,
                reservation_date: selectedDate,
                start_time: slot.startTime,
                end_time: slot.endTime,
                session_id: sessionId,
                expires_at: json.expiresAt,
              },
            ]);
          }
        } catch {
          // Non-blocking
        }
      }
    }

    setStep("review");
    requestAnimationFrame(() => {
      document
        .getElementById("reserve")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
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
    if (!agreedToTerms) {
      setSubmitError(
        "Please agree to the customer terms and conditions of EZ Dink Pickleball Hub."
      );
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("reservationDate", selectedDate);
      formData.append(
        "slots",
        JSON.stringify(
          selectedSlots.map((slot) => ({
            courtId: slot.courtId,
            startTime: slot.startTime,
            endTime: slot.endTime,
          }))
        )
      );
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
          json.error || "Failed to submit reservation. Please try again."
        );
        await fetchAvailability(selectedDate);
        setSubmitting(false);
        return;
      }

      setBookingSuccess({
        referenceCodes: [json.referenceCode],
        totalAmount: Number(json.totalAmount || totalAmount),
      });
      await fetchAvailability(selectedDate);
    } catch {
      setSubmitError("Network error while submitting. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function resetBooking() {
    void releaseSessionHolds();
    try {
      window.sessionStorage.removeItem("ezdink_booking_draft");
    } catch {
      // Ignore
    }
    setBookingSuccess(null);
    setSelectedSlots([]);
    setStep("grid");
    setCustomerName("");
    setCustomerMobile("");
    setCustomerEmail("");
    setReceiptFile(null);
    setReceiptPreviewUrl("");
    setAgreedToTerms(false);
    setHasReadTerms(false);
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

          <div className="mb-4 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm sm:text-base font-bold max-w-lg mx-auto">
            Notice: Copy this reference number or screenshot to track your
            status.
          </div>

          <div className="mb-6 p-4 rounded-2xl bg-blue-50 border border-blue-200 text-[#0F2557] text-sm font-semibold max-w-lg mx-auto">
            Confirmation sent to{" "}
            <span className="font-extrabold">{customerEmail}</span>. Please
            check your <span className="font-extrabold">email inbox</span> or{" "}
            <span className="font-extrabold">spam/junk folder</span> for your
            status updates.
          </div>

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
      className="scroll-mt-24 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20"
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
            <div className="relative pb-6 border-b border-stone-100">
              <div className="flex items-center justify-center gap-1.5 mb-2.5">
                <CalendarIcon className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <span className="text-xs font-extrabold tracking-wider text-[#0F2557] uppercase">
                  Select a Date
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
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
                  className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-xl border-2 border-blue-200 bg-blue-50/40 hover:bg-blue-50 font-bold text-[#0F2557] text-base shadow-2xs transition-colors"
                >
                  <CalendarIcon className="w-4 h-4 text-[#1D4ED8]" />
                  <span>
                    {selectedDate === todayStr
                      ? "Today"
                      : new Date(`${selectedDate}T00:00:00`).toLocaleDateString(
                          "en-US",
                          { month: "short", day: "numeric", year: "numeric" }
                        )}
                  </span>
                  <ChevronDown className="w-4 h-4 text-[#1D4ED8]" />
                </button>

                <button
                  type="button"
                  onClick={() => shiftDate(1)}
                  aria-label="Next day"
                  className="w-11 h-11 rounded-xl border border-stone-200 flex items-center justify-center text-stone-700 hover:bg-stone-50"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>

              {/* Calendar Popover */}
              {calendarOpen && (
                <div className="absolute left-1/2 -translate-x-1/2 top-22 z-30 w-[min(20rem,calc(100vw-2.5rem))] bg-white rounded-2xl border border-stone-200 shadow-xl p-4">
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
                            if (cell.dateStr !== selectedDate) {
                              void releaseSessionHolds();
                              setSelectedSlots([]);
                            }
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
                  <span className="w-3 h-3 rounded-xs bg-orange-100 border border-orange-300" />
                  In Review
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
                            const otherHold = getOtherCustomerHold(
                              court.id,
                              slot.startTime
                            );
                            const isChecking = holdingSlotKey === key;

                            return (
                              <button
                                key={court.id}
                                type="button"
                                disabled={isChecking}
                                onClick={() =>
                                  toggleSlot(
                                    court,
                                    slot.startTime,
                                    slot.endTime,
                                    slot.label,
                                    rate
                                  )
                                }
                                className={`col-span-4 h-11 rounded-xl font-extrabold text-xs sm:text-sm transition-all inline-flex items-center justify-center gap-1 ${
                                  isSelected
                                    ? "bg-[#0F2557] text-white shadow-sm ring-2 ring-blue-400"
                                    : otherHold
                                    ? "bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-300 text-[11px] uppercase tracking-wider"
                                    : "bg-blue-50/70 hover:bg-blue-100/80 text-[#1D4ED8] border border-blue-400/70"
                                }`}
                              >
                                {isChecking ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : isSelected ? (
                                  `✓ ₱${rate}`
                                ) : otherHold ? (
                                  "IN REVIEW"
                                ) : (
                                  `₱${rate}`
                                )}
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
                          onClick={() => {
                            setSelectedSlots((prev) =>
                              prev.filter((item) => item.key !== s.key)
                            );
                            setActiveHolds((prev) =>
                              prev.filter(
                                (h) =>
                                  !(
                                    h.court_id === s.courtId &&
                                    h.start_time === s.startTime &&
                                    h.session_id === sessionId
                                  )
                              )
                            );
                            void releaseSessionHolds({
                              courtId: s.courtId,
                              reservationDate: selectedDate,
                              startTime: s.startTime,
                            });
                          }}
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
              onClick={goToReviewStep}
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
                onClick={goToReviewStep}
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

          {/* Non-refundable notice & required Terms checkbox */}
          <div className="space-y-3 rounded-2xl bg-[#FAF9F5] border border-stone-200 p-4 sm:p-5">
            <p className="text-sm sm:text-base font-bold text-[#0F2557]">
              Note that once payment is sent and booking is confirmed, payment is
              non-refundable.
            </p>

            <label className="flex items-start gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                required
                checked={agreedToTerms}
                onChange={(e) => {
                  if (e.target.checked) {
                    if (!hasReadTerms) {
                      setTermsModalOpen(true);
                    } else {
                      setAgreedToTerms(true);
                    }
                  } else {
                    setAgreedToTerms(false);
                  }
                }}
                className="mt-0.5 w-5 h-5 rounded border-stone-300 text-[#1D4ED8] focus:ring-[#1D4ED8] accent-[#1D4ED8] shrink-0 cursor-pointer"
              />
              <span className="text-sm text-stone-700 leading-snug">
                I agree to the customer{" "}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    setTermsModalOpen(true);
                  }}
                  className="font-bold text-[#1D4ED8] underline hover:text-[#0F2557] cursor-pointer"
                >
                  terms and conditions
                </button>{" "}
                of EZ Dink Pickleball Hub
              </span>
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting || !receiptFile || !agreedToTerms}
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

      {/* Slot Conflict / Currently Reviewing Notice Modal */}
      {conflictNotice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Time Slot Currently Being Reviewed"
          onClick={() => setConflictNotice(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 sm:p-8 text-center"
          >
            <button
              type="button"
              onClick={() => setConflictNotice(null)}
              aria-label="Close notice"
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 flex items-center justify-center transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-16 h-16 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center mx-auto mb-4">
              <Clock className="w-8 h-8" />
            </div>

            <h3 className="text-xl font-black text-[#0F2557]">
              Slot Currently in Review
            </h3>
            <p className="text-xs font-bold uppercase tracking-wider text-orange-600 mt-1">
              {conflictNotice.courtName} • {conflictNotice.label}
            </p>

            <p className="text-sm sm:text-base text-stone-600 mt-4 leading-relaxed">
              {conflictNotice.message}
            </p>

            {conflictNotice.remainingSeconds &&
              conflictNotice.remainingSeconds > 0 && (
                <div className="mt-4 px-4 py-2.5 rounded-xl bg-orange-50 border border-orange-200 text-orange-800 text-xs sm:text-sm font-bold">
                  Estimated hold remaining:{" "}
                  {Math.ceil(conflictNotice.remainingSeconds / 60)}{" "}
                  {Math.ceil(conflictNotice.remainingSeconds / 60) === 1
                    ? "minute"
                    : "minutes"}
                </div>
              )}

            <button
              type="button"
              onClick={() => setConflictNotice(null)}
              className="mt-6 w-full bg-[#0F2557] hover:bg-[#1D4ED8] text-white font-bold text-sm sm:text-base py-3.5 px-6 rounded-xl transition-colors"
            >
              Choose Another Time Slot
            </button>
          </div>
        </div>
      )}

      {/* Terms & Conditions Modal */}
      {termsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="EZ Dink Pickleball Hub Court Booking Terms and Conditions"
          onClick={() => setTermsModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-2xl max-h-[88vh] bg-white rounded-3xl shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-stone-200 flex items-center justify-between gap-4 bg-[#0F2557] text-white shrink-0">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#93C5FD]">
                  EZ DINK PICKLEBALL HUB
                </p>
                <h3 className="text-lg sm:text-xl font-black tracking-tight mt-0.5">
                  Court Booking Terms &amp; Conditions
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTermsModalOpen(false)}
                aria-label="Close terms and conditions"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div
              ref={termsBodyRef}
              onScroll={(e) => {
                const el = e.currentTarget;
                if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) {
                  setHasReadTerms(true);
                }
              }}
              className="p-6 sm:p-8 overflow-y-auto space-y-5 text-sm text-stone-700 leading-relaxed"
            >
              <p>
                Please read these Terms &amp; Conditions carefully before
                proceeding with your reservation and payment. By making a
                reservation and completing payment through our online booking
                platform, you acknowledge that you have read, understood, and
                agreed to the following terms.
              </p>

              <div className="space-y-1.5">
                <h4 className="font-extrabold text-[#0F2557]">
                  1. BOOKING AND PAYMENT
                </h4>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    All court reservations must be made through our official
                    online booking platform.
                  </li>
                  <li>
                    Full payment is required to confirm and secure a
                    reservation.
                  </li>
                  <li>
                    A booking is considered confirmed only after successful
                    payment and receipt of booking confirmation.
                  </li>
                  <li>
                    Customers are responsible for ensuring that their selected
                    date, time, and court are correct before completing payment.
                  </li>
                  <li>Reservations are subject to availability.</li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-extrabold text-[#0F2557]">
                  2. CANCELLATIONS, REFUNDS AND RESCHEDULING
                </h4>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    All confirmed bookings are non-refundable and
                    non-transferable. Once payment has been successfully
                    completed, cancellations initiated by the customer will not
                    qualify for a refund.
                  </li>
                  <li>
                    Failure to show up for a reservation (no-show) will result
                    in forfeiture of the booking fee.
                  </li>
                  <li>
                    Customers who arrive late will not be entitled to an
                    extension of their reserved playing time. The reservation
                    will still end at the originally scheduled time.
                  </li>
                  <li>
                    Requests for rescheduling must be made at least [24 hours]
                    before the scheduled booking and are subject to management
                    approval and court availability.
                  </li>
                  <li>
                    Management reserves the right to cancel or reschedule
                    bookings due to unforeseen circumstances, facility issues,
                    unsafe playing conditions, or events beyond our reasonable
                    control. In such cases, customers will be offered an
                    appropriate alternative arrangement, such as rescheduling or
                    a refund, as applicable.
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-extrabold text-[#0F2557]">
                  3. ASSUMPTION OF RISK AND PERSONAL SAFETY
                </h4>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    Pickleball is a physical sporting activity that involves
                    inherent risks, including slips, falls, collisions, muscle
                    strains, sprains, and other injuries.
                  </li>
                  <li>
                    Customers acknowledge and voluntarily accept the ordinary
                    risks associated with participating in pickleball and using
                    the facility.
                  </li>
                  <li>
                    Customers are responsible for assessing their own physical
                    fitness and ensuring that they are physically capable of
                    participating.
                  </li>
                  <li>
                    Customers are encouraged to warm up properly and use
                    appropriate sports attire and footwear.
                  </li>
                  <li>
                    Customers must immediately inform management of any injury,
                    accident, or unsafe condition.
                  </li>
                  <li>
                    Our facility shall not be held responsible for injuries,
                    accidents, or damages arising from the ordinary risks of
                    gameplay or the customer&apos;s own actions, except where
                    liability cannot legally be excluded.
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-extrabold text-[#0F2557]">
                  4. PERSONAL BELONGINGS
                </h4>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    Customers are solely responsible for their personal
                    belongings, including but not limited to mobile phones,
                    wallets, bags, paddles, shoes, and other valuables.
                  </li>
                  <li>
                    Management shall not be responsible for any lost, misplaced,
                    stolen, or damaged personal belongings within the facility,
                    except where liability is imposed by applicable law.
                  </li>
                  <li>
                    Customers are advised not to leave valuables unattended.
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-extrabold text-[#0F2557]">
                  5. FACILITY RULES AND PROPER CONDUCT
                </h4>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    All customers and guests must observe proper conduct and
                    respect fellow players, staff, and other facility users.
                  </li>
                  <li>
                    Proper sports attire and appropriate non-marking court shoes
                    are required.
                  </li>
                  <li>
                    Running, roughhousing, fighting, abusive language,
                    harassment, and disruptive behavior are strictly prohibited.
                  </li>
                  <li>
                    Smoking, illegal substances, and intoxicated or disorderly
                    behavior are not permitted within the facility.
                  </li>
                  <li>
                    Customers must follow all instructions and safety guidelines
                    issued by management and staff.
                  </li>
                  <li>
                    Management reserves the right to refuse entry or remove any
                    individual who violates facility rules or behaves in a
                    manner that threatens the safety, comfort, or enjoyment of
                    others, without a refund where permitted by law.
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-extrabold text-[#0F2557]">
                  6. COURT USAGE AND TIME LIMITS
                </h4>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    Customers may only use the court during their confirmed
                    reservation period.
                  </li>
                  <li>
                    Playing time must end promptly at the scheduled reservation
                    time to accommodate subsequent bookings.
                  </li>
                  <li>
                    Customers must vacate the court promptly after their
                    session.
                  </li>
                  <li>
                    Customers are responsible for ensuring that their guests and
                    fellow players also follow facility rules.
                  </li>
                  <li>
                    Any additional playing time is subject to availability and
                    must be approved and paid for through management.
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-extrabold text-[#0F2557]">
                  7. DAMAGE TO PROPERTY AND EQUIPMENT
                </h4>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    Customers shall be held responsible for any damage to the
                    facility, court surfaces, equipment, furniture, or other
                    property caused by their intentional actions, misuse, or
                    negligence.
                  </li>
                  <li>
                    The cost of repair or replacement of damaged property may be
                    charged to the responsible customer.
                  </li>
                  <li>
                    Customers must immediately report any damage or malfunction
                    they notice during their visit.
                  </li>
                  <li>
                    Unauthorized movement, misuse, or removal of facility
                    equipment is prohibited.
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-extrabold text-[#0F2557]">
                  8. MINORS AND CHILDREN
                </h4>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    Minors must be accompanied or supervised by a responsible
                    adult.
                  </li>
                  <li>
                    Parents or guardians are responsible for the conduct,
                    safety, and supervision of the minors under their care.
                  </li>
                  <li>
                    Management reserves the right to restrict unsupervised
                    minors from using the facility.
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-extrabold text-[#0F2557]">
                  9. MANAGEMENT RIGHTS
                </h4>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    Management reserves the right to enforce facility rules and
                    take reasonable measures to maintain a safe, clean, and
                    enjoyable environment.
                  </li>
                  <li>
                    Management may refuse service to individuals who repeatedly
                    violate facility policies, engage in misconduct, or pose a
                    safety risk to others.
                  </li>
                  <li>
                    Management reserves the right to modify facility rules and
                    policies when necessary. Any material changes to booking
                    terms will be communicated to customers and will not
                    retroactively alter confirmed bookings unless required by
                    law.
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-extrabold text-[#0F2557]">
                  10. ACCEPTANCE OF TERMS
                </h4>
                <p>
                  By proceeding with an online reservation and completing
                  payment, the customer confirms that:
                </p>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    They have read and understood these Terms &amp; Conditions.
                  </li>
                  <li>
                    They agree to comply with all facility rules and policies.
                  </li>
                  <li>
                    They understand and accept the ordinary risks associated
                    with playing pickleball.
                  </li>
                  <li>
                    They understand the cancellation, no-show, and refund
                    policies.
                  </li>
                  <li>
                    They accept responsibility for the conduct of the guests
                    included in their reservation.
                  </li>
                </ul>
              </div>

              <p className="font-semibold text-[#0F2557] pt-2">
                Thank you for choosing our facility! We appreciate your
                cooperation in helping us maintain a safe, enjoyable, and
                welcoming environment for everyone.
              </p>
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-stone-200 bg-stone-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <span className="text-xs font-semibold text-amber-700">
                {!hasReadTerms
                  ? "Please scroll down to read all terms to proceed."
                  : "Thank you for reading the Terms & Conditions."}
              </span>
              <div className="flex items-center gap-3 ml-auto">
                <button
                  type="button"
                  onClick={() => setTermsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 text-sm font-bold text-stone-700 transition-colors"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={!hasReadTerms}
                  onClick={() => {
                    setAgreedToTerms(true);
                    setTermsModalOpen(false);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#0F2557] hover:bg-[#1D4ED8] disabled:bg-stone-300 disabled:text-stone-500 disabled:cursor-not-allowed text-white text-sm font-bold transition-colors"
                >
                  I Agree &amp; Close
                </button>
              </div>
            </div>
          </div>
        </div>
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
