import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getAuthenticatedAdmin,
  logAdminAction,
} from "@/lib/supabase/admin-auth";
import { createAdminClient } from "@/lib/supabase/server";
import { sendReservationEmail, type EmailEventType } from "@/lib/email";
import { isSameOriginRequest } from "@/lib/security";

const actionSchema = z.object({
  reservationId: z.string().uuid(),
  action: z.enum([
    "confirm_payment",
    "reject_payment",
    "cancel",
    "reschedule",
  ]),
  adminNotes: z.string().max(500).optional(),
  newDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  newStartTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  newEndTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  newCourtId: z.string().uuid().optional(),
});

export async function GET() {
  try {
    const admin = await getAuthenticatedAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const adminClient = createAdminClient();
    const { data, error } = await adminClient
      .from("reservations")
      .select("*, courts(id, name), payments(*)")
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      return NextResponse.json(
        { error: "Failed to fetch reservations." },
        { status: 500 }
      );
    }

    return NextResponse.json({ reservations: data ?? [] });
  } catch (err) {
    console.error("GET /api/admin/reservations error:", err);
    return NextResponse.json(
      { error: "Failed to fetch reservations." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    if (!isSameOriginRequest(request)) {
      return NextResponse.json(
        { error: "Forbidden cross-origin request." },
        { status: 403 }
      );
    }

    const admin = await getAuthenticatedAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request." },
        { status: 400 }
      );
    }

    const {
      reservationId,
      action,
      adminNotes,
      newDate,
      newStartTime,
      newEndTime,
      newCourtId,
    } = parsed.data;

    const adminClient = createAdminClient();
    const { data: existing } = await adminClient
      .from("reservations")
      .select("*, courts(name)")
      .eq("id", reservationId)
      .single();

    if (!existing) {
      return NextResponse.json(
        { error: "Reservation not found." },
        { status: 404 }
      );
    }

    let emailEvent: EmailEventType | null = null;
    let updatedDate = existing.reservation_date;
    let updatedStart = existing.start_time;
    let updatedEnd = existing.end_time;
    let updatedCourtName = existing.courts?.name || "Court";

    if (action === "confirm_payment") {
      await adminClient
        .from("reservations")
        .update({
          status: "confirmed",
          admin_notes: adminNotes ?? existing.admin_notes,
          updated_at: new Date().toISOString(),
        })
        .eq("id", reservationId);

      await adminClient
        .from("payments")
        .update({
          verification_status: "verified",
          verified_by: admin.id,
          verified_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("reservation_id", reservationId);

      emailEvent = "payment_confirmed";
    } else if (action === "reject_payment") {
      await adminClient
        .from("reservations")
        .update({
          status: "rejected",
          admin_notes: adminNotes || "Payment could not be verified.",
          updated_at: new Date().toISOString(),
        })
        .eq("id", reservationId);

      await adminClient
        .from("payments")
        .update({
          verification_status: "rejected",
          verified_by: admin.id,
          verified_at: new Date().toISOString(),
          rejection_reason: adminNotes || "Payment could not be verified.",
          updated_at: new Date().toISOString(),
        })
        .eq("reservation_id", reservationId);

      emailEvent = "payment_rejected";
    } else if (action === "cancel") {
      await adminClient
        .from("reservations")
        .update({
          status: "cancelled",
          admin_notes: adminNotes ?? existing.admin_notes,
          updated_at: new Date().toISOString(),
        })
        .eq("id", reservationId);

      emailEvent = "reservation_cancelled";
    } else if (action === "reschedule") {
      if (!newDate || !newStartTime || !newEndTime) {
        return NextResponse.json(
          { error: "New date, start time, and end time are required." },
          { status: 400 }
        );
      }
      const targetCourtId = newCourtId || existing.court_id;
      const normStart =
        newStartTime.length === 5 ? `${newStartTime}:00` : newStartTime;
      const normEnd = newEndTime.length === 5 ? `${newEndTime}:00` : newEndTime;

      // Check for overlaps before rescheduling
      const { data: overlaps } = await adminClient
        .from("reservations")
        .select("id")
        .eq("court_id", targetCourtId)
        .eq("reservation_date", newDate)
        .neq("id", reservationId)
        .in("status", ["pending_verification", "confirmed"])
        .lt("start_time", normEnd)
        .gt("end_time", normStart);

      if (overlaps && overlaps.length > 0) {
        return NextResponse.json(
          { error: "Target time slot already has an active reservation." },
          { status: 409 }
        );
      }

      await adminClient
        .from("reservations")
        .update({
          court_id: targetCourtId,
          reservation_date: newDate,
          start_time: normStart,
          end_time: normEnd,
          admin_notes: adminNotes ?? existing.admin_notes,
          updated_at: new Date().toISOString(),
        })
        .eq("id", reservationId);

      const { data: newCourt } = await adminClient
        .from("courts")
        .select("name")
        .eq("id", targetCourtId)
        .single();

      updatedDate = newDate;
      updatedStart = normStart;
      updatedEnd = normEnd;
      updatedCourtName = newCourt?.name || updatedCourtName;
      emailEvent = "reservation_rescheduled";
    }

    await logAdminAction({
      adminId: admin.id,
      adminEmail: admin.email,
      action,
      entityType: "reservation",
      entityId: reservationId,
      details: { reference_code: existing.reference_code, adminNotes },
    });

    const { data: siteSettings } = await adminClient
      .from("site_settings")
      .select("email_notifications_enabled")
      .limit(1)
      .single();

    let emailResult: { sent: boolean; provider?: string; error?: string } | null =
      null;
    if (emailEvent && siteSettings?.email_notifications_enabled !== false) {
      emailResult = await sendReservationEmail({
        to: existing.customer_email,
        eventType: emailEvent,
        referenceCode: existing.reference_code,
        customerName: existing.customer_name,
        courtName: updatedCourtName,
        reservationDate: updatedDate,
        startTime: updatedStart,
        endTime: updatedEnd,
        totalAmount: Number(existing.total_amount),
        reason: adminNotes,
      });
    }

    return NextResponse.json({
      success: true,
      emailSent: emailResult?.sent ?? false,
      emailError: emailResult?.error ?? null,
    });
  } catch (err) {
    console.error("PATCH /api/admin/reservations error:", err);
    return NextResponse.json(
      { error: "Failed to update reservation." },
      { status: 500 }
    );
  }
}
