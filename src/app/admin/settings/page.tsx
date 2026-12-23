import { requireAdmin } from "@/lib/supabase/admin-auth";
import { createAdminClient } from "@/lib/supabase/server";
import AdminShell from "@/components/AdminShell";
import SettingsManager from "@/components/admin/SettingsManager";
import type { SiteSettings } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const admin = await requireAdmin();
  const supabase = createAdminClient();

  const [{ data: settings }, { data: logs }] = await Promise.all([
    supabase.from("site_settings").select("*").limit(1).single(),
    supabase
      .from("audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  return (
    <AdminShell adminName={admin.full_name} adminEmail={admin.email}>
      <SettingsManager
        initialSettings={(settings ?? null) as SiteSettings | null}
        auditLogs={logs ?? []}
      />
    </AdminShell>
  );
}
