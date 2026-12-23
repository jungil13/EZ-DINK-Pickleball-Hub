import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedAdmin } from "@/lib/supabase/admin-auth";
import { createAdminClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const path = request.nextUrl.searchParams.get("path");
  if (!path) {
    return NextResponse.json({ error: "Missing path" }, { status: 400 });
  }

  const adminClient = createAdminClient();
  const { data, error } = await adminClient.storage
    .from("payment-receipts")
    .createSignedUrl(path, 300); // 5 minutes

  if (error || !data?.signedUrl) {
    return NextResponse.json(
      { error: "Unable to load receipt image." },
      { status: 404 }
    );
  }

  return NextResponse.json({ url: data.signedUrl });
}
