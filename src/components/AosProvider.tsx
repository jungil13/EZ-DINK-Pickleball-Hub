"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import AOS from "aos";
import "aos/dist/aos.css";

export default function AosProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    const initAos = () => {
      timer = setTimeout(() => {
        AOS.init({
          duration: 700,
          once: true,
          easing: "ease-out-cubic",
          offset: 30,
        });
        AOS.refreshHard();
      }, 250);
    };

    if (document.readyState === "complete") {
      initAos();
    } else {
      window.addEventListener("load", initAos, { once: true });
    }

    return () => {
      window.removeEventListener("load", initAos);
      if (timer) clearTimeout(timer);
    };
  }, [pathname]);

  return <>{children}</>;
}
