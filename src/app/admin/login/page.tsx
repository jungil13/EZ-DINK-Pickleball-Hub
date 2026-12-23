"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Lock, AlertCircle, ArrowLeft, LogOut, Loader2 } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);

  useEffect(() => {
    const errParam = searchParams.get("error");
    if (errParam === "not_authorized") {
      setError(
        "Your account is signed in, but it is not registered as an active admin in public.profiles yet."
      );
    }

    if (isSupabaseConfigured()) {
      const supabase = createClient();
      supabase.auth.getUser().then(({ data: { user } }) => {
        if (user?.email) {
          setSignedInEmail(user.email);
        }
      });
    }
  }, [searchParams]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!isSupabaseConfigured()) {
      setError("Supabase environment variables are not configured.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError) {
        setError(authError.message || "Invalid email or password.");
      } else {
        router.push("/admin");
        router.refresh();
      }
    } catch {
      setError("Failed to sign in. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    setSignedInEmail(null);
    setError("");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[#0F2557] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-8 sm:p-10">
        <div className="flex flex-col items-center text-center mb-8">
          <div className="relative w-16 h-16 rounded-full overflow-hidden border-2 border-[#1D4ED8] mb-4">
            <Image
              src="/images/ez-dink-logo.jpg"
              alt="EZ DINK Logo"
              fill
              className="object-cover"
            />
          </div>
          <h1 className="text-2xl font-extrabold text-[#0F2557]">
            Admin Panel Sign In
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            Authorized EZ DINK Pickleball Hub administrators only
          </p>
        </div>

        {signedInEmail && (
          <div className="mb-5 p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-[#0F2557] flex items-center justify-between gap-2">
            <span>
              Signed in as <strong>{signedInEmail}</strong>
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1 font-bold text-red-600 hover:underline shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label
              htmlFor="admin-email"
              className="block text-sm font-bold text-stone-700 mb-1.5"
            >
              Admin Email
            </label>
            <input
              id="admin-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@ezdink.com"
              className="w-full px-4 py-3 rounded-xl border border-stone-300 focus:ring-2 focus:ring-[#1D4ED8] focus:border-[#1D4ED8] outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="block text-sm font-bold text-stone-700 mb-1.5"
            >
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-4 py-3 rounded-xl border border-stone-300 focus:ring-2 focus:ring-[#1D4ED8] focus:border-[#1D4ED8] outline-none"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white font-bold py-3.5 px-6 rounded-xl transition-colors"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Signing In...
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                Sign In to Admin
              </>
            )}
          </button>
        </form>

        <div className="mt-6 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-500 hover:text-[#1D4ED8]"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Public Website
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0F2557]" />}>
      <AdminLoginForm />
    </Suspense>
  );
}
