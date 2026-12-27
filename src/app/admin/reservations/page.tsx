import { requireAdmin } from "@/lib/supabase/admin-auth";
import { createAdminClient } from "@/lib/supabase/server";
import AdminShell from "@/components/AdminShell";
import ReservationsManager from "@/components/admin/ReservationsManager";
import type {
  BlockedSlot,
  Court,
  OperatingHour,
  Reservation,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminReservationsPage() {
  const admin = await requireAdmin();
  const supabase = createAdminClient();

  const [
    { data: reservations },
    { data: courts },
    { data: operatingHours },
    { data: blockedSlots },
  ] = await Promise.all([
    supabase
      .from("reservations")
      .select("*, courts(id, name), payments(*)")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("courts").select("*").order("display_order"),
    supabase.from("operating_hours").select("*").order("day_of_week"),
    supabase
      .from("blocked_slots")
      .select("*")
      .order("blocked_date", { ascending: false }),
  ]);

  return (
    <AdminShell adminName={admin.full_name} adminEmail={admin.email}>
      <ReservationsManager
        initialReservations={(reservations ?? []) as Reservation[]}
        courts={(courts ?? []) as Court[]}
        initialOperatingHours={(operatingHours ?? []) as OperatingHour[]}
        initialBlockedSlots={(blockedSlots ?? []) as BlockedSlot[]}
      />
    </AdminShell>
  );
}
