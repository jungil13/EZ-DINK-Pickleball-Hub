import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  try {
    const date = request.nextUrl.searchParams.get("date");
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json(
        { error: "Valid date query parameter (YYYY-MM-DD) is required." },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json({ reservations: [], blockedSlots: [] });
    }

    const adminClient = createAdminClient();
    const [{ data: reservations }, { data: blockedSlots }] = await Promise.all([
      adminClient.rpc("get_court_availability", { p_date: date }),
      adminClient
        .from("blocked_slots")
        .select("*")
        .eq("blocked_date", date),
    ]);

    return NextResponse.json({
      reservations: reservations ?? [],
      blockedSlots: blockedSlots ?? [],
    });
  } catch (err) {
    console.error("GET /api/availability error:", err);
    return NextResponse.json(
      { error: "Failed to load availability." },
      { status: 500 }
    );
  }
}
