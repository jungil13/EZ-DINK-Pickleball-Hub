"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

export default function BackToReservationButton() {
  const router = useRouter();

  function handleClick() {
    if (typeof window !== "undefined" && window.opener && !window.opener.closed) {
      try {
        window.opener.focus();
      } catch {
        // Ignore cross-origin focus restrictions
      }
      window.close();
      return;
    }

    router.push("/#reserve");
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-sm font-bold text-[#0F2557] transition-colors"
    >
      <ArrowLeft className="w-4 h-4" />
      Back to Reservation
    </button>
  );
}
