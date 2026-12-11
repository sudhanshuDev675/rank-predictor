"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BarChart3, Lock, ShieldCheck, SlidersHorizontal } from "lucide-react";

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
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-semibold tracking-tight text-slate-900">
                Rank Predictor
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                Quantile LightGBM
              </span>
            </div>
            <p className="hidden text-xs text-slate-500 sm:block">
              Config-driven multi-shift normalization &amp; percentile engine
            </p>
          </div>
        </Link>

        <nav className="flex items-center gap-1.5 rounded-xl bg-slate-100 p-1">
          <Link
            href="/"
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
              isPredictor
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            Predictor
          </Link>
          <Link
            href="/admin"
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
              isAdmin
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Exam Manager</span>
            {adminUnlocked ? (
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-label="Admin unlocked" />
            ) : (
              <Lock className="h-3.5 w-3.5 text-slate-400" aria-label="Admin locked" />
            )}
          </Link>
        </nav>
      </div>
    </header>
  );
}
