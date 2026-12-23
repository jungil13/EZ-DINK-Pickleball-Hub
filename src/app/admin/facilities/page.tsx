import { requireAdmin } from "@/lib/supabase/admin-auth";
import { createAdminClient } from "@/lib/supabase/server";
import AdminShell from "@/components/AdminShell";
import FacilitiesManager from "@/components/admin/FacilitiesManager";
import type { FacilityImage, FacilityVideo } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminFacilitiesPage() {
  const admin = await requireAdmin();
  const supabase = createAdminClient();

  const [{ data: images }, { data: videos }] = await Promise.all([
    supabase.from("facility_images").select("*").order("display_order"),
    supabase.from("facility_videos").select("*").order("display_order"),
  ]);

  return (
    <AdminShell adminName={admin.full_name} adminEmail={admin.email}>
      <FacilitiesManager
        initialImages={(images ?? []) as FacilityImage[]}
        initialVideos={(videos ?? []) as FacilityVideo[]}
      />
    </AdminShell>
  );
}
