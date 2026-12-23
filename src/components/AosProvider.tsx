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

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const el = entry.target as HTMLElement;
            const delay = el.getAttribute("data-aos-delay");
            if (delay) {
              el.style.transitionDelay = `${delay}ms`;
            }
            el.setAttribute("data-aos-visible", "true");
            observer.unobserve(el);
          }
        });
      },
      { threshold: 0.05, rootMargin: "0px 0px -20px 0px" }
    );

    elements.forEach((el) => {
      el.setAttribute("data-aos-ready", "true");
      observer.observe(el);
    });

    return () => observer.disconnect();
  }, [pathname]);

  return <>{children}</>;
}
