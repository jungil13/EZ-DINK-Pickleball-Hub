import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient, isSupabaseConfigured } from "@/lib/supabase/server";
import {
  generateReferenceCode,
  getHourlyRateForSlot,
  timeToMinutes,
} from "@/lib/pricing";
import { checkRateLimit } from "@/lib/rate-limit";
import { sendReservationEmail } from "@/lib/email";
import {
  computeFileSha256,
  detectImageMimeFromBytes,
  isSameOriginRequest,
} from "@/lib/security";
import type { PricingRule, Court } from "@/types/database";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);
const MIN_FILE_SIZE_BYTES = 5 * 1024; // 5KB minimum to reject empty/fake stubs
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

const slotItemSchema = z.object({
  courtId: z.string().uuid("Invalid court selected."),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Invalid start time."),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Invalid end time."),
});

const reservationSchema = z.object({
  courtId: z.string().uuid("Invalid court selected.").optional(),
  reservationDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid reservation date."),
  startTime: z
    .string()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/, "Invalid start time.")
    .optional(),
  endTime: z
    .string()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/, "Invalid end time.")
    .optional(),
  durationMinutes: z.coerce.number().int().min(30).max(240).optional(),
  slots: z.array(slotItemSchema).min(1).max(20).optional(),
  customerName: z.string().trim().min(2, "Full name is required.").max(100),
  customerMobile: z
    .string()
    .trim()
    .min(7, "Valid mobile number is required.")
    .max(25),
  customerEmail: z.string().trim().email("Valid email address is required."),
  numberOfPlayers: z.coerce.number().int().min(1).max(12).optional().default(4),
  ocrAmount: z.coerce.number().optional().nullable(),
  ocrReference: z.string().trim().max(100).optional().nullable(),
  ocrRawText: z.string().max(2000).optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    if (!isSameOriginRequest(request)) {
      return NextResponse.json(
        { error: "Forbidden cross-origin request." },
        { status: 403 }
      );
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Database is not configured yet. Please configure Supabase." },
        { status: 503 }
      );
    }

    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";
    const rl = checkRateLimit({
      key: `reserve:${ip}`,
      maxRequests: 8,
      windowMs: 60 * 1000,
    });

    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: `Too many reservation attempts. Please try again in ${rl.retryAfterSeconds} seconds.`,
        },
        { status: 429 }
      );
    }

    const formData = await request.formData();
    const receiptFile = formData.get("receipt");

    if (!(receiptFile instanceof File) || receiptFile.size === 0) {
      return NextResponse.json(
        { error: "Please upload your payment screenshot." },
        { status: 400 }
      );
    }

    if (!ALLOWED_MIME_TYPES.has(receiptFile.type)) {
      return NextResponse.json(
        { error: "Only JPG, PNG, and WEBP payment screenshots are accepted." },
        { status: 400 }
      );
    }

    if (receiptFile.size < MIN_FILE_SIZE_BYTES) {
      return NextResponse.json(
        {
          error:
            "Uploaded file is too small to be a valid payment screenshot.",
        },
        { status: 400 }
      );
    }

    if (receiptFile.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "Payment screenshot must be 5MB or smaller." },
        { status: 400 }
      );
    }

    const receiptBuffer = Buffer.from(await receiptFile.arrayBuffer());
    const detectedMime = detectImageMimeFromBytes(receiptBuffer);
    if (!detectedMime) {
      return NextResponse.json(
        {
          error:
            "Invalid image file. Please upload a genuine JPG, PNG, or WEBP screenshot.",
        },
        { status: 400 }
      );
    }

    const receiptHash = computeFileSha256(receiptBuffer);

    const rawSlots = formData.get("slots");
    let parsedSlotsInput: unknown = undefined;
    if (typeof rawSlots === "string" && rawSlots.trim()) {
      try {
        parsedSlotsInput = JSON.parse(rawSlots);
      } catch {
        return NextResponse.json(
          { error: "Invalid slots format." },
          { status: 400 }
        );
      }
    }

    const parsed = reservationSchema.safeParse({
      courtId: formData.get("courtId") || undefined,
      reservationDate: formData.get("reservationDate"),
      startTime: formData.get("startTime") || undefined,
      endTime: formData.get("endTime") || undefined,
      durationMinutes: formData.get("durationMinutes") || undefined,
      slots: parsedSlotsInput,
      customerName: formData.get("customerName"),
      customerMobile: formData.get("customerMobile"),
      customerEmail: formData.get("customerEmail"),
      numberOfPlayers: formData.get("numberOfPlayers") || 4,
      ocrAmount: formData.get("ocrAmount") || null,
      ocrReference: formData.get("ocrReference") || null,
      ocrRawText: formData.get("ocrRawText") || null,
    });

    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message || "Invalid reservation details.";
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const data = parsed.data;
    const requestedSlots =
      data.slots && data.slots.length > 0
        ? data.slots
        : data.courtId && data.startTime && data.endTime
        ? [
            {
              courtId: data.courtId,
              startTime: data.startTime,
              endTime: data.endTime,
            },
          ]
        : [];

    if (requestedSlots.length === 0) {
      return NextResponse.json(
        { error: "Please select at least one time slot." },
        { status: 400 }
      );
    }

    // Prevent past dates
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(
      today.getMonth() + 1
    ).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    if (data.reservationDate < todayStr) {
      return NextResponse.json(
        { error: "Cannot book a date in the past." },
        { status: 400 }
      );
    }

    const adminClient = createAdminClient();

    // Fetch authoritative courts, pricing rules, and site settings once
    const uniqueCourtIds = [...new Set(requestedSlots.map((s) => s.courtId))];
    const [{ data: courtsData }, { data: rulesData }, { data: siteSettings }] =
      await Promise.all([
        adminClient
          .from("courts")
          .select("*")
          .in("id", uniqueCourtIds)
          .eq("is_active", true),
        adminClient.from("pricing_rules").select("*").eq("is_active", true),
        adminClient.from("site_settings").select("*").limit(1).single(),
      ]);

    const courtMap = new Map(
      ((courtsData ?? []) as Court[]).map((c) => [c.id, c])
    );

    const preparedSlots: Array<{
      courtId: string;
      courtName: string;
      startTime: string;
      endTime: string;
      durationMinutes: number;
      hourlyRate: number;
      slotAmount: number;
    }> = [];

    for (const s of requestedSlots) {
      const court = courtMap.get(s.courtId);
      if (!court) {
        return NextResponse.json(
          { error: "Selected court is currently unavailable." },
          { status: 400 }
        );
      }
      const startTimeNorm =
        s.startTime.length === 5 ? `${s.startTime}:00` : s.startTime;
      const endTimeNorm =
        s.endTime.length === 5 ? `${s.endTime}:00` : s.endTime;

      const startMin = timeToMinutes(startTimeNorm);
      let endMin = timeToMinutes(endTimeNorm);
      if (endMin === 0 && startMin > 0) {
        endMin = 24 * 60;
      }
      const actualDuration = endMin - startMin;
      if (actualDuration <= 0) {
        return NextResponse.json(
          { error: "Invalid time slot range." },
          { status: 400 }
        );
      }

      const hourlyRate = getHourlyRateForSlot({
        dateStr: data.reservationDate,
        startTime: startTimeNorm,
        courtId: s.courtId,
        pricingRules: (rulesData ?? []) as PricingRule[],
      });
      const slotAmount = Number(((hourlyRate * actualDuration) / 60).toFixed(2));

      preparedSlots.push({
        courtId: s.courtId,
        courtName: court.name,
        startTime: startTimeNorm,
        endTime: endTimeNorm,
        durationMinutes: actualDuration,
        hourlyRate,
        slotAmount,
      });
    }

    const totalAmount = Number(
      preparedSlots.reduce((sum, s) => sum + s.slotAmount, 0).toFixed(2)
    );
    const referenceCode = generateReferenceCode();

    // Upload payment screenshot once to private bucket using verified binary MIME type
    const ext =
      detectedMime === "image/png"
        ? "png"
        : detectedMime === "image/webp"
        ? "webp"
        : "jpg";
    const storagePath = `${data.reservationDate}/${referenceCode}-${Date.now()}.${ext}`;

    const { error: uploadError } = await adminClient.storage
      .from("payment-receipts")
      .upload(storagePath, receiptBuffer, {
        contentType: detectedMime,
        upsert: false,
      });

    if (uploadError) {
      console.error("Receipt upload error:", uploadError);
      return NextResponse.json(
        { error: "Failed to upload payment screenshot. Please try again." },
        { status: 500 }
      );
    }

    const createdReservationIds: string[] = [];
    const createdPaymentIds: string[] = [];

    for (let i = 0; i < preparedSlots.length; i++) {
      const slot = preparedSlots[i];
      const slotRefCode =
        i === 0 ? referenceCode : `${referenceCode}-${i + 1}`;

      const { data: rpcResult, error: rpcError } = await adminClient.rpc(
        "create_reservation_with_payment",
        {
          p_reference_code: slotRefCode,
          p_court_id: slot.courtId,
          p_reservation_date: data.reservationDate,
          p_start_time: slot.startTime,
          p_end_time: slot.endTime,
          p_duration_minutes: slot.durationMinutes,
          p_customer_name: data.customerName,
          p_customer_mobile: data.customerMobile,
          p_customer_email: data.customerEmail,
          p_number_of_players: data.numberOfPlayers,
          p_hourly_rate: slot.hourlyRate,
          p_total_amount: slot.slotAmount,
          p_receipt_storage_path: storagePath,
          p_ocr_amount: data.ocrAmount ?? null,
          p_ocr_reference: data.ocrReference ?? null,
          p_ocr_raw_text: data.ocrRawText ?? null,
        }
      );

      if (rpcError) {
        // Roll back any already-created slots from this batch and clean up receipt
        if (createdReservationIds.length > 0) {
          await adminClient
            .from("reservations")
            .delete()
            .in("id", createdReservationIds);
        }
        await adminClient.storage.from("payment-receipts").remove([storagePath]);
        return NextResponse.json(
          {
            error:
              rpcError.message ||
              `${slot.courtName} slot is no longer available.`,
          },
          { status: 409 }
        );
      }

      if (rpcResult?.reservation_id) {
        createdReservationIds.push(rpcResult.reservation_id);
      }
      if (rpcResult?.payment_id) {
        createdPaymentIds.push(rpcResult.payment_id);
      }
    }

    // Save receipt SHA-256 hash
    if (createdPaymentIds.length > 0) {
      await adminClient
        .from("payments")
        .update({ receipt_hash: receiptHash })
        .in("id", createdPaymentIds);
    }

    // Release temporary slot holds for all booked slots
    await Promise.all(
      preparedSlots.map((slot) =>
        adminClient
          .from("slot_holds")
          .delete()
          .eq("court_id", slot.courtId)
          .eq("reservation_date", data.reservationDate)
          .eq("start_time", slot.startTime)
      )
    );

    // Send 1 combined email to customer and 1 to admin
    const emailEnabled = siteSettings?.email_notifications_enabled !== false;
    let customerEmailResult: {
      sent: boolean;
      provider?: string;
      error?: string;
    } | null = null;

    if (emailEnabled) {
      const adminEmail =
        siteSettings?.admin_notification_email ||
        process.env.ADMIN_NOTIFICATION_EMAIL;
      const firstSlot = preparedSlots[0];
      const combinedCourtNames = [
        ...new Set(preparedSlots.map((s) => s.courtName)),
      ].join(", ");

      const [custRes] = await Promise.all([
        sendReservationEmail({
          to: data.customerEmail,
          eventType: "reservation_submitted",
          referenceCode,
          customerName: data.customerName,
          courtName: combinedCourtNames,
          reservationDate: data.reservationDate,
          startTime: firstSlot.startTime,
          endTime: firstSlot.endTime,
          totalAmount,
          numberOfPlayers: data.numberOfPlayers,
          slots: preparedSlots.map((s) => ({
            courtName: s.courtName,
            startTime: s.startTime,
            endTime: s.endTime,
          })),
        }),
        adminEmail
          ? sendReservationEmail({
              to: adminEmail,
              eventType: "admin_new_reservation",
              referenceCode,
              customerName: data.customerName,
              courtName: combinedCourtNames,
              reservationDate: data.reservationDate,
              startTime: firstSlot.startTime,
              endTime: firstSlot.endTime,
              totalAmount,
              slots: preparedSlots.map((s) => ({
                courtName: s.courtName,
                startTime: s.startTime,
                endTime: s.endTime,
              })),
            })
          : Promise.resolve(null),
      ]);
      customerEmailResult = custRes;
    }

    return NextResponse.json(
      {
        success: true,
        referenceCode,
        reservationId: createdReservationIds[0],
        reservationIds: createdReservationIds,
        totalAmount,
        emailSent: customerEmailResult?.sent ?? false,
        emailError: customerEmailResult?.error ?? null,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/reservations error:", err);
    return NextResponse.json(
      { error: "An unexpected error occurred while submitting your booking." },
      { status: 500 }
    );
  }
}
