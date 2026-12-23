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

    const adminClient = createAdminClient();
    const { data, error } = await adminClient.rpc("lookup_reservation_status", {
      p_reference_code: parsed.data.referenceCode,
      p_email: parsed.data.email,
    });

    if (error) {
      return NextResponse.json(
        { error: "Failed to check reservation status." },
        { status: 500 }
      );
    }

    const record = Array.isArray(data) ? data[0] : data;
    if (!record) {
      return NextResponse.json(
        {
          error:
            "No reservation found matching that Reference Code and Email Address.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({ reservation: record });
  } catch (err) {
    console.error("POST /api/reservations/lookup error:", err);
    return NextResponse.json(
      { error: "Unexpected error checking reservation status." },
      { status: 500 }
    );
  }
}
