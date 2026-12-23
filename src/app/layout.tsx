import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Outfit } from "next/font/google";
import "./globals.css";
import AosProvider from "@/components/AosProvider";
import NavigationProgress from "@/components/NavigationProgress";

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

export const metadata: Metadata = {
  title: "EZ DINK Pickleball Hub | Court Reservations & Facilities",
  description:
    "Reserve your pickleball court in seconds at EZ DINK Pickleball Hub. Let's Play. Let's Dink.",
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
      </body>
    </html>
  );
}
