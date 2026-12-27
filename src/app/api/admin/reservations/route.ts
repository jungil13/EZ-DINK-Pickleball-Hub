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
    "move_to_trash",
    "restore",
  ]),
  adminNotes: z.string().max(500).optional(),
  newDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  newStartTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  newEndTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  newCourtId: z.string().uuid().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const admin = await getAuthenticatedAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const showTrashed =
      request.nextUrl.searchParams.get("trashed") === "true";

    const adminClient = createAdminClient();
    let query = adminClient
      .from("reservations")
      .select("*, courts(id, name), payments(*)")
      .order(showTrashed ? "deleted_at" : "created_at", { ascending: false })
      .limit(200);

    query = showTrashed
      ? query.not("deleted_at", "is", null)
      : query.is("deleted_at", null);

    const { data, error } = await query;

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

    const baseRef = String(existing.reference_code).replace(/-\d+$/, "");
    const { data: groupRows } = await adminClient
      .from("reservations")
      .select("*, courts(name)")
      .or(`reference_code.eq.${baseRef},reference_code.like.${baseRef}-%`)
      .order("start_time", { ascending: true });

    const groupList =
      groupRows && groupRows.length > 0 ? groupRows : [existing];
    const groupIds = groupList.map((row) => row.id);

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
        .in("id", groupIds);

      await adminClient
        .from("payments")
        .update({
          verification_status: "verified",
          verified_by: admin.id,
          verified_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .in("reservation_id", groupIds);

      emailEvent = "payment_confirmed";
    } else if (action === "reject_payment") {
      await adminClient
        .from("reservations")
        .update({
          status: "rejected",
          admin_notes: adminNotes || "Payment could not be verified.",
          updated_at: new Date().toISOString(),
        })
        .in("id", groupIds);

      await adminClient
        .from("payments")
        .update({
          verification_status: "rejected",
          verified_by: admin.id,
          verified_at: new Date().toISOString(),
          rejection_reason: adminNotes || "Payment could not be verified.",
          updated_at: new Date().toISOString(),
        })
        .in("reservation_id", groupIds);

      emailEvent = "payment_rejected";
    } else if (action === "cancel") {
      await adminClient
        .from("reservations")
        .update({
          status: "cancelled",
          admin_notes: adminNotes ?? existing.admin_notes,
          updated_at: new Date().toISOString(),
        })
        .in("id", groupIds);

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
    } else if (action === "move_to_trash") {
      const { error: trashError } = await adminClient
        .from("reservations")
        .update({
          deleted_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .in("id", groupIds);

      if (trashError) {
        return NextResponse.json(
          { error: trashError.message || "Failed to move booking to trash." },
          { status: 500 }
        );
      }
    } else if (action === "restore") {
      const { error: restoreError } = await adminClient
        .from("reservations")
        .update({
          deleted_at: null,
          updated_at: new Date().toISOString(),
        })
        .in("id", groupIds);

      if (restoreError) {
        return NextResponse.json(
          { error: restoreError.message || "Failed to restore booking." },
          { status: 500 }
        );
      }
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
      const isGroupAction = action !== "reschedule" && groupList.length > 1;
      const emailTotal = isGroupAction
        ? groupList.reduce(
            (sum, row) => sum + Number(row.total_amount || 0),
            0
          )
        : Number(existing.total_amount);
      const emailCourtName = isGroupAction
        ? [
            ...new Set(
              groupList.map((row) => row.courts?.name || "Court")
            ),
          ].join(", ")
        : updatedCourtName;

      emailResult = await sendReservationEmail({
        to: existing.customer_email,
        eventType: emailEvent,
        referenceCode: baseRef,
        customerName: existing.customer_name,
        courtName: emailCourtName,
        reservationDate: updatedDate,
        startTime: updatedStart,
        endTime: updatedEnd,
        totalAmount: emailTotal,
        reason: adminNotes,
        ...(isGroupAction
          ? {
              slots: groupList.map((row) => ({
                courtName: row.courts?.name || "Court",
                startTime: row.start_time,
                endTime: row.end_time,
              })),
            }
          : {}),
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

export async function DELETE(request: NextRequest) {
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

    const body = await request.json().catch(() => ({}));
    const idSchema = z.object({ reservationId: z.string().uuid() });
    const parsed = idSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Valid reservationId is required." },
        { status: 400 }
      );
    }

    const { reservationId } = parsed.data;
    const adminClient = createAdminClient();

    const { data: existing } = await adminClient
      .from("reservations")
      .select("id, reference_code, payments(receipt_storage_path)")
      .eq("id", reservationId)
      .single();

    if (!existing) {
      return NextResponse.json(
        { error: "Reservation not found." },
        { status: 404 }
      );
    }

    const baseRef = String(existing.reference_code).replace(/-\d+$/, "");
    const { data: groupRows } = await adminClient
      .from("reservations")
      .select("id, payments(receipt_storage_path)")
      .or(`reference_code.eq.${baseRef},reference_code.like.${baseRef}-%`);

    const groupList =
      groupRows && groupRows.length > 0 ? groupRows : [existing];
    const groupIds = groupList.map((row) => row.id);

    // Delete receipt files from storage if present
    const receiptPaths = [
      ...new Set(
        groupList
          .flatMap((row) => row.payments ?? [])
          .map((p: { receipt_storage_path?: string }) => p.receipt_storage_path)
          .filter((p): p is string => Boolean(p))
      ),
    ];
    if (receiptPaths.length > 0) {
      await adminClient.storage.from("payment-receipts").remove(receiptPaths);
    }

    const { error: deleteError } = await adminClient
      .from("reservations")
      .delete()
      .in("id", groupIds);

    if (deleteError) {
      return NextResponse.json(
        { error: deleteError.message || "Failed to delete reservation." },
        { status: 500 }
      );
    }

    await logAdminAction({
      adminId: admin.id,
      adminEmail: admin.email,
      action: "permanent_delete",
      entityType: "reservation",
      entityId: reservationId,
      details: { reference_code: existing.reference_code },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/admin/reservations error:", err);
    return NextResponse.json(
      { error: "Failed to delete reservation." },
      { status: 500 }
    );
  }
}
