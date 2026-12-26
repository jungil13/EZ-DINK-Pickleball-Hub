"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export default function AosProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  useEffect(() => {
    const elements = Array.from(
      document.querySelectorAll<HTMLElement>("[data-aos]")
    );
    if (elements.length === 0) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReducedMotion || typeof Element.prototype.animate !== "function") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const el = entry.target as HTMLElement;
            const delay = Number(el.getAttribute("data-aos-delay") || 0);
            // Web Animations API avoids mutating DOM attributes/classes,
            // preventing React 19 / Next.js streaming hydration mismatches.
            el.animate(
              [
                { opacity: 0, transform: "translate3d(0, 20px, 0)" },
                { opacity: 1, transform: "translate3d(0, 0, 0)" },
              ],
              {
                duration: 650,
                delay,
                easing: "cubic-bezier(0.22, 1, 0.36, 1)",
                fill: "backwards",
              }
            );
            observer.unobserve(el);
          }
        });
      },
      { threshold: 0.05, rootMargin: "0px 0px -20px 0px" }
    );

    elements.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, [pathname]);

  return <>{children}</>;
}
