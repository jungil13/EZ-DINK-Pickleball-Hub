import type {
  BlockedSlot,
  CourtAvailabilitySlot,
  OperatingHour,
  PricingRule,
} from "@/types/database";

export interface TimeSlotOption {
  startTime: string; // HH:MM:SS
  endTime: string; // HH:MM:SS
  label: string; // e.g., "06:00 AM - 07:00 AM"
  status: "available" | "booked" | "pending" | "unavailable";
  reason?: string;
}

export function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(":").map(Number);
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60)
    .toString()
    .padStart(2, "0");
  const m = (totalMinutes % 60).toString().padStart(2, "0");
  return `${h}:${m}:00`;
}

export function formatTime12h(timeStr: string): string {
  const [hRaw, mRaw] = timeStr.split(":").map(Number);
  const hNorm = hRaw % 24;
  const period = hNorm >= 12 ? "PM" : "AM";
  const h = hNorm % 12 === 0 ? 12 : hNorm % 12;
  const m = (mRaw ?? 0).toString().padStart(2, "0");
  return `${h}:${m} ${period}`;
}

export function getHourlyRateForSlot(params: {
  dateStr: string;
  startTime: string;
  courtId: string;
  pricingRules: PricingRule[];
}): number {
  const { dateStr, startTime, courtId, pricingRules } = params;
  const activeRules = pricingRules.filter((r) => r.is_active);

  const dateObj = new Date(`${dateStr}T00:00:00`);
  const dayOfWeek = dateObj.getDay();
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
  const slotMinutes = timeToMinutes(startTime);

  // 1. Special date rule (court-specific first, then general)
  const specialRule =
    activeRules.find(
      (r) =>
        r.rule_type === "special" &&
        r.specific_date === dateStr &&
        r.court_id === courtId
    ) ||
    activeRules.find(
      (r) =>
        r.rule_type === "special" &&
        r.specific_date === dateStr &&
        !r.court_id
    );
  if (specialRule) return Number(specialRule.hourly_rate);

  // 2. Peak time rule matching slot time
  const peakRule = activeRules.find((r) => {
    if (r.rule_type !== "peak") return false;
    if (r.court_id && r.court_id !== courtId) return false;
    if (!r.start_time || !r.end_time) return false;
    const startM = timeToMinutes(r.start_time);
    let endM = timeToMinutes(r.end_time);
    if (endM <= startM) endM += 24 * 60;
    return slotMinutes >= startM && slotMinutes < endM;
  });
  if (peakRule) return Number(peakRule.hourly_rate);

  // 3. Weekend or Weekday rule (court-specific first, then general)
  const targetType = isWeekend ? "weekend" : "weekday";
  const dayRule =
    activeRules.find(
      (r) => r.rule_type === targetType && r.court_id === courtId
    ) || activeRules.find((r) => r.rule_type === targetType && !r.court_id);

  if (dayRule) return Number(dayRule.hourly_rate);

  return slotMinutes >= 17 * 60 ? 500 : 400;
}

export function generateTimeSlotsForCourt(params: {
  dateStr: string;
  courtId: string;
  operatingHours: OperatingHour[];
  blockedSlots: BlockedSlot[];
  reservations: CourtAvailabilitySlot[];
  durationMinutes?: number;
  now?: Date;
}): TimeSlotOption[] {
  const {
    dateStr,
    courtId,
    operatingHours,
    blockedSlots,
    reservations,
    durationMinutes,
    now = new Date(),
  } = params;

  const dateObj = new Date(`${dateStr}T00:00:00`);
  const dayOfWeek = dateObj.getDay();
  const dayConfig = operatingHours.find((oh) => oh.day_of_week === dayOfWeek);

  if (!dayConfig || !dayConfig.is_open) {
    return [];
  }

  // Check if entire day is blocked for all courts or this court
  const fullDayBlock = blockedSlots.find(
    (b) =>
      b.blocked_date === dateStr &&
      (b.court_id === null || b.court_id === courtId) &&
      !b.start_time
  );
  if (fullDayBlock) {
    return [];
  }

  const openMin = timeToMinutes(dayConfig.open_time);
  let closeMin = timeToMinutes(dayConfig.close_time);
  if (closeMin <= openMin) {
    closeMin += 24 * 60;
  }
  const interval = dayConfig.slot_interval_minutes || 60;
  const duration = durationMinutes || dayConfig.default_duration_minutes || 60;

  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;
  const isToday = dateStr === todayStr;
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const courtReservations = reservations.filter((r) => r.court_id === courtId);
  const courtBlocks = blockedSlots.filter(
    (b) =>
      b.blocked_date === dateStr &&
      (b.court_id === null || b.court_id === courtId) &&
      b.start_time &&
      b.end_time
  );

  const slots: TimeSlotOption[] = [];

  for (let start = openMin; start + duration <= closeMin; start += interval) {
    const end = start + duration;
    const startTime = minutesToTime(start);
    const endTime = minutesToTime(end);
    const label = `${formatTime12h(startTime)} - ${formatTime12h(endTime)}`;

    // Past time today
    if (isToday && start <= currentMinutes + 15) {
      slots.push({
        startTime,
        endTime,
        label,
        status: "unavailable",
        reason: "Past time",
      });
      continue;
    }

    // Blocked slot
    const blocked = courtBlocks.find((b) => {
      const bStart = timeToMinutes(b.start_time!);
      const bEnd = timeToMinutes(b.end_time!);
      return bStart < end && bEnd > start;
    });

    if (blocked) {
      slots.push({
        startTime,
        endTime,
        label,
        status: "unavailable",
        reason: blocked.reason || "Blocked",
      });
      continue;
    }

    // Existing reservation
    const overlapping = courtReservations.find((r) => {
      const rStart = timeToMinutes(r.start_time);
      const rEnd = timeToMinutes(r.end_time);
      return rStart < end && rEnd > start;
    });

    if (overlapping) {
      slots.push({
        startTime,
        endTime,
        label,
        status:
          overlapping.status === "pending_verification" ? "pending" : "booked",
        reason:
          overlapping.status === "pending_verification"
            ? "Pending Verification"
            : "Booked",
      });
      continue;
    }

    slots.push({
      startTime,
      endTime,
      label,
      status: "available",
    });
  }

  return slots;
}

export function generateReferenceCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "EZD-";
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export function formatCurrency(amount: number): string {
  return `₱${Number(amount).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
