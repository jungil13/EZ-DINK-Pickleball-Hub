import { requireAdmin } from "@/lib/supabase/admin-auth";
import { createAdminClient } from "@/lib/supabase/server";
import AdminShell from "@/components/AdminShell";
import PricingManager from "@/components/admin/PricingManager";
import type { Court, PricingRule } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminPricingPage() {
  const admin = await requireAdmin();
  const supabase = createAdminClient();

  const [{ data: rules }, { data: courts }] = await Promise.all([
    supabase.from("pricing_rules").select("*").order("created_at"),
    supabase.from("courts").select("*").order("display_order"),
  ]);

  return (
    <AdminShell adminName={admin.full_name} adminEmail={admin.email}>
      <PricingManager
        initialRules={(rules ?? []) as PricingRule[]}
        courts={(courts ?? []) as Court[]}
      />
    </AdminShell>
  );
}
