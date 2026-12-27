"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  CalendarDays,
  Trophy,
  Clock,
  Tag,
  QrCode,
  Images,
  Settings,
  LogOut,
  Menu,
  X,
  ExternalLink,
  Bell,
  Volume2,
  VolumeX,
  CheckCheck,
  Trash2,
} from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

const NAV_ITEMS = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/reservations", label: "Reservations", icon: CalendarDays },
  { href: "/admin/courts", label: "Courts", icon: Trophy },
  { href: "/admin/schedules", label: "Schedules", icon: Clock },
  { href: "/admin/pricing", label: "Pricing", icon: Tag },
  { href: "/admin/payments", label: "Payments & QR", icon: QrCode },
  { href: "/admin/facilities", label: "Facilities & Gallery", icon: Images },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

interface AdminNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  related_reservation_id: string | null;
  is_read: boolean;
  created_at: string;
}

function playNotificationChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Two-tone crisp chime (C6 -> E6)
    const freqs = [1046.5, 1318.5];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);

      gain.gain.setValueAtTime(0.001, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.36);
    });
  } catch (err) {
    console.warn("Unable to play notification sound:", err);
  }
}

export default function AdminShell({
  adminName,
  adminEmail,
  children,
}: {
  adminName: string;
  adminEmail: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Notifications state
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [bellOpen, setBellOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [liveToast, setLiveToast] = useState<AdminNotification | null>(null);
  const soundEnabledRef = useRef(true);
  const seenNotifIdsRef = useRef<Set<string> | null>(null);
  const pathnameRef = useRef(pathname);
  const bellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  const notifyNewArrival = useCallback(
    (incoming: AdminNotification) => {
      if (soundEnabledRef.current) {
        playNotificationChime();
      }
      setLiveToast(incoming);
      if (pathnameRef.current === "/admin") {
        router.refresh();
      }
    },
    [router]
  );

  const fetchNotifications = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(20);
    if (data) {
      const list = data as AdminNotification[];
      if (seenNotifIdsRef.current === null) {
        seenNotifIdsRef.current = new Set(list.map((n) => n.id));
      } else {
        const brandNew = list.find(
          (n) => !n.is_read && !seenNotifIdsRef.current!.has(n.id)
        );
        list.forEach((n) => seenNotifIdsRef.current!.add(n.id));
        if (brandNew) {
          notifyNewArrival(brandNew);
        }
      }
      setNotifications(list);
    }
  }, [notifyNewArrival]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  // Realtime subscription + polling fallback for incoming notifications
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();

    const channel = supabase
      .channel("admin-notifications-realtime")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications" },
        (payload) => {
          const newNotif = payload.new as AdminNotification;
          if (!seenNotifIdsRef.current) {
            seenNotifIdsRef.current = new Set();
          }
          const isNew = !seenNotifIdsRef.current.has(newNotif.id);
          seenNotifIdsRef.current.add(newNotif.id);
          setNotifications((prev) => {
            if (prev.some((n) => n.id === newNotif.id)) return prev;
            return [newNotif, ...prev].slice(0, 20);
          });
          if (isNew) {
            notifyNewArrival(newNotif);
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "notifications" },
        () => {
          fetchNotifications();
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "notifications" },
        () => {
          fetchNotifications();
        }
      )
      .subscribe();

    const pollTimer = setInterval(() => {
      fetchNotifications();
    }, 10000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        fetchNotifications();
      }
    };
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      clearInterval(pollTimer);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      supabase.removeChannel(channel);
    };
  }, [fetchNotifications, notifyNewArrival]);

  // Auto-hide live toast after 8 seconds
  useEffect(() => {
    if (!liveToast) return;
    const t = setTimeout(() => setLiveToast(null), 8000);
    return () => clearTimeout(t);
  }, [liveToast]);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  async function markAllAsRead() {
    if (!isSupabaseConfigured() || unreadCount === 0) return;
    const supabase = createClient();
    const unreadIds = notifications.filter((n) => !n.is_read).map((n) => n.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .in("id", unreadIds);
  }

  async function markOneAsRead(id: string) {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    await supabase.from("notifications").update({ is_read: true }).eq("id", id);
  }

  async function deleteNotification(id: string) {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    if (liveToast?.id === id) setLiveToast(null);
    await supabase.from("notifications").delete().eq("id", id);
  }

  async function deleteAllNotifications() {
    if (!isSupabaseConfigured() || notifications.length === 0) return;
    const supabase = createClient();
    const ids = notifications.map((n) => n.id);
    setNotifications([]);
    setLiveToast(null);
    await supabase.from("notifications").delete().in("id", ids);
  }

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-slate-100">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Fixed Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-[#0F2557] text-white flex flex-col transition-transform duration-200 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="p-5 border-b border-white/10 flex items-center justify-between shrink-0">
          <Link href="/admin" className="flex items-center gap-3">
            <div className="relative w-10 h-10 rounded-full overflow-hidden border border-blue-300/50">
              <Image
                src="/images/ez-dink-logo.jpg"
                alt="EZ DINK"
                fill
                className="object-cover"
              />
            </div>
            <div>
              <span className="block font-extrabold text-lg leading-none">
                EZ DINK
              </span>
              <span className="block text-xs text-blue-300 font-semibold mt-1">
                Admin Panel
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-4 py-2.5 rounded-xl font-semibold text-sm transition-colors ${
                  active
                    ? "bg-[#93C5FD] text-[#0F2557] font-bold"
                    : "text-slate-200 hover:bg-white/10"
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2 shrink-0">
          <Link
            href="/"
            target="_blank"
            className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-blue-200"
          >
            View Public Site
            <ExternalLink className="w-4 h-4" />
          </Link>

          <div className="px-2">
            <p className="text-sm font-bold text-white truncate">{adminName}</p>
            <p className="text-xs text-slate-400 truncate">{adminEmail}</p>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-red-300 hover:bg-red-500/20 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content with Fixed Sidebar Offset */}
      <div className="lg:pl-72 flex flex-col min-h-screen">
        {/* Sticky Topbar with Notification Bell */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-700"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-extrabold text-[#0F2557] text-sm sm:text-base">
              EZ DINK Pickleball Hub
            </span>
          </div>

          {/* Right: Sound Toggle & Notification Bell */}
          <div className="flex items-center gap-2 sm:gap-3" ref={bellRef}>
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playNotificationChime();
              }}
              title={
                soundEnabled
                  ? "Notification sound ON (click to mute)"
                  : "Notification sound OFF (click to enable)"
              }
              className={`p-2 rounded-xl border transition-colors ${
                soundEnabled
                  ? "border-blue-200 bg-blue-50 text-[#1D4ED8]"
                  : "border-slate-200 bg-white text-slate-400"
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((p) => !p)}
                aria-label="Notifications"
                className="relative p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-[11px] font-extrabold flex items-center justify-center shadow-xs animate-pulse">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-[min(22rem,calc(100vw-2rem))] sm:w-96 bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50">
                    <span className="font-extrabold text-sm text-[#0F2557]">
                      Notifications ({unreadCount} unread)
                    </span>
                    <div className="flex items-center gap-3">
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllAsRead}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#1D4ED8] hover:underline"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          Mark read
                        </button>
                      )}
                      {notifications.length > 0 && (
                        <button
                          type="button"
                          onClick={deleteAllNotifications}
                          className="inline-flex items-center gap-1 text-xs font-bold text-red-600 hover:underline"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Clear all
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-sm text-slate-500">
                        No notifications yet.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`flex items-start gap-2 px-4 py-3 hover:bg-blue-50/50 transition-colors ${
                            !n.is_read ? "bg-blue-50/40" : "bg-white"
                          }`}
                        >
                          <Link
                            href="/admin/reservations"
                            onClick={() => {
                              markOneAsRead(n.id);
                              setBellOpen(false);
                            }}
                            className="flex-1 min-w-0"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-extrabold text-[#0F2557]">
                                {n.title}
                              </p>
                              {!n.is_read && (
                                <span className="w-2 h-2 rounded-full bg-[#1D4ED8] shrink-0 mt-1" />
                              )}
                            </div>
                            <p className="text-xs text-slate-600 mt-1">
                              {n.message}
                            </p>
                            <p className="text-[10px] text-slate-400 mt-1">
                              {new Date(n.created_at).toLocaleString()}
                            </p>
                          </Link>
                          <button
                            type="button"
                            onClick={() => deleteNotification(n.id)}
                            aria-label="Delete notification"
                            title="Delete notification"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Live Incoming Reservation / Notification Toast */}
      {liveToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 w-[min(23rem,calc(100vw-2rem))] bg-white rounded-2xl border-2 border-[#1D4ED8] shadow-2xl p-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#1D4ED8] animate-ping shrink-0" />
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#1D4ED8]">
                {liveToast.title}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              aria-label="Dismiss notification"
              className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs sm:text-sm text-slate-700 mt-1.5 leading-snug">
            {liveToast.message}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <Link
              href="/admin/reservations"
              onClick={() => {
                markOneAsRead(liveToast.id);
                setLiveToast(null);
              }}
              className="inline-flex items-center justify-center bg-[#0F2557] hover:bg-[#1D4ED8] text-white text-xs font-bold px-3.5 py-2 rounded-xl transition-colors"
            >
              View Reservations
            </Link>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-700 px-2.5 py-2"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
