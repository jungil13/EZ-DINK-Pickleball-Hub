"use client";

import { useState, useEffect } from "react";
import { Save, Check, Trash2, RotateCcw, Loader2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatTime12h, formatCurrency } from "@/lib/pricing";
import type { Reservation, SiteSettings } from "@/types/database";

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
  initialTrashedReservations = [],
}: {
  initialSettings: SiteSettings | null;
  auditLogs: AuditLogRow[];
  initialTrashedReservations?: Reservation[];
}) {
  const [trashed, setTrashed] = useState<Reservation[]>(
    initialTrashedReservations
  );
  const [trashBusyId, setTrashBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [trashError, setTrashError] = useState("");
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);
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

  async function handleRestore(r: Reservation) {
    setTrashBusyId(r.id);
    setTrashError("");
    try {
      const res = await fetch("/api/admin/reservations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId: r.id, action: "restore" }),
      });
      const json = await res.json();
      if (!res.ok) {
        setTrashError(json.error || "Failed to restore booking.");
        setToast({
          message: json.error || "Failed to restore booking.",
          type: "error",
        });
      } else {
        const baseRef = r.reference_code.replace(/-\d+$/, "");
        setTrashed((prev) =>
          prev.filter(
            (item) => item.reference_code.replace(/-\d+$/, "") !== baseRef
          )
        );
        setToast({
          message: `Booking ${baseRef} restored to Reservations.`,
          type: "success",
        });
      }
    } catch {
      setTrashError("Network error while restoring booking.");
      setToast({
        message: "Network error while restoring booking.",
        type: "error",
      });
    } finally {
      setTrashBusyId(null);
    }
  }

  async function handlePermanentDelete(r: Reservation) {
    if (confirmDeleteId !== r.id) {
      setConfirmDeleteId(r.id);
      return;
    }
    setConfirmDeleteId(null);
    setTrashBusyId(r.id);
    setTrashError("");
    try {
      const res = await fetch("/api/admin/reservations", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId: r.id }),
      });
      const json = await res.json();
      if (!res.ok) {
        setTrashError(json.error || "Failed to permanently delete booking.");
        setToast({
          message: json.error || "Failed to permanently delete booking.",
          type: "error",
        });
      } else {
        const baseRef = r.reference_code.replace(/-\d+$/, "");
        setTrashed((prev) =>
          prev.filter(
            (item) => item.reference_code.replace(/-\d+$/, "") !== baseRef
          )
        );
        setToast({
          message: `Booking ${baseRef} permanently deleted.`,
          type: "success",
        });
      }
    } catch {
      setTrashError("Network error while deleting booking.");
      setToast({
        message: "Network error while deleting booking.",
        type: "error",
      });
    } finally {
      setTrashBusyId(null);
    }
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

      {/* Trash Bin (Deleted Bookings) */}
      <div className="bg-white rounded-2xl border border-stone-200 p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-red-50 text-red-600">
              <Trash2 className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-[#163020]">
                Trash ({trashed.length})
              </h2>
              <p className="text-xs text-stone-500">
                Deleted bookings moved to trash. Restore them to Reservations or
                delete them permanently.
              </p>
            </div>
          </div>
        </div>

        {trashError && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            {trashError}
          </div>
        )}

        {trashed.length === 0 ? (
          <p className="text-sm text-stone-500 py-4">
            Trash is empty. No deleted bookings.
          </p>
        ) : (
          <div className="divide-y divide-stone-100">
            {trashed.map((r) => {
              const isBusy = trashBusyId === r.id;
              return (
                <div
                  key={r.id}
                  className="py-3.5 flex flex-wrap items-center justify-between gap-4 text-sm"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-[#163020]">
                        {r.reference_code.replace(/-\d+$/, "")}
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 font-semibold">
                        {r.status.replace("_", " ")}
                      </span>
                    </div>
                    <p className="text-stone-700 font-semibold mt-0.5">
                      {r.customer_name} • {r.customer_email}
                    </p>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {r.courts?.name || "Court"} • {r.reservation_date} •{" "}
                      {formatTime12h(r.start_time)} –{" "}
                      {formatTime12h(r.end_time)} •{" "}
                      <strong className="text-[#15803D]">
                        {formatCurrency(r.total_amount)}
                      </strong>
                    </p>
                    {r.deleted_at && (
                      <p className="text-[11px] text-stone-400 mt-0.5">
                        Moved to trash:{" "}
                        {new Date(r.deleted_at).toLocaleString()}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRestore(r)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 disabled:opacity-60 text-xs font-bold text-stone-700"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5" />
                      )}
                      Restore
                    </button>
                    {confirmDeleteId === r.id ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handlePermanentDelete(r)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-xs font-bold text-white"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-3 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-bold text-stone-600"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handlePermanentDelete(r)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-xs font-bold text-white"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Permanently
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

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
      {/* Toast Alert */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl shadow-2xl border text-sm font-bold ${
            toast.type === "error"
              ? "bg-red-600 text-white border-red-700"
              : "bg-[#0F2557] text-white border-blue-900"
          }`}
        >
          <Trash2 className="w-4 h-4 shrink-0 text-blue-200" />
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Close toast"
            className="p-1 rounded-lg hover:bg-white/15"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
