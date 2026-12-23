import { requireAdmin } from "@/lib/supabase/admin-auth";
import { createAdminClient } from "@/lib/supabase/server";
import AdminShell from "@/components/AdminShell";
import CourtsManager from "@/components/admin/CourtsManager";
import type { Court } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminCourtsPage() {
  const admin = await requireAdmin();
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("courts")
    .select("*")
    .order("display_order");

  return (
    <AdminShell adminName={admin.full_name} adminEmail={admin.email}>
      <CourtsManager initialCourts={(data ?? []) as Court[]} />
    </AdminShell>
  );
}
