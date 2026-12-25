import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { isSameOriginRequest } from "@/lib/security";

const HOLD_DURATION_MS = 5 * 60 * 1000; // 5 minutes

const holdSchema = z.object({
  courtId: z.string().uuid("Invalid court selected."),
  reservationDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid reservation date."),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Invalid start time."),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Invalid end time."),
  sessionId: z.string().min(8).max(128),
});

const releaseSchema = z.object({
  sessionId: z.string().min(8).max(128),
  courtId: z.string().uuid().optional(),
  reservationDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  startTime: z
    .string()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/)
    .optional(),
});

function normalizeTime(timeStr: string): string {
  return timeStr.length === 5 ? `${timeStr}:00` : timeStr;
}

function isMissingTableError(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    (error.message ?? "").toLowerCase().includes("slot_holds")
  );
}

export async function POST(request: NextRequest) {
  try {
    if (!isSameOriginRequest(request)) {
      return NextResponse.json(
        { error: "Forbidden cross-origin request." },
        { status: 403 }
      );
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json({
        success: true,
        expiresAt: new Date(Date.now() + HOLD_DURATION_MS).toISOString(),
        fallback: true,
      });
    }

    const body = await request.json();
    const parsed = holdSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid hold request." },
        { status: 400 }
      );
    }

    const { courtId, reservationDate, sessionId } = parsed.data;
    const startTime = normalizeTime(parsed.data.startTime);
    const endTime = normalizeTime(parsed.data.endTime);
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + HOLD_DURATION_MS).toISOString();

    const adminClient = createAdminClient();

    // Clean up any expired hold on this slot first
    const { error: cleanupError } = await adminClient
      .from("slot_holds")
      .delete()
      .eq("court_id", courtId)
      .eq("reservation_date", reservationDate)
      .eq("start_time", startTime)
      .lte("expires_at", nowIso);

    if (cleanupError && isMissingTableError(cleanupError)) {
      return NextResponse.json({
        success: true,
        expiresAt,
        fallback: true,
      });
    }

    // Check if an active hold already exists
    const { data: existing, error: fetchError } = await adminClient
      .from("slot_holds")
      .select("id, session_id, expires_at")
      .eq("court_id", courtId)
      .eq("reservation_date", reservationDate)
      .eq("start_time", startTime)
      .maybeSingle();

    if (fetchError && isMissingTableError(fetchError)) {
      return NextResponse.json({
        success: true,
        expiresAt,
        fallback: true,
      });
    }

    if (existing) {
      if (existing.session_id === sessionId) {
        // Refresh our own hold
        await adminClient
          .from("slot_holds")
          .update({ expires_at: expiresAt })
          .eq("id", existing.id);

        return NextResponse.json({ success: true, expiresAt });
      }

      // Active hold owned by another customer
      const remainingSeconds = Math.max(
        1,
        Math.ceil((new Date(existing.expires_at).getTime() - Date.now()) / 1000)
      );

      return NextResponse.json(
        {
          conflict: true,
          expiresAt: existing.expires_at,
          remainingSeconds,
          error:
            "Another customer is currently reviewing this time slot. Please choose another time slot or come back again within 5 minutes.",
        },
        { status: 409 }
      );
    }

    // Insert new hold atomically (UNIQUE constraint prevents simultaneous double hold)
    const { error: insertError } = await adminClient.from("slot_holds").insert({
      court_id: courtId,
      reservation_date: reservationDate,
      start_time: startTime,
      end_time: endTime,
      session_id: sessionId,
      expires_at: expiresAt,
    });

    if (insertError) {
      if (isMissingTableError(insertError)) {
        return NextResponse.json({
          success: true,
          expiresAt,
          fallback: true,
        });
      }

      // Simultaneous click hit the UNIQUE constraint
      if (insertError.code === "23505") {
        const { data: winner } = await adminClient
          .from("slot_holds")
          .select("session_id, expires_at")
          .eq("court_id", courtId)
          .eq("reservation_date", reservationDate)
          .eq("start_time", startTime)
          .maybeSingle();

        if (winner && winner.session_id !== sessionId) {
          const remainingSeconds = Math.max(
            1,
            Math.ceil(
              (new Date(winner.expires_at).getTime() - Date.now()) / 1000
            )
          );
          return NextResponse.json(
            {
              conflict: true,
              expiresAt: winner.expires_at,
              remainingSeconds,
              error:
                "Another customer is currently reviewing this time slot. Please choose another time slot or come back again within 5 minutes.",
            },
            { status: 409 }
          );
        }

        return NextResponse.json({ success: true, expiresAt });
      }

      console.error("POST /api/slot-holds insert error:", insertError);
      return NextResponse.json(
        { error: "Unable to hold this slot right now." },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, expiresAt });
  } catch (err) {
    console.error("POST /api/slot-holds error:", err);
    return NextResponse.json(
      { error: "Failed to hold slot." },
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

    if (!isSupabaseConfigured()) {
      return NextResponse.json({ success: true });
    }

    const body = await request.json();
    const parsed = releaseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const { sessionId, courtId, reservationDate, startTime } = parsed.data;
    const adminClient = createAdminClient();

    let query = adminClient
      .from("slot_holds")
      .delete()
      .eq("session_id", sessionId);

    if (courtId) query = query.eq("court_id", courtId);
    if (reservationDate) query = query.eq("reservation_date", reservationDate);
    if (startTime) query = query.eq("start_time", normalizeTime(startTime));

    const { error } = await query;
    if (error && !isMissingTableError(error)) {
      console.error("DELETE /api/slot-holds error:", error);
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/slot-holds error:", err);
    return NextResponse.json({ success: true });
  }
}

