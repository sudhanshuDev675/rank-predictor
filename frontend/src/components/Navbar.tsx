"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BarChart3, Lock, ShieldCheck, SlidersHorizontal, Sparkles } from "lucide-react";

import { ADMIN_AUTH_EVENT, fetchAdminAuthStatus } from "@/lib/api";

export function Navbar() {
  const pathname = usePathname();
  const isPredictor = pathname === "/";
  const isAdmin = pathname.startsWith("/admin");
  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    const syncAuth = () => {
      fetchAdminAuthStatus()
        .then((status) => {
          if (active) setAdminUnlocked(status.authenticated);
        })
        .catch(() => {
          if (active) setAdminUnlocked(false);
        });
    };
    syncAuth();
    window.addEventListener(ADMIN_AUTH_EVENT, syncAuth);
    return () => {
      active = false;
      window.removeEventListener(ADMIN_AUTH_EVENT, syncAuth);
    };
  }, [pathname]);

  return (
    <header className="sticky top-0 z-30 border-b border-indigo-100/80 bg-white/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="group flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white shadow-md shadow-indigo-500/25 transition-transform group-hover:scale-105">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-slate-900">
                Rank Predictor
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-indigo-50 to-fuchsia-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200/70">
                <Sparkles className="h-3 w-3 text-fuchsia-600" />
                Live AI
              </span>
              <span className="hidden items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/80 md:inline-flex">
                <ShieldCheck className="h-3 w-3 text-emerald-600" />
                No Signup Needed
              </span>
            </div>
            <p className="hidden text-xs text-slate-500 sm:block">
              Instant shift-normalized rank &amp; percentile calculator
            </p>
          </div>
        </Link>

        <nav className="flex items-center gap-1.5 rounded-2xl border border-slate-200/80 bg-slate-100/80 p-1">
          <Link
            href="/"
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-semibold transition-all ${
              isPredictor
                ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-500/25"
                : "text-slate-600 hover:bg-white/70 hover:text-slate-900"
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            <span>Predictor</span>
          </Link>
          <Link
            href="/admin"
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-semibold transition-all ${
              isAdmin
                ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-500/25"
                : "text-slate-600 hover:bg-white/70 hover:text-slate-900"
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Exam Manager</span>
            {adminUnlocked ? (
              <ShieldCheck
                className={`h-3.5 w-3.5 ${isAdmin ? "text-emerald-200" : "text-emerald-600"}`}
                aria-label="Admin unlocked"
              />
            ) : (
              <Lock
                className={`h-3.5 w-3.5 ${isAdmin ? "text-white/80" : "text-slate-400"}`}
                aria-label="Admin locked"
              />
            )}
          </Link>
        </nav>
      </div>
    </header>
  );
}
