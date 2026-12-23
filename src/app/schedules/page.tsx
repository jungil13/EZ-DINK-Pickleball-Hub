import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SchedulesClient from "@/components/SchedulesClient";
import { createAdminClient, isSupabaseConfigured } from "@/lib/supabase/server";
import type { Court, OperatingHour, PricingRule } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Court Schedules",
  description:
    "Browse live pickleball court availability and hourly rates at EZ DINK Pickleball Hub, Bulacao, Cebu City.",
  openGraph: {
    title: "Court Schedules | EZ DINK Pickleball Hub",
    description:
      "Browse live pickleball court availability and hourly rates at EZ DINK Pickleball Hub, Bulacao, Cebu City.",
    images: [
      {
        url: "/images/hero-court.jpg",
        width: 1200,
        height: 630,
        alt: "EZ DINK Pickleball Hub Court Schedules",
      },
    ],
  },
};

export default async function SchedulesPage() {
  let courts: Court[] = [];
  let operatingHours: OperatingHour[] = [];
  let pricingRules: PricingRule[] = [];

  if (isSupabaseConfigured()) {
    const supabase = createAdminClient();
    const [courtsRes, hoursRes, rulesRes] = await Promise.all([
      supabase
        .from("courts")
        .select("*")
        .eq("is_active", true)
        .order("display_order"),
      supabase.from("operating_hours").select("*").order("day_of_week"),
      supabase.from("pricing_rules").select("*").eq("is_active", true),
    ]);

    courts = (courtsRes.data ?? []) as Court[];
    operatingHours = (hoursRes.data ?? []) as OperatingHour[];
    pricingRules = (rulesRes.data ?? []) as PricingRule[];
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <Navbar />

      {/* Deep Navy Banner */}
      <section className="bg-[#0F2557] text-white">
        <div
          data-aos="fade-up"
          className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16"
        >
          <div className="flex items-center gap-3 mb-3">
            <span className="w-6 h-[1px] bg-blue-300/60" />
            <span className="text-[11px] font-bold tracking-[0.25em] text-[#93C5FD] uppercase">
              EZ DINK PICKLEBALL HUB
            </span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight">
            Court Schedules
          </h1>
          <p className="mt-2 text-base sm:text-lg text-blue-100/90">
            Browse court availability. Ready to play? Book your slot!
          </p>
        </div>
      </section>

      <main className="flex-1">
        <SchedulesClient
          initialCourts={courts}
          initialOperatingHours={operatingHours}
          initialPricingRules={pricingRules}
        />
      </main>

      <Footer />
    </div>
  );
}
