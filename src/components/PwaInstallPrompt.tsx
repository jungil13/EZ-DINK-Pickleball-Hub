"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Download, X, Smartphone, Monitor } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_KEY = "ezdink_pwa_dismissed_at";
const DISMISS_DURATION_MS = 3 * 24 * 60 * 60 * 1000; // 3 days

function isDismissedRecently(): boolean {
  try {
    const raw = window.localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < DISMISS_DURATION_MS;
  } catch {
    return false;
  }
}

export default function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showPopup, setShowPopup] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    // Register service worker for PWA installability
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((err) => {
        console.error("Service worker registration failed:", err);
      });
    }

    // Don't show if already running as an installed app
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;
    if (isStandalone) return;

    const ua = window.navigator.userAgent.toLowerCase();
    const androidDevice = /android/.test(ua);
    setIsAndroid(androidDevice);

    const dismissed = isDismissedRecently();

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      if (!isDismissedRecently()) {
        setShowPopup(true);
      }
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setShowPopup(false);
      setShowGuide(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    // On Android, show the install pop-up after a short delay even if the browser
    // hasn't fired beforeinstallprompt yet (e.g., manual menu install).
    let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
    if (androidDevice && !dismissed) {
      fallbackTimer = setTimeout(() => {
        setShowPopup(true);
      }, 2000);
    }

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
  }, []);

  function handleDismiss() {
    setShowPopup(false);
    setShowGuide(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
  }

  async function handleInstallClick() {
    if (!deferredPrompt) {
      setShowGuide(true);
      return;
    }

    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        setShowPopup(false);
      } else {
        handleDismiss();
      }
      setDeferredPrompt(null);
    } catch (err) {
      console.error("PWA install error:", err);
      setShowGuide(true);
    } finally {
      setInstalling(false);
    }
  }

  if (!showPopup) return null;

  return (
    <div
      role="dialog"
      aria-label="Download EZ DINK App"
      className="fixed bottom-4 inset-x-4 sm:left-auto sm:right-5 sm:bottom-5 sm:w-[370px] z-50"
    >
      <div className="bg-white/95 backdrop-blur-xl rounded-2xl border border-slate-200 shadow-2xl shadow-blue-950/20 p-4 sm:p-5">
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install prompt"
          className="absolute top-3 right-3 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-3.5 pr-6">
          <div className="relative w-12 h-12 rounded-full overflow-hidden border border-slate-200 shrink-0 shadow-xs bg-[#0F2557]">
            <Image
              src="/icons/icon-192x192-maskable.png"
              alt="EZ DINK App Icon"
              fill
              className="object-cover"
            />
          </div>

          <div className="min-w-0">
            <p className="text-sm sm:text-base font-extrabold text-[#0F2557] leading-tight">
              Download EZ DINK App
            </p>
            <p className="text-xs sm:text-[13px] text-slate-600 mt-1 leading-snug">
              Install on your {isAndroid ? "Android phone" : "desktop"} for
              faster, one-tap court bookings.
            </p>
          </div>
        </div>

        {showGuide && !deferredPrompt ? (
          <div className="mt-3.5 p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-slate-700 space-y-1">
            <p className="font-bold text-[#0F2557] flex items-center gap-1.5">
              {isAndroid ? (
                <Smartphone className="w-3.5 h-3.5 text-[#1D4ED8]" />
              ) : (
                <Monitor className="w-3.5 h-3.5 text-[#1D4ED8]" />
              )}
              How to install:
            </p>
            {isAndroid ? (
              <p>
                Tap your browser menu (<strong>⋮</strong>) at the top-right,
                then select <strong>&ldquo;Install app&rdquo;</strong> or{" "}
                <strong>&ldquo;Add to Home screen&rdquo;</strong>.
              </p>
            ) : (
              <p>
                Click the install icon in your browser&apos;s address bar, or
                open the menu (<strong>⋮</strong>) and choose{" "}
                <strong>&ldquo;Install EZ DINK&rdquo;</strong>.
              </p>
            )}
          </div>
        ) : null}

        <div className="mt-4 flex items-center gap-2.5">
          <button
            type="button"
            disabled={installing}
            onClick={handleInstallClick}
            className="flex-1 inline-flex items-center justify-center gap-2 bg-[#0F2557] hover:bg-[#1D4ED8] disabled:opacity-60 text-white font-bold text-xs sm:text-sm py-2.5 px-4 rounded-xl shadow-sm transition-colors"
          >
            <Download className="w-4 h-4" />
            {installing
              ? "Installing..."
              : deferredPrompt
              ? "Install App"
              : "How to Install"}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 font-semibold text-xs sm:text-sm transition-colors"
          >
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
