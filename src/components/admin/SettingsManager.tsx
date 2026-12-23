"use client";

import { useState } from "react";
import { Save, Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { SiteSettings } from "@/types/database";

interface AuditLogRow {
  id: string;
  admin_email: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  created_at: string;
}

export default function SettingsManager({
  initialSettings,
  auditLogs,
}: {
  initialSettings: SiteSettings | null;
  auditLogs: AuditLogRow[];
}) {
  const [settings, setSettings] = useState<SiteSettings>(
    initialSettings ?? {
      id: "",
      hub_name: "EZ DINK Pickleball Hub",
      contact_email: "hello@ezdink.com",
      contact_phone: "",
      address: "",
      admin_notification_email: "",
      email_notifications_enabled: true,
      updated_at: "",
    }
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const supabase = createClient();

    if (settings.id) {
      await supabase
        .from("site_settings")
        .update({
          hub_name: settings.hub_name,
          contact_email: settings.contact_email,
          contact_phone: settings.contact_phone,
          address: settings.address,
          admin_notification_email: settings.admin_notification_email,
          email_notifications_enabled: settings.email_notifications_enabled,
          updated_at: new Date().toISOString(),
        })
        .eq("id", settings.id);
    }

    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#163020]">
          Email & General Settings
        </h1>
        <p className="text-stone-600 mt-1">
          Configure hub contact details, admin notification email, and view
          recent audit logs.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-stone-200 p-6 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-stone-600 mb-1">
              Hub Name
            </label>
            <input
              type="text"
              value={settings.hub_name}
              onChange={(e) =>
                setSettings((p) => ({ ...p, hub_name: e.target.value }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-600 mb-1">
              Admin Notification Email
            </label>
            <input
              type="email"
              value={settings.admin_notification_email}
              onChange={(e) =>
                setSettings((p) => ({
                  ...p,
                  admin_notification_email: e.target.value,
                }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-600 mb-1">
              Public Contact Email
            </label>
            <input
              type="email"
              value={settings.contact_email}
              onChange={(e) =>
                setSettings((p) => ({ ...p, contact_email: e.target.value }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-stone-600 mb-1">
              Contact Phone
            </label>
            <input
              type="text"
              value={settings.contact_phone}
              onChange={(e) =>
                setSettings((p) => ({ ...p, contact_phone: e.target.value }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-stone-600 mb-1">
            Facility Address
          </label>
          <input
            type="text"
            value={settings.address}
            onChange={(e) =>
              setSettings((p) => ({ ...p, address: e.target.value }))
            }
            className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
          />
        </div>

        <div className="flex items-center gap-2.5 pt-2">
          <input
            id="email-enabled"
            type="checkbox"
            checked={settings.email_notifications_enabled}
            onChange={(e) =>
              setSettings((p) => ({
                ...p,
                email_notifications_enabled: e.target.checked,
              }))
            }
            className="w-4 h-4 accent-[#15803D]"
          />
          <label htmlFor="email-enabled" className="text-sm font-bold">
            Send automated email notifications (Resend / SMTP configured in
            server environment)
          </label>
        </div>

        {saved && (
          <div className="flex items-center gap-2 text-sm font-bold text-[#15803D] bg-green-50 p-3 rounded-xl">
            <Check className="w-4 h-4" />
            Settings saved!
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 bg-[#15803D] hover:bg-[#166534] text-white font-bold px-6 py-2.5 rounded-xl text-sm"
        >
          <Save className="w-4 h-4" />
          {saving ? "Saving..." : "Save Settings"}
        </button>
      </form>

      {/* Recent Audit Logs */}
      <div className="bg-white rounded-2xl border border-stone-200 p-6">
        <h2 className="text-lg font-extrabold text-[#163020] mb-4">
          Recent Admin Audit Logs
        </h2>
        {auditLogs.length === 0 ? (
          <p className="text-sm text-stone-500">No audit logs recorded yet.</p>
        ) : (
          <div className="divide-y divide-stone-100 text-sm">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="py-2.5 flex flex-wrap justify-between gap-2"
              >
                <div>
                  <span className="font-bold text-[#163020]">
                    {log.admin_email || "Admin"}
                  </span>{" "}
                  performed{" "}
                  <span className="font-semibold text-[#15803D]">
                    {log.action}
                  </span>{" "}
                  on <span className="font-semibold">{log.entity_type}</span>
                </div>
                <span className="text-xs text-stone-400">
                  {new Date(log.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
