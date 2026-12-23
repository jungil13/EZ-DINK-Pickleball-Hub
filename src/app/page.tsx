import Image from "next/image";
import Link from "next/link";
import { ArrowRight, MapPin, Phone, MessageCircle } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ReservationClient from "@/components/ReservationClient";
import StatusLookup from "@/components/StatusLookup";
import { createAdminClient, isSupabaseConfigured } from "@/lib/supabase/server";
import type {
  Court,
  OperatingHour,
  PaymentSettings,
  PricingRule,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let courts: Court[] = [];
  let operatingHours: OperatingHour[] = [];
  let pricingRules: PricingRule[] = [];
  let paymentSettings: PaymentSettings | null = null;

  if (isSupabaseConfigured()) {
    const supabase = createAdminClient();
    const [courtsRes, hoursRes, rulesRes, paymentRes] = await Promise.all([
      supabase
        .from("courts")
        .select("*")
        .eq("is_active", true)
        .order("display_order"),
      supabase.from("operating_hours").select("*").order("day_of_week"),
      supabase.from("pricing_rules").select("*").eq("is_active", true),
      supabase.from("payment_settings").select("*").limit(1).single(),
    ]);

    courts = (courtsRes.data ?? []) as Court[];
    operatingHours = (hoursRes.data ?? []) as OperatingHour[];
    pricingRules = (rulesRes.data ?? []) as PricingRule[];
    paymentSettings = (paymentRes.data ?? null) as PaymentSettings | null;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <Navbar />

      {/* Blue & White Editorial Hero Section */}
      <section className="relative overflow-hidden text-white min-h-[68vh] sm:min-h-[78vh] flex items-center">
        <div className="absolute inset-0">
          <video
            src="/videos/teaser.mp4"
            autoPlay
            loop
            muted
            playsInline
            poster="/images/hero-court.jpg"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#09183A]/90 via-[#0F2557]/75 to-[#1E3A8A]/55" />
        </div>

        <div className="relative max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14 sm:py-28">
          <div className="max-w-3xl" data-aos="fade-up">
            {/* Location Pill */}
            <div className="inline-flex items-center gap-2.5 bg-white/10 backdrop-blur-xs border border-white/20 rounded-full px-4 py-1.5 mb-8">
              <span className="w-1.5 h-1.5 rounded-full bg-[#93C5FD]" />
              <span className="text-[11px] sm:text-xs font-bold tracking-[0.22em] text-blue-100 uppercase">
                Bulacao, Cebu City • Premier Pickleball Hub
              </span>
            </div>

            {/* Giant Two-Tone Display Brand */}
            <h1 className="text-5xl sm:text-7xl lg:text-8xl font-black tracking-tight leading-none uppercase select-none">
              <span className="text-white">EZ </span>
              <span className="text-[#93C5FD]">DINK</span>
            </h1>

            {/* Rule + Subtitle */}
            <div className="flex items-center gap-4 mt-5">
              <span className="w-8 h-[1px] bg-blue-300/60" />
              <span className="text-xs sm:text-sm font-bold tracking-[0.3em] text-blue-100 uppercase">
                Pickleball Hub
              </span>
            </div>

            {/* Tagline */}
            <p className="mt-7 text-xl sm:text-2xl text-slate-200 font-normal">
              <span className="font-extrabold text-white">
                LET&apos;S PLAY. LET&apos;S DINK.
              </span>{" "}
              <span className="block sm:inline text-blue-100/90 text-lg sm:text-xl mt-1 sm:mt-0">
                2 tournament-grade courts and effortless online reservations.
              </span>
            </p>

            {/* Dual CTA Buttons */}
            <div className="mt-8 sm:mt-9 flex flex-col sm:flex-row flex-wrap gap-3 sm:gap-4">
              <a
                href="#reserve"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-3 bg-white hover:bg-blue-100 text-[#0F2557] font-extrabold text-xs sm:text-sm tracking-[0.15em] uppercase px-8 py-4 rounded-lg shadow-lg transition-all"
              >
                Reserve Your Court
                <ArrowRight className="w-4 h-4" />
              </a>
              <Link
                href="/facilities"
                className="w-full sm:w-auto inline-flex items-center justify-center bg-white/10 hover:bg-white/20 text-white border border-white/25 font-bold text-xs sm:text-sm tracking-[0.15em] uppercase px-8 py-4 rounded-lg backdrop-blur-xs transition-all"
              >
                Explore Facilities
              </Link>
            </div>

            {/* Location & Contact Strip */}
            <div className="mt-10 pt-6 border-t border-white/15 flex flex-wrap gap-x-8 gap-y-2 text-xs sm:text-sm text-blue-100/90">
              <span className="inline-flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#93C5FD] shrink-0" />
                Gumamela Street, St. Jude Acres, Bulacao, Cebu City, 6000
              </span>
              <a
                href="tel:09694396555"
                className="inline-flex items-center gap-2 hover:text-white transition-colors font-semibold"
              >
                <Phone className="w-4 h-4 text-[#93C5FD] shrink-0" />
                0969 439 6555
              </a>
              <span className="inline-flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-[#93C5FD] shrink-0" />
                Messenger: EZ Dink Pickleball Hub
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Main Reservation Grid */}
      <main className="flex-1">
        <ReservationClient
          initialCourts={courts}
          initialOperatingHours={operatingHours}
          initialPricingRules={pricingRules}
          initialPaymentSettings={paymentSettings}
        />

        {/* Reservation Status Lookup */}
        <StatusLookup />
      </main>

      <Footer />
    </div>
  );
}
