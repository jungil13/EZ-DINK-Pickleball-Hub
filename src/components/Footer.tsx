import Link from "next/link";
import Image from "next/image";
import { MapPin, Phone, MessageCircle } from "lucide-react";

export default function Footer() {
  return (
    <footer className="bg-[#0F2557] text-slate-200 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="relative w-12 h-12 rounded-full overflow-hidden border border-blue-300/40 shrink-0">
              <Image
                src="/images/ez-dink-logo.jpg"
                alt="EZ DINK Logo"
                fill
                className="object-cover"
              />
            </div>
            <div>
              <p className="text-lg font-extrabold text-white tracking-tight">
                EZ DINK Pickleball Hub
              </p>
              <p className="text-sm text-blue-300 font-medium">
                Let&apos;s Play. Let&apos;s Dink.
              </p>
            </div>
          </div>

          {/* Contact & Location Details */}
          <div className="space-y-2.5 text-sm text-slate-300">
            <p className="font-bold text-white uppercase tracking-wider text-xs">
              Visit & Contact Us
            </p>
            <p className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-blue-300 shrink-0 mt-0.5" />
              <span>
                Gumamela Street, St. Jude Acres, Bulacao, Cebu City,
                Philippines, 6000
              </span>
            </p>
            <p className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-blue-300 shrink-0" />
              <a
                href="tel:09694396555"
                className="hover:text-white transition-colors font-semibold"
              >
                0969 439 6555
              </a>
            </p>
            <p className="flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-blue-300 shrink-0" />
              <span>Messenger: EZ Dink Pickleball Hub</span>
            </p>
          </div>

          {/* Quick Links */}
          <div className="text-sm text-slate-300 md:text-right space-y-2">
            <p className="font-bold text-white uppercase tracking-wider text-xs">
              Quick Navigation
            </p>
            <div className="flex flex-wrap md:justify-end gap-5">
              <Link
                href="/#reserve"
                className="hover:text-blue-300 transition-colors"
              >
                Reservation
              </Link>
              <Link
                href="/#check-status"
                className="hover:text-blue-300 transition-colors"
              >
                Check Booking Status
              </Link>
              <Link
                href="/facilities"
                className="hover:text-blue-300 transition-colors"
              >
                Facilities
              </Link>
            </div>
            <p className="text-xs text-slate-400 pt-2">
              © {new Date().getFullYear()} EZ DINK Pickleball Hub. All rights
              reserved.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
