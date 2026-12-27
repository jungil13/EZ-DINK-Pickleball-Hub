import { requireAdmin } from "@/lib/supabase/admin-auth";
import { createAdminClient } from "@/lib/supabase/server";
import AdminShell from "@/components/AdminShell";
import SettingsManager from "@/components/admin/SettingsManager";
import type { Reservation, SiteSettings } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const admin = await requireAdmin();
  const supabase = createAdminClient();

  const [{ data: settings }, { data: logs }, { data: trashed }] =
    await Promise.all([
      supabase.from("site_settings").select("*").limit(1).single(),
      supabase
        .from("audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("reservations")
        .select("*, courts(id, name), payments(*)")
        .not("deleted_at", "is", null)
        .order("deleted_at", { ascending: false })
        .limit(100),
    ]);

  return (
    <AdminShell adminName={admin.full_name} adminEmail={admin.email}>
      <SettingsManager
        initialSettings={(settings ?? null) as SiteSettings | null}
        auditLogs={logs ?? []}
        initialTrashedReservations={(trashed ?? []) as Reservation[]}
      />
    </AdminShell>
  );
}
