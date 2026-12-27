import type { Metadata } from "next";
import { ExternalLink, FileText } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import BackToReservationButton from "@/components/BackToReservationButton";

export const metadata: Metadata = {
  title: "Customer Terms and Conditions",
  description:
    "Customer Terms and Conditions and Booking Agreement for EZ DINK Pickleball Hub.",
};

const TERMS_DOC_URL =
  "https://docs.google.com/document/d/1pYtjo6TMtJyJGjXkXKd_a0ZHrilROKWIOwlNiTvklUo/edit?tab=t.0";
const TERMS_DOC_PREVIEW_URL =
  "https://docs.google.com/document/d/1pYtjo6TMtJyJGjXkXKd_a0ZHrilROKWIOwlNiTvklUo/preview";

export default function TermsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <Navbar />

      {/* Deep Navy Banner */}
      <section className="bg-[#0F2557] text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="flex items-center gap-3 mb-3">
            <span className="w-6 h-[1px] bg-blue-300/60" />
            <span className="text-[11px] font-bold tracking-[0.25em] text-[#93C5FD] uppercase">
              EZ DINK PICKLEBALL HUB
            </span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight">
            Customer Terms &amp; Conditions
          </h1>
          <p className="mt-2 text-base sm:text-lg text-blue-100/90">
            Please review our court reservation rules, payment policy, and
            facility guidelines before confirming your booking.
          </p>
        </div>
      </section>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <BackToReservationButton />

          <a
            href={TERMS_DOC_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2557] hover:bg-[#1D4ED8] text-white text-sm font-bold transition-colors"
          >
            <FileText className="w-4 h-4" />
            Open Full Document
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* Embedded Agreement Document */}
        <div className="bg-white rounded-3xl border border-stone-200 shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-stone-200 bg-amber-50 text-amber-900 text-sm font-bold">
            Note that once payment is sent and booking is confirmed, payment is
            non-refundable.
          </div>
          <iframe
            src={TERMS_DOC_PREVIEW_URL}
            title="EZ Dink Pickleball Hub Customer Terms and Conditions"
            className="w-full min-h-[75vh] border-0 bg-white"
          />
        </div>
      </main>

      <Footer />
    </div>
  );
}
