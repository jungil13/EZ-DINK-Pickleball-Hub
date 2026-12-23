import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import FacilitiesClient from "@/components/FacilitiesClient";
import { createAdminClient, isSupabaseConfigured } from "@/lib/supabase/server";
import type { FacilityImage, FacilityVideo } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Our Facilities",
  description:
    "Explore our cushioned tournament-grade courts, photo gallery, and video tours at EZ DINK Pickleball Hub.",
  openGraph: {
    title: "Our Facilities | EZ DINK Pickleball Hub",
    description:
      "Explore our cushioned tournament-grade courts, photo gallery, and video tours at EZ DINK Pickleball Hub.",
    images: [
      {
        url: "/images/hero-court.jpg",
        width: 1200,
        height: 630,
        alt: "EZ DINK Pickleball Hub Facilities",
      },
    ],
  },
};

export default async function FacilitiesPage() {
  let images: FacilityImage[] = [];
  let videos: FacilityVideo[] = [];

  if (isSupabaseConfigured()) {
    const supabase = createAdminClient();
    const [imagesRes, videosRes] = await Promise.all([
      supabase
        .from("facility_images")
        .select("*")
        .eq("is_published", true)
        .order("display_order"),
      supabase
        .from("facility_videos")
        .select("*")
        .eq("is_published", true)
        .order("display_order"),
    ]);

    images = (imagesRes.data ?? []) as FacilityImage[];
    videos = (videosRes.data ?? []) as FacilityVideo[];
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <Navbar />

      {/* A. Facilities Introduction */}
      <section className="relative overflow-hidden bg-[#0F2557] text-white">
        <div className="absolute inset-0">
          <Image
            src="/images/hero-court.jpg"
            alt="EZ DINK Facilities"
            fill
            priority
            className="object-cover opacity-30"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#09183A]/90 to-[#0F2557]/95" />
        </div>

        <div
          data-aos="fade-up"
          className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-24 text-center"
        >
          <div className="inline-flex items-center gap-2 bg-white/10 border border-white/20 rounded-full px-4 py-1.5 mb-5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#93C5FD]" />
            <span className="text-[11px] font-bold tracking-[0.22em] text-blue-100 uppercase">
              EZ DINK Pickleball Hub
            </span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-black tracking-tight uppercase">
            OUR <span className="text-[#93C5FD]">FACILITIES</span>
          </h1>
          <p className="mt-4 text-lg sm:text-xl text-blue-100/90 max-w-2xl mx-auto leading-relaxed">
            Explore our cushioned tournament-grade courts, shaded pavilions,
            comfortable players&apos; lounge, and vibrant pickleball community.
          </p>
        </div>
      </section>

      {/* B & C. Dynamic Gallery & Videos */}
      <main className="flex-1">
        <FacilitiesClient initialImages={images} initialVideos={videos} />

        {/* D. Book Now Section */}
        <section
          data-aos="fade-up"
          className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-20"
        >
          <div className="bg-[#0F2557] text-white rounded-3xl p-8 sm:p-14 text-center shadow-xl">
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight uppercase">
              READY TO <span className="text-[#93C5FD]">PLAY?</span>
            </h2>
            <p className="text-lg text-blue-100/90 mt-3 max-w-xl mx-auto">
              Grab your paddle and reserve your preferred court online in just a
              few clicks.
            </p>
            <div className="mt-8">
              <Link
                href="/#reserve"
                className="inline-flex items-center gap-3 bg-white hover:bg-blue-100 text-[#0F2557] font-extrabold text-sm tracking-[0.15em] uppercase px-9 py-4 rounded-lg shadow-lg transition-all"
              >
                RESERVE YOUR COURT
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
