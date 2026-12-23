import { requireAdmin } from "@/lib/supabase/admin-auth";
import { createAdminClient } from "@/lib/supabase/server";
import AdminShell from "@/components/AdminShell";
import SchedulesManager from "@/components/admin/SchedulesManager";
import type { BlockedSlot, Court, OperatingHour } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminSchedulesPage() {
  const admin = await requireAdmin();
  const supabase = createAdminClient();

  const [{ data: hours }, { data: blocked }, { data: courts }] =
    await Promise.all([
      supabase.from("operating_hours").select("*").order("day_of_week"),
      supabase
        .from("blocked_slots")
        .select("*")
        .order("blocked_date", { ascending: false }),
      supabase.from("courts").select("*").order("display_order"),
    ]);

  return (
    <AdminShell adminName={admin.full_name} adminEmail={admin.email}>
      <SchedulesManager
        initialHours={(hours ?? []) as OperatingHour[]}
        initialBlocked={(blocked ?? []) as BlockedSlot[]}
        courts={(courts ?? []) as Court[]}
      />
    </AdminShell>
  );
}
