import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";

const lookupSchema = z.object({
  referenceCode: z
    .string()
    .trim()
    .min(4, "Reference code is required.")
    .max(30),
  email: z.string().trim().email("Valid email address is required."),
});

export async function POST(request: NextRequest) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Database is not configured yet." },
        { status: 503 }
      );
    }

    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";
    const rl = checkRateLimit({
      key: `lookup:${ip}`,
      maxRequests: 20,
      windowMs: 60 * 1000,
    });

    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many lookup requests. Please wait a moment." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = lookupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid lookup input." },
        { status: 400 }
      );
    }

    const normalizedRef = parsed.data.referenceCode.trim().toUpperCase();
    const baseRef = normalizedRef.replace(/-\d+$/, "");
    const normalizedEmail = parsed.data.email.trim().toLowerCase();

    const adminClient = createAdminClient();
    const { data: rows, error } = await adminClient
      .from("reservations")
      .select(
        "reference_code, reservation_date, start_time, end_time, duration_minutes, number_of_players, total_amount, status, admin_notes, created_at, courts(name)"
      )
      .or(
        `reference_code.eq.${baseRef},reference_code.like.${baseRef}-%`
      )
      .ilike("customer_email", normalizedEmail)
      .order("start_time", { ascending: true });

    if (error) {
      return NextResponse.json(
        { error: "Failed to check reservation status." },
        { status: 500 }
      );
    }

    const mapped = (rows ?? []).map((r) => {
      const courtObj = Array.isArray(r.courts) ? r.courts[0] : r.courts;
      return {
        reference_code: r.reference_code,
        court_name: courtObj?.name || "Court",
        reservation_date: r.reservation_date,
        start_time: r.start_time,
        end_time: r.end_time,
        duration_minutes: r.duration_minutes,
        number_of_players: r.number_of_players,
        total_amount: r.total_amount,
        status: r.status,
        admin_notes: r.admin_notes,
        created_at: r.created_at,
      };
    });

    if (mapped.length === 0) {
      return NextResponse.json(
        {
          error:
            "No reservation found matching that Reference Code and Email Address.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      reservation: mapped[0],
      reservations: mapped,
    });
  } catch (err) {
    console.error("POST /api/reservations/lookup error:", err);
    return NextResponse.json(
      { error: "Unexpected error checking reservation status." },
      { status: 500 }
    );
  }
}
