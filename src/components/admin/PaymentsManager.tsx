"use client";

import { useState } from "react";
import { Upload, Save, QrCode, Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { PaymentSettings } from "@/types/database";

export default function PaymentsManager({
  initialSettings,
}: {
  initialSettings: PaymentSettings | null;
}) {
  const [settings, setSettings] = useState<PaymentSettings>(
    initialSettings ?? {
      id: "",
      provider_name: "GCash",
      account_name: "EZ DINK Pickleball Hub",
      account_number: "",
      qr_image_url: "",
      qr_storage_path: "",
      instructions:
        "1. Scan the GCash QR code.\n2. Pay the exact total amount.\n3. Upload your payment screenshot below.",
      is_enabled: true,
      updated_at: "",
    }
  );
  const [uploadingQr, setUploadingQr] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");

  async function handleQrUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQr(true);
    const supabase = createClient();
    const ext = file.name.split(".").pop() || "png";
    const path = `qr-${Date.now()}.${ext}`;

    const { error } = await supabase.storage
      .from("payment-qr")
      .upload(path, file, { upsert: true });

    if (!error) {
      const { data: pub } = supabase.storage
        .from("payment-qr")
        .getPublicUrl(path);
      setSettings((prev) => ({
        ...prev,
        qr_image_url: pub.publicUrl,
        qr_storage_path: path,
      }));
    }
    setUploadingQr(false);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const supabase = createClient();

    if (settings.id) {
      await supabase
        .from("payment_settings")
        .update({
          provider_name: settings.provider_name,
          account_name: settings.account_name,
          account_number: settings.account_number,
          qr_image_url: settings.qr_image_url,
          qr_storage_path: settings.qr_storage_path,
          instructions: settings.instructions,
          is_enabled: settings.is_enabled,
          updated_at: new Date().toISOString(),
        })
        .eq("id", settings.id);
    } else {
      const { data } = await supabase
        .from("payment_settings")
        .insert({
          provider_name: settings.provider_name,
          account_name: settings.account_name,
          account_number: settings.account_number,
          qr_image_url: settings.qr_image_url,
          qr_storage_path: settings.qr_storage_path,
          instructions: settings.instructions,
          is_enabled: settings.is_enabled,
        })
        .select()
        .single();
      if (data) setSettings(data as PaymentSettings);
    }

    setSaving(false);
    setSavedMsg("Payment QR settings saved and live on the Reservation page!");
    setTimeout(() => setSavedMsg(""), 3500);
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#163020]">
          Payment QR & Settings
        </h1>
        <p className="text-stone-600 mt-1">
          Upload or replace your GCash QR code and edit payment instructions.
          Updates appear immediately on the public booking page.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8"
      >
        <div className="lg:col-span-5 flex flex-col items-center justify-center bg-stone-50 rounded-2xl border border-stone-200 p-6">
          {settings.qr_image_url ? (
            <img
              src={settings.qr_image_url}
              alt="Payment QR Preview"
              className="w-56 h-56 object-contain rounded-xl bg-white p-2 border border-stone-200"
            />
          ) : (
            <div className="w-56 h-56 flex flex-col items-center justify-center text-stone-400">
              <QrCode className="w-16 h-16 mb-2" />
              <span className="text-sm">No QR Code Uploaded</span>
            </div>
          )}

          <label className="mt-5 inline-flex items-center gap-2 bg-[#163020] hover:bg-[#15803D] text-white font-bold px-5 py-2.5 rounded-xl text-sm cursor-pointer">
            <Upload className="w-4 h-4" />
            {uploadingQr ? "Uploading..." : "Upload / Replace QR Code"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleQrUpload}
              className="hidden"
            />
          </label>
        </div>

        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center gap-3">
            <input
              id="pay-enabled"
              type="checkbox"
              checked={settings.is_enabled}
              onChange={(e) =>
                setSettings((p) => ({ ...p, is_enabled: e.target.checked }))
              }
              className="w-4 h-4 accent-[#15803D]"
            />
            <label htmlFor="pay-enabled" className="text-sm font-bold">
              Enable Online QR Payment
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">
                Payment Provider
              </label>
              <input
                type="text"
                value={settings.provider_name}
                onChange={(e) =>
                  setSettings((p) => ({ ...p, provider_name: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600 mb-1">
                Account Name
              </label>
              <input
                type="text"
                value={settings.account_name}
                onChange={(e) =>
                  setSettings((p) => ({ ...p, account_name: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-600 mb-1">
              Account / Mobile Number
            </label>
            <input
              type="text"
              value={settings.account_number}
              onChange={(e) =>
                setSettings((p) => ({ ...p, account_number: e.target.value }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-600 mb-1">
              Customer Payment Instructions
            </label>
            <textarea
              rows={4}
              value={settings.instructions.replace(/\\n/g, "\n")}
              onChange={(e) =>
                setSettings((p) => ({ ...p, instructions: e.target.value }))
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
            />
          </div>

          {savedMsg && (
            <div className="flex items-center gap-2 text-sm font-bold text-[#15803D] bg-green-50 p-3 rounded-xl">
              <Check className="w-4 h-4" />
              {savedMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 bg-[#15803D] hover:bg-[#166534] text-white font-bold px-6 py-3 rounded-xl text-sm"
          >
            <Save className="w-4 h-4" />
            {saving ? "Saving..." : "Save Payment Settings"}
          </button>
        </div>
      </form>
    </div>
  );
}
