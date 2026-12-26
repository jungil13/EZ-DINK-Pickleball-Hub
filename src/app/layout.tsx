import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Outfit } from "next/font/google";
import "./globals.css";
import AosProvider from "@/components/AosProvider";
import NavigationProgress from "@/components/NavigationProgress";
import PwaInstallPrompt from "@/components/PwaInstallPrompt";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["600", "700", "800", "900"],
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const viewport: Viewport = {
  themeColor: "#0F2557",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "EZ DINK Pickleball Hub | Court Reservations & Facilities",
    template: "%s | EZ DINK Pickleball Hub",
  },
  description:
    "Reserve your pickleball court in seconds at EZ DINK Pickleball Hub in Bulacao, Cebu City. Let's Play. Let's Dink.",
  appleWebApp: {
    capable: true,
    title: "EZ DINK",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icons/favicon-64x64.png", sizes: "64x64", type: "image/png" },
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/icons/favicon-64x64.png",
    apple: "/icons/icon-192x192-maskable.png",
  },
  openGraph: {
    title: "EZ DINK Pickleball Hub | Let's Play. Let's Dink.",
    description:
      "2 tournament-grade courts in Bulacao, Cebu City. Check live schedules and reserve your pickleball court online.",
    siteName: "EZ DINK Pickleball Hub",
    locale: "en_PH",
    type: "website",
    images: [
      {
        url: "/images/hero-court.jpg",
        width: 1200,
        height: 630,
        alt: "EZ DINK Pickleball Hub Courts",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "EZ DINK Pickleball Hub | Let's Play. Let's Dink.",
    description:
      "2 tournament-grade courts in Bulacao, Cebu City. Check live schedules and reserve your pickleball court online.",
    images: ["/images/hero-court.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${outfit.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#F8FAFC] text-[#0F172A]">
        <NavigationProgress />
        <AosProvider>{children}</AosProvider>
        <PwaInstallPrompt />
      </body>
    </html>
  );
}
