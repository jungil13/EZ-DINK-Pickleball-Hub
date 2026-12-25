import Link from "next/link";
import { ArrowRight, MapPin, Phone, MessageCircle, Clock, Tag } from "lucide-react";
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
      <section className="relative overflow-hidden text-white min-h-[calc(100svh-5rem)] sm:min-h-[78vh] lg:min-h-[82vh] flex items-center">
        <div className="absolute inset-0">
          <video
            src="/videos/teaser.mp4"
            autoPlay
            loop
            muted
            playsInline
            poster="/images/hero-court.jpg"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#09183A]/85 via-[#0F2557]/80 to-[#09183A]/95 sm:bg-gradient-to-r sm:from-[#09183A]/92 sm:via-[#0F2557]/75 sm:to-[#1E3A8A]/45" />
        </div>

        <div className="relative max-w-7xl mx-auto w-full px-5 sm:px-6 lg:px-8 py-10 sm:py-16 lg:py-20">
          <div
            className="max-w-3xl text-center sm:text-left mx-auto sm:mx-0"
            data-aos="fade-up"
          >
            {/* Eyebrow Location Pill */}
            <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-md border border-white/20 rounded-full px-3.5 py-1.5 mb-6 sm:mb-7">
              <span className="w-1.5 h-1.5 rounded-full bg-[#93C5FD] shrink-0" />
              <span className="text-[10px] sm:text-xs font-bold tracking-[0.2em] text-blue-100 uppercase">
                Bulacao, Cebu City
              </span>
            </div>

            {/* Giant Two-Tone Display Brand */}
            <h1 className="text-[3.25rem] sm:text-7xl lg:text-8xl font-black tracking-tight leading-[0.95] uppercase select-none">
              <span className="text-white">EZ </span>
              <span className="text-[#93C5FD]">DINK</span>
            </h1>

            {/* Rule + Subtitle */}
            <div className="flex items-center justify-center sm:justify-start gap-3 sm:gap-4 mt-3.5 sm:mt-5">
              <span className="w-6 sm:w-8 h-[1px] bg-blue-300/60" />
              <span className="text-[11px] sm:text-sm font-bold tracking-[0.28em] text-blue-100 uppercase">
                Pickleball Hub
              </span>
              <span className="w-6 h-[1px] bg-blue-300/60 sm:hidden" />
            </div>

            {/* Tagline */}
            <p className="mt-5 sm:mt-7 text-base sm:text-2xl text-slate-200 leading-relaxed max-w-xl mx-auto sm:mx-0">
              <span className="font-extrabold text-white block sm:inline">
                LET&apos;S PLAY. LET&apos;S DINK.
              </span>{" "}
              <span className="block sm:inline text-blue-100/90 text-sm sm:text-xl mt-1 sm:mt-0">
                2 tournament-grade courts and effortless online reservations.
              </span>
            </p>

            {/* Hours & Rates Quick-Info Cards */}
            <div className="mt-6 sm:mt-8 grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3.5 max-w-xl mx-auto sm:mx-0 text-left">
              <div className="flex items-start gap-3 bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl px-4 py-3">
                <Clock className="w-4 h-4 text-[#93C5FD] shrink-0 mt-0.5" />
                <div className="text-xs sm:text-[13px] leading-snug">
                  <p className="font-bold text-white uppercase tracking-wider text-[10px] mb-0.5">
                    Open Hours
                  </p>
                  <p className="text-blue-50/95">
                    Mon–Thu: 6 AM – 10 PM
                  </p>
                  <p className="text-blue-50/95">
                    Fri–Sun: 6 AM – 12 AM
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl px-4 py-3">
                <Tag className="w-4 h-4 text-[#93C5FD] shrink-0 mt-0.5" />
                <div className="text-xs sm:text-[13px] leading-snug">
                  <p className="font-bold text-white uppercase tracking-wider text-[10px] mb-0.5">
                    Hourly Rates
                  </p>
                  <p className="text-blue-50/95">
                    6 AM – 5 PM:{" "}
                    <span className="font-extrabold text-white">₱400/hr</span>
                  </p>
                  <p className="text-blue-50/95">
                    5 PM onwards:{" "}
                    <span className="font-extrabold text-white">₱500/hr</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Dual CTA Buttons */}
            <div className="mt-6 sm:mt-8 flex flex-col sm:flex-row gap-3 sm:gap-4 max-w-xl mx-auto sm:mx-0">
              <a
                href="#reserve"
                className="group w-full sm:w-auto inline-flex items-center justify-center gap-2.5 bg-white hover:bg-blue-50 text-[#0F2557] font-extrabold text-xs sm:text-sm tracking-[0.14em] uppercase px-7 sm:px-8 py-3.5 sm:py-4 rounded-xl shadow-lg shadow-black/20 hover:-translate-y-0.5 transition-all"
              >
                Reserve Your Court
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </a>
              <Link
                href="/facilities"
                className="w-full sm:w-auto inline-flex items-center justify-center bg-white/10 hover:bg-white/20 text-white border border-white/25 font-bold text-xs sm:text-sm tracking-[0.14em] uppercase px-7 sm:px-8 py-3.5 sm:py-4 rounded-xl backdrop-blur-md transition-all"
              >
                Explore Facilities
              </Link>
            </div>

            {/* Location & Contact Strip */}
            <div className="mt-8 sm:mt-10 pt-5 sm:pt-6 border-t border-white/15 flex flex-col sm:flex-row sm:flex-wrap items-center sm:items-center gap-2.5 sm:gap-x-7 sm:gap-y-2 text-xs sm:text-sm text-blue-100/90">
              <span className="inline-flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#93C5FD] shrink-0" />
                <span>St. Jude Acres, Bulacao, Cebu City</span>
              </span>
              <a
                href="tel:09694396555"
                className="inline-flex items-center gap-2 hover:text-white transition-colors font-semibold"
              >
                <Phone className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#93C5FD] shrink-0" />
                0969 439 6555
              </a>
              <span className="inline-flex items-center gap-2">
                <MessageCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#93C5FD] shrink-0" />
                <span>EZ Dink Pickleball Hub</span>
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
