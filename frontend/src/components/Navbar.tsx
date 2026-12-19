"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Lock,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";

import { BrandLogo } from "@/components/BrandLogo";
import { useTheme } from "@/components/ThemeProvider";
import { ADMIN_AUTH_EVENT, fetchAdminAuthStatus } from "@/lib/api";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/ai-test-paper-generator", label: "AI Test Generator" },
  { href: "/college-predictor", label: "College Predictor" },
  { href: "/#exams", label: "All Exams" },
  { href: "/test-studio/dashboard", label: "Student Dashboard" },
  { href: "/about", label: "About Us" },
];

export function Navbar() {
  const pathname = usePathname();
  const isAdmin = pathname.startsWith("/admin");
  const { theme, mounted, toggleTheme } = useTheme();
  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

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

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  return (
    <header className="no-print sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl dark:border-slate-800 dark:bg-[#0B1221]/90">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label="ExamRankPredictor Home"
          className="shrink-0 transition-opacity hover:opacity-95"
        >
          <BrandLogo />
        </Link>

        {/* Desktop Primary Navigation */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-0.5 md:flex lg:gap-1">
          {NAV_LINKS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : item.href === "/about"
                ? pathname === "/about"
                : false;
            return (
              <Link
                key={item.label}
                href={item.href}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors lg:px-3.5 lg:text-sm ${
                  active
                    ? "bg-[#EEF2F9] text-[#101B33] dark:bg-[#16233F] dark:text-white"
                    : item.href === "/ai-test-paper-generator"
                    ? "border border-[#3478F6]/25 bg-[#3478F6]/8 text-[#101B33] hover:bg-[#3478F6] hover:text-white dark:bg-[#3478F6]/15 dark:text-white"
                    : "text-[#5A677D] hover:bg-slate-100/80 hover:text-[#101B33] dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white"
                }`}
              >
                <span>{item.label}</span>
                {item.href === "/ai-test-paper-generator" ? (
                  <span className="hidden rounded-full bg-[#3478F6] px-1.5 py-0.5 text-[10px] font-bold text-white xl:inline-block">
                    ₹49/mo
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        {/* Utility Controls */}
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#16A36A] dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-300 xl:inline-flex">
            <ShieldCheck className="h-3.5 w-3.5" />
            Free · No Signup
          </span>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              mounted && theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            title={mounted && theme === "dark" ? "Light mode" : "Dark mode"}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#202B3C] transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#16233F] dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
          >
            {mounted && theme === "dark" ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          <Link
            href="/admin"
            title="Admin Exam Manager"
            className={`hidden items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition sm:inline-flex ${
              isAdmin
                ? "border-[#3478F6] bg-[#3478F6] text-white shadow-xs"
                : "border-slate-200 bg-white text-[#5A677D] hover:border-slate-300 hover:text-[#101B33] dark:border-slate-700 dark:bg-[#16233F] dark:text-slate-300 dark:hover:text-white"
            }`}
          >
            {adminUnlocked ? (
              <ShieldCheck className={`h-3.5 w-3.5 ${isAdmin ? "text-white" : "text-[#16A36A]"}`} />
            ) : (
              <Lock className={`h-3.5 w-3.5 ${isAdmin ? "text-white" : "text-slate-400"}`} />
            )}
            <span>Admin</span>
          </Link>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#202B3C] transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#16233F] dark:text-slate-200 md:hidden cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen ? (
        <div className="border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#0B1221] md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            <Link
              href="/ai-test-paper-generator"
              onClick={() => setMobileMenuOpen(false)}
              className="mb-1 flex items-center justify-between rounded-xl bg-[#3478F6] px-3.5 py-2.5 text-sm font-bold text-white shadow-xs"
            >
              <span>AI Test Generator · 10 Tests/Day</span>
              <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px]">₹49/mo</span>
            </Link>
            {NAV_LINKS.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#202B3C] transition hover:bg-[#F5F7FB] dark:text-slate-200 dark:hover:bg-[#16233F]"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/daily-practice"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#202B3C] transition hover:bg-[#F5F7FB] dark:text-slate-200 dark:hover:bg-[#16233F]"
            >
              Daily Practice Challenge
            </Link>
            <Link
              href="/chapters"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#202B3C] transition hover:bg-[#F5F7FB] dark:text-slate-200 dark:hover:bg-[#16233F]"
            >
              Chapter Practice Guides
            </Link>
            <Link
              href="/contact"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#202B3C] transition hover:bg-[#F5F7FB] dark:text-slate-200 dark:hover:bg-[#16233F]"
            >
              Contact
            </Link>
            <Link
              href="/admin"
              onClick={() => setMobileMenuOpen(false)}
              className="mt-1 flex items-center justify-between rounded-xl border border-slate-200 bg-[#F5F7FB] px-3.5 py-2.5 text-sm font-semibold text-[#101B33] dark:border-slate-700 dark:bg-[#16233F] dark:text-white"
            >
              <span>Exam Manager (Admin)</span>
              {adminUnlocked ? (
                <ShieldCheck className="h-4 w-4 text-[#16A36A]" />
              ) : (
                <Lock className="h-4 w-4 text-slate-400" />
              )}
            </Link>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
