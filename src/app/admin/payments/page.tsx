import { requireAdmin } from "@/lib/supabase/admin-auth";
import { createAdminClient } from "@/lib/supabase/server";
import AdminShell from "@/components/AdminShell";
import PaymentsManager from "@/components/admin/PaymentsManager";
import type { PaymentSettings } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminPaymentsPage() {
  const admin = await requireAdmin();
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("payment_settings")
    .select("*")
    .limit(1)
    .single();

  return (
    <AdminShell adminName={admin.full_name} adminEmail={admin.email}>
      <PaymentsManager initialSettings={(data ?? null) as PaymentSettings | null} />
    </AdminShell>
  );
}
