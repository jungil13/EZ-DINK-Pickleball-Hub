import Link from "next/link";
import {
  CalendarCheck,
  Clock,
  CheckCircle2,
  ListChecks,
  ArrowRight,
} from "lucide-react";
import { requireAdmin } from "@/lib/supabase/admin-auth";
import { createAdminClient } from "@/lib/supabase/server";
import AdminShell from "@/components/AdminShell";
import { formatTime12h, formatCurrency } from "@/lib/pricing";
import type { Reservation } from "@/types/database";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const admin = await requireAdmin();
  const supabase = createAdminClient();

  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(
    today.getMonth() + 1
  ).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  const [
    { count: totalCount },
    { count: pendingCount },
    { count: confirmedCount },
    { data: todayReservations },
  ] = await Promise.all([
    supabase
      .from("reservations")
      .select("*", { count: "exact", head: true })
      .is("deleted_at", null),
    supabase
      .from("reservations")
      .select("*", { count: "exact", head: true })
      .is("deleted_at", null)
      .eq("status", "pending_verification"),
    supabase
      .from("reservations")
      .select("*", { count: "exact", head: true })
      .is("deleted_at", null)
      .eq("status", "confirmed"),
    supabase
      .from("reservations")
      .select("*, courts(name)")
      .is("deleted_at", null)
      .eq("reservation_date", todayStr)
      .order("start_time"),
  ]);

  const todayList = (todayReservations ?? []) as Reservation[];

  const stats = [
    {
      label: "Today's Reservations",
      value: todayList.length,
      icon: CalendarCheck,
      color: "bg-blue-50 text-blue-700",
    },
    {
      label: "Pending Payments",
      value: pendingCount ?? 0,
      icon: Clock,
      color: "bg-amber-50 text-amber-700",
    },
    {
      label: "Confirmed Reservations",
      value: confirmedCount ?? 0,
      icon: CheckCircle2,
      color: "bg-green-50 text-[#15803D]",
    },
    {
      label: "Total Reservations",
      value: totalCount ?? 0,
      icon: ListChecks,
      color: "bg-stone-100 text-stone-800",
    },
  ];

  return (
    <AdminShell adminName={admin.full_name} adminEmail={admin.email}>
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#163020]">
              Dashboard
            </h1>
            <p className="text-stone-600 mt-1">
              Overview for today ({todayStr}) at EZ DINK Pickleball Hub.
            </p>
          </div>
          <Link
            href="/admin/reservations"
            className="inline-flex items-center gap-2 bg-[#15803D] hover:bg-[#166534] text-white font-bold px-5 py-2.5 rounded-xl text-sm transition-colors"
          >
            Manage Reservations
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {/* Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {stats.map((s) => {
            const Icon = s.icon;
            return (
              <div
                key={s.label}
                className="bg-white rounded-2xl border border-stone-200 p-6 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-stone-500">
                    {s.label}
                  </span>
                  <span className={`p-2.5 rounded-xl ${s.color}`}>
                    <Icon className="w-5 h-5" />
                  </span>
                </div>
                <p className="text-3xl font-black text-[#163020] mt-3">
                  {s.value}
                </p>
              </div>
            );
          })}
        </div>

        {/* Today's Schedule */}
        <div className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">
          <div className="px-6 py-5 border-b border-stone-200 flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-[#163020]">
              Today&apos;s Schedule
            </h2>
            <span className="text-sm text-stone-500 font-semibold">
              {todayList.length} bookings
            </span>
          </div>

          {todayList.length === 0 ? (
            <div className="p-10 text-center text-stone-500">
              No reservations scheduled for today.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-stone-50 text-stone-600 font-bold border-b border-stone-200">
                  <tr>
                    <th className="px-6 py-3.5">Ref</th>
                    <th className="px-6 py-3.5">Time</th>
                    <th className="px-6 py-3.5">Court</th>
                    <th className="px-6 py-3.5">Customer</th>
                    <th className="px-6 py-3.5">Amount</th>
                    <th className="px-6 py-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {todayList.map((r) => (
                    <tr key={r.id} className="hover:bg-stone-50">
                      <td className="px-6 py-4 font-bold text-[#163020]">
                        {r.reference_code.replace(/-\d+$/, "")}
                      </td>
                      <td className="px-6 py-4">
                        {formatTime12h(r.start_time)} –{" "}
                        {formatTime12h(r.end_time)}
                      </td>
                      <td className="px-6 py-4 font-semibold">
                        {r.courts?.name || "—"}
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-semibold text-stone-900">
                          {r.customer_name}
                        </div>
                        <div className="text-xs text-stone-500">
                          {r.customer_mobile}
                        </div>
                      </td>
                      <td className="px-6 py-4 font-bold">
                        {formatCurrency(r.total_amount)}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-xs font-bold ${
                            r.status === "confirmed"
                              ? "bg-green-100 text-[#15803D]"
                              : r.status === "pending_verification"
                              ? "bg-amber-100 text-amber-800"
                              : r.status === "rejected"
                              ? "bg-red-100 text-red-700"
                              : "bg-stone-200 text-stone-700"
                          }`}
                        >
                          {r.status.replace("_", " ")}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AdminShell>
  );
}
