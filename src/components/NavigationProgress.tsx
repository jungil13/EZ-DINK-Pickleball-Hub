"use client";

import { useEffect, useState, Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";

function NavigationProgressInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [navigating, setNavigating] = useState(false);

  // Stop spinner when route completes
  useEffect(() => {
    setNavigating(false);
  }, [pathname, searchParams]);

  // Listen to internal link clicks
  useEffect(() => {
    function onDocumentClick(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (!anchor) return;

      const href = anchor.getAttribute("href");
      if (
        !href ||
        anchor.hasAttribute("download") ||
        href.startsWith("#") ||
        href.startsWith("http") ||
        href.startsWith("blob:") ||
        href.startsWith("data:") ||
        href.startsWith("tel:") ||
        href.startsWith("mailto:") ||
        anchor.target === "_blank"
      ) {
        return;
      }

      // Same-page hash link like /#reserve while already on /
      if (href.startsWith("/#") && pathname === "/") {
        return;
      }

      const targetPath = href.split("#")[0] || "/";
      if (targetPath !== pathname) {
        setNavigating(true);
      }
    }

    document.addEventListener("click", onDocumentClick);
    return () => document.removeEventListener("click", onDocumentClick);
  }, [pathname]);

  if (!navigating) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-slate-900/25 backdrop-blur-[1px] flex items-center justify-center pointer-events-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl px-6 py-4 flex items-center gap-3">
        <Loader2 className="w-5 h-5 animate-spin text-[#1D4ED8]" />
        <span className="text-sm font-bold text-[#0F2557]">
          Loading page...
        </span>
      </div>
    </div>
  );
}

export default function NavigationProgress() {
  return (
    <Suspense fallback={null}>
      <NavigationProgressInner />
    </Suspense>
  );
}
