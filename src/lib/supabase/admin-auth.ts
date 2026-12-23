import { redirect } from "next/navigation";
import { createClient, createAdminClient, isSupabaseConfigured } from "./server";
import type { Profile } from "@/types/database";

export async function getAuthenticatedAdmin(): Promise<Profile | null> {
  if (!isSupabaseConfigured()) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const adminClient = createAdminClient();
  const { data: profile } = await adminClient
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .eq("is_active", true)
    .in("role", ["admin", "super_admin"])
    .single();

  return profile as Profile | null;
}

export async function requireAdmin(): Promise<Profile> {
  const admin = await getAuthenticatedAdmin();
  if (!admin) {
    redirect("/admin/login?error=not_authorized");
  }
  return admin;
}

export async function logAdminAction(params: {
  adminId: string;
  adminEmail: string;
  action: string;
  entityType: string;
  entityId?: string;
  details?: Record<string, unknown>;
}) {
  try {
    const adminClient = createAdminClient();
    await adminClient.from("audit_logs").insert({
      admin_id: params.adminId,
      admin_email: params.adminEmail,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId ?? null,
      details: params.details ?? {},
    });
  } catch (err) {
    console.error("Failed to write audit log:", err);
  }
}
