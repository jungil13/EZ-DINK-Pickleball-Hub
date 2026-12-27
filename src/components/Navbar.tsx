"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

export default function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const navLinks = [
    { href: "/#reserve", label: "RESERVATION" },
    { href: "/#reserve", label: "SCHEDULES" },
    { href: "/#check-status", label: "CHECK BOOKING STATUS" },
    { href: "/facilities", label: "FACILITIES" },
  ];

  function handleNavClick(
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string,
    closeMobile?: boolean
  ) {
    if (closeMobile) setMobileOpen(false);

    if (pathname === "/" && href.startsWith("/#")) {
      const targetId = href.slice(2);
      const targetEl = document.getElementById(targetId);
      if (targetEl) {
        e.preventDefault();
        targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
        window.history.replaceState(null, "", href);
      }
    }
  }

  return (
    <>
      <header
        className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${
          scrolled
            ? "bg-white/65 backdrop-blur-xl shadow-lg shadow-blue-950/5 border-b border-white/60"
            : "bg-white/85 backdrop-blur-md border-b border-slate-200/70"
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-20">
            {/* Left: EZ DINK Logo */}
            <Link
              href="/"
              className="flex items-center gap-3 group focus:outline-none"
            >
              <div className="relative w-11 h-11 rounded-full overflow-hidden border border-slate-200/80 shadow-xs group-hover:scale-105 transition-transform duration-300">
                <Image
                  src="/images/ez-dink-logo.jpg"
                  alt="EZ DINK Pickleball Hub Logo"
                  fill
                  className="object-cover"
                  priority
                />
              </div>
              <div className="hidden sm:block">
                <span className="block font-display text-base font-black tracking-tight text-[#0F2557] leading-none">
                  EZ DINK
                </span>
                <span className="block text-[10px] font-bold tracking-[0.2em] text-[#1D4ED8] uppercase mt-1">
                  Pickleball Hub
                </span>
              </div>
            </Link>

            {/* Center: Clean Uppercase Navigation */}
            <nav className="hidden md:flex items-center gap-6 lg:gap-9">
              {navLinks.map((link) => {
                const isActive =
                  link.href === "/facilities"
                    ? pathname === "/facilities"
                    : link.label === "RESERVATION" && pathname === "/";
                return (
                  <Link
                    key={link.label}
                    href={link.href}
                    onClick={(e) => handleNavClick(e, link.href)}
                    className={`text-xs font-bold tracking-[0.16em] uppercase whitespace-nowrap transition-all duration-200 py-1 ${
                      isActive
                        ? "text-[#1D4ED8] border-b-2 border-[#1D4ED8]"
                        : "text-slate-600 hover:text-[#0F2557]"
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </nav>

            {/* Right: Deep Navy Book Now Button */}
            <div className="hidden md:flex items-center">
              <Link
                href="/#reserve"
                onClick={(e) => handleNavClick(e, "/#reserve")}
                className="inline-flex items-center justify-center bg-[#0F2557] hover:bg-[#1D4ED8] text-white font-bold text-sm px-6 py-3 rounded-xl shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200"
              >
                Book Now
              </Link>
            </div>

            {/* Mobile Menu Button */}
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2.5 rounded-xl text-slate-700 hover:bg-white/70 border border-slate-200/80 transition-colors"
            >
              {mobileOpen ? (
                <X className="w-6 h-6" />
              ) : (
                <Menu className="w-6 h-6" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Glassy Dropdown */}
        {mobileOpen && (
          <div className="md:hidden bg-white/90 backdrop-blur-xl border-b border-slate-200/70 px-4 pt-2 pb-5 space-y-2 shadow-xl">
            {navLinks.map((link) => {
              const isActive =
                link.href === "/facilities"
                  ? pathname === "/facilities"
                  : link.label === "RESERVATION" && pathname === "/";
              return (
                <Link
                  key={link.label}
                  href={link.href}
                  onClick={(e) => handleNavClick(e, link.href, true)}
                  className={`block px-4 py-3.5 rounded-xl text-sm font-bold tracking-[0.15em] uppercase transition-colors ${
                    isActive
                      ? "bg-blue-50 text-[#1D4ED8]"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
            <Link
              href="/#reserve"
              onClick={(e) => handleNavClick(e, "/#reserve", true)}
              className="flex items-center justify-center w-full bg-[#0F2557] hover:bg-[#1D4ED8] text-white font-bold text-base px-6 py-4 rounded-xl mt-2 transition-colors"
            >
              Book Now
            </Link>
          </div>
        )}
      </header>
      {/* Spacer for fixed navbar */}
      <div className="h-20" />
    </>
  );
}
