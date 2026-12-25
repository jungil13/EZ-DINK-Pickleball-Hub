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

const reservationSchema = z.object({
  courtId: z.string().uuid("Invalid court selected."),
  reservationDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid reservation date."),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Invalid start time."),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Invalid end time."),
  durationMinutes: z.coerce.number().int().min(30).max(240),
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

    const parsed = reservationSchema.safeParse({
      courtId: formData.get("courtId"),
      reservationDate: formData.get("reservationDate"),
      startTime: formData.get("startTime"),
      endTime: formData.get("endTime"),
      durationMinutes: formData.get("durationMinutes"),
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
    const startTimeNorm =
      data.startTime.length === 5 ? `${data.startTime}:00` : data.startTime;
    const endTimeNorm =
      data.endTime.length === 5 ? `${data.endTime}:00` : data.endTime;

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

    const adminClient = createAdminClient();

    // Prevent reusing the exact same payment screenshot from another reservation
    const { data: existingReceipts } = await adminClient
      .from("payments")
      .select("id, verification_status, created_at, reservations(customer_email)")
      .eq("receipt_hash", receiptHash)
      .in("verification_status", ["pending", "verified"])
      .limit(5);

    if (existingReceipts && existingReceipts.length > 0) {
      const twoMinutesAgo = Date.now() - 2 * 60 * 1000;
      const isReused = existingReceipts.some((row) => {
        if (row.verification_status === "verified") return true;
        const resObj = Array.isArray(row.reservations)
          ? row.reservations[0]
          : row.reservations;
        const sameEmail =
          resObj?.customer_email?.toLowerCase() ===
          data.customerEmail.toLowerCase();
        const createdMs = new Date(row.created_at).getTime();
        return !sameEmail || createdMs < twoMinutesAgo;
      });

      if (isReused) {
        return NextResponse.json(
          {
            error:
              "This payment screenshot has already been used for another reservation. Please upload a new, genuine payment receipt.",
          },
          { status: 409 }
        );
      }
    }

    // Fetch authoritative court & pricing rules
    const [{ data: courtData }, { data: rulesData }, { data: siteSettings }] =
      await Promise.all([
        adminClient
          .from("courts")
          .select("*")
          .eq("id", data.courtId)
          .single(),
        adminClient.from("pricing_rules").select("*").eq("is_active", true),
        adminClient.from("site_settings").select("*").limit(1).single(),
      ]);

    const court = courtData as Court | null;
    if (!court || !court.is_active) {
      return NextResponse.json(
        { error: "Selected court is currently unavailable." },
        { status: 400 }
      );
    }

    const hourlyRate = getHourlyRateForSlot({
      dateStr: data.reservationDate,
      startTime: startTimeNorm,
      courtId: data.courtId,
      pricingRules: (rulesData ?? []) as PricingRule[],
    });

    const totalAmount = Number(
      ((hourlyRate * actualDuration) / 60).toFixed(2)
    );
    const referenceCode = generateReferenceCode();

    // Upload payment screenshot to private bucket using verified binary MIME type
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

    // Atomically create reservation + payment
    const { data: rpcResult, error: rpcError } = await adminClient.rpc(
      "create_reservation_with_payment",
      {
        p_reference_code: referenceCode,
        p_court_id: data.courtId,
        p_reservation_date: data.reservationDate,
        p_start_time: startTimeNorm,
        p_end_time: endTimeNorm,
        p_duration_minutes: actualDuration,
        p_customer_name: data.customerName,
        p_customer_mobile: data.customerMobile,
        p_customer_email: data.customerEmail,
        p_number_of_players: data.numberOfPlayers,
        p_hourly_rate: hourlyRate,
        p_total_amount: totalAmount,
        p_receipt_storage_path: storagePath,
        p_ocr_amount: data.ocrAmount ?? null,
        p_ocr_reference: data.ocrReference ?? null,
        p_ocr_raw_text: data.ocrRawText ?? null,
      }
    );

    if (rpcError) {
      // Clean up orphaned receipt
      await adminClient.storage.from("payment-receipts").remove([storagePath]);
      return NextResponse.json(
        { error: rpcError.message || "Selected slot is no longer available." },
        { status: 409 }
      );
    }

    // Save receipt SHA-256 hash for duplicate/fake-receipt detection
    if (rpcResult?.payment_id) {
      await adminClient
        .from("payments")
        .update({ receipt_hash: receiptHash })
        .eq("id", rpcResult.payment_id);
    }

    // Release any temporary slot hold now that the reservation is submitted
    await adminClient
      .from("slot_holds")
      .delete()
      .eq("court_id", data.courtId)
      .eq("reservation_date", data.reservationDate)
      .eq("start_time", startTimeNorm);

    // Send emails (non-blocking for user response)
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

      const [custRes] = await Promise.all([
        sendReservationEmail({
          to: data.customerEmail,
          eventType: "reservation_submitted",
          referenceCode,
          customerName: data.customerName,
          courtName: court.name,
          reservationDate: data.reservationDate,
          startTime: startTimeNorm,
          endTime: endTimeNorm,
          totalAmount,
          numberOfPlayers: data.numberOfPlayers,
        }),
        adminEmail
          ? sendReservationEmail({
              to: adminEmail,
              eventType: "admin_new_reservation",
              referenceCode,
              customerName: data.customerName,
              courtName: court.name,
              reservationDate: data.reservationDate,
              startTime: startTimeNorm,
              endTime: endTimeNorm,
              totalAmount,
            })
          : Promise.resolve(null),
      ]);
      customerEmailResult = custRes;
    }

    return NextResponse.json(
      {
        success: true,
        referenceCode,
        reservationId: rpcResult?.reservation_id,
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
