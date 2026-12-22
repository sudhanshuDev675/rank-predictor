"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  LayoutDashboard,
  Menu,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from "lucide-react";

import { BrandLogo } from "@/components/BrandLogo";
import { useTheme } from "@/components/ThemeProvider";
import { ADMIN_AUTH_EVENT, fetchAdminAuthStatus } from "@/lib/api";
import { DAILY_MOCK_TEST_LIMIT } from "@/lib/site";
import { fetchCurrentStudent, STUDENT_AUTH_EVENT, type StudentSessionData } from "@/lib/testStudioApi";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/ai-test-paper-generator", label: "AI Test Studio" },
  { href: "/#rank-predictors", label: "Rank Predictors" },
  { href: "/college-predictor", label: "College Predictors" },
  { href: "/test-generator/pricing", label: "Pricing" },
];

export function Navbar() {
  const pathname = usePathname();
  const isAdmin = pathname.startsWith("/admin");
  const { theme, mounted, toggleTheme } = useTheme();
  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(false);
  const [studentSession, setStudentSession] = useState<StudentSessionData | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const checkIfStale = useRef<() => void>(() => {});

  useEffect(() => {
    let adminRead = 0;
    let studentRead = 0;
    const syncAuth = () => {
      const read = ++adminRead;
      fetchAdminAuthStatus()
        .then((status) => {
          if (read === adminRead) setAdminUnlocked(status.authenticated);
        })
        .catch(() => {
          if (read === adminRead) setAdminUnlocked(false);
        });
    };
    const syncStudent = () => {
      const read = ++studentRead;
      fetchCurrentStudent()
        .then((me) => {
          if (read === studentRead) setStudentSession(me);
        })
        .catch(() => {
          if (read === studentRead) setStudentSession(null);
        });
    };
    let lastCheck = 0;
    checkIfStale.current = () => {
      if (Date.now() - lastCheck < 60_000) return;
      lastCheck = Date.now();
      syncAuth();
      syncStudent();
    };
    window.addEventListener(STUDENT_AUTH_EVENT, syncStudent);
    window.addEventListener(ADMIN_AUTH_EVENT, syncAuth);
    return () => {
      adminRead++;
      studentRead++;
      window.removeEventListener(STUDENT_AUTH_EVENT, syncStudent);
      window.removeEventListener(ADMIN_AUTH_EVENT, syncAuth);
    };
  }, []);

  useEffect(() => {
    checkIfStale.current();
    setMobileMenuOpen(false);
  }, [pathname]);

  const hasActiveSub = Boolean(studentSession?.authenticated && studentSession?.subscription?.active);

  return (
    <header className="no-print sticky top-0 z-40 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md dark:border-[#314056] dark:bg-[#111827]/95">
      {/* Compact Announcement Banner */}
      <div className="border-b border-[#E2E8F0]/70 bg-[#111827] px-3 py-1.5 text-center text-[11px] font-medium text-slate-200 dark:border-[#314056] dark:bg-[#182233]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
          <span className="inline-flex items-center gap-1 font-semibold text-indigo-300">
            <Sparkles className="h-3 w-3 text-[#8B5CF6]" />
            ExamRank AI Pro
          </span>
          <span className="text-slate-300">
            Your chosen exam · Up to {DAILY_MOCK_TEST_LIMIT} mock tests daily · ₹49/month
          </span>
          <Link
            href="/#command-center"
            className="font-bold text-white underline decoration-indigo-400 underline-offset-2 hover:text-indigo-200"
          >
            Try Free 5-Q Demo →
          </Link>
        </div>
      </div>

      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label="ExamRankPredictor Home"
          className="min-w-0 shrink-0 transition-opacity hover:opacity-95"
        >
          <BrandLogo />
        </Link>

        {/* Desktop Primary Navigation */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((item) => {
            const isStudio = item.href === "/ai-test-paper-generator";
            const active =
              item.href === "/"
                ? pathname === "/"
                : item.href === "/test-generator/pricing"
                ? pathname === "/test-generator/pricing"
                : item.href === "/college-predictor"
                ? pathname.includes("college-predictor")
                : item.href === "/ai-test-paper-generator"
                ? pathname.includes("test-paper-generator") || pathname.startsWith("/test-studio")
                : false;

            if (isStudio) {
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-bold transition-all lg:px-3.5 lg:text-sm ${
                    active
                      ? "border-[#6366F1] bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] text-white shadow-sm"
                      : "border-[#6366F1]/30 bg-[#6366F1]/10 text-[#4F46E5] hover:border-[#6366F1] hover:bg-[#6366F1] hover:text-white dark:border-[#6366F1]/40 dark:bg-[#6366F1]/15 dark:text-indigo-200 dark:hover:bg-[#6366F1] dark:hover:text-white"
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                  <span className="rounded-full bg-[#6366F1] px-2 py-0.5 text-[10px] font-bold text-white">
                    ₹49/mo
                  </span>
                </Link>
              );
            }

            return (
              <Link
                key={item.label}
                href={item.href}
                className={`inline-flex items-center whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors lg:px-3 lg:text-sm ${
                  active
                    ? "bg-slate-100 text-[#0F172A] dark:bg-[#171D30] dark:text-[#F8FAFC]"
                    : "text-[#475569] hover:bg-slate-100/80 hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:bg-[#171D30] dark:hover:text-[#F8FAFC]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Utility Controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {hasActiveSub ? (
            <Link
              href="/test-studio/dashboard"
              className="hidden items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-[#16A36A] transition hover:bg-emerald-100 dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-[#22C55E] sm:inline-flex"
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              <span>
                Dashboard ({studentSession?.daily_usage?.remaining_tests ?? DAILY_MOCK_TEST_LIMIT}/
                {studentSession?.daily_usage?.daily_limit ?? DAILY_MOCK_TEST_LIMIT})
              </span>
            </Link>
          ) : (
            <span className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#16A36A] dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-[#22C55E] xl:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5" />
              Free Tools · No Signup
            </span>
          )}

          {/* Mobile Compact AI Studio Shortcut */}
          <Link
            href="/ai-test-paper-generator"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-[#6366F1] px-2.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#4F46E5] md:hidden"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>AI Studio</span>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              mounted && theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            title={mounted && theme === "dark" ? "Light mode" : "Dark mode"}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#111827] transition hover:border-slate-300 hover:bg-slate-50 dark:border-[#314056] dark:bg-[#182233] dark:text-[#F8FAFC] dark:hover:bg-[#1F2B3E] sm:h-10 sm:w-10 cursor-pointer"
          >
            {mounted && theme === "dark" ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {adminUnlocked ? (
            <Link
              href="/admin"
              title="Admin Exam Manager"
              className={`hidden items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition sm:inline-flex ${
                isAdmin
                  ? "border-[#6366F1] bg-[#6366F1] text-white shadow-xs"
                  : "border-slate-200 bg-white text-[#475569] hover:border-slate-300 hover:text-[#0F172A] dark:border-[#293147] dark:bg-[#171D30] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
              }`}
            >
              <ShieldCheck className={`h-3.5 w-3.5 ${isAdmin ? "text-white" : "text-[#22C55E]"}`} />
              <span>Admin</span>
            </Link>
          ) : null}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#111827] transition hover:bg-slate-50 dark:border-[#314056] dark:bg-[#182233] dark:text-[#F8FAFC] md:hidden cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen ? (
        <div className="border-t border-slate-200 bg-white px-4 py-3 dark:border-[#293147] dark:bg-[#080B16] md:hidden">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            <Link
              href="/ai-test-paper-generator"
              onClick={() => setMobileMenuOpen(false)}
              className="mb-1 flex items-center justify-between rounded-xl bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] px-3.5 py-2.5 text-sm font-bold text-white shadow-xs"
            >
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-4 w-4" /> AI Test Studio · {DAILY_MOCK_TEST_LIMIT} Tests/Day
              </span>
              <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px]">₹49/mo</span>
            </Link>
            {NAV_LINKS.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#0F172A] transition hover:bg-slate-100 dark:text-[#F8FAFC] dark:hover:bg-[#171D30]"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/test-studio/dashboard"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#4F46E5] transition hover:bg-slate-100 dark:text-indigo-300 dark:hover:bg-[#171D30]"
            >
              Student Dashboard {hasActiveSub ? "(Subscribed)" : ""}
            </Link>
            <Link
              href="/daily-practice"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#0F172A] transition hover:bg-slate-100 dark:text-[#F8FAFC] dark:hover:bg-[#171D30]"
            >
              Daily Practice Challenge
            </Link>
            <Link
              href="/chapters"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#0F172A] transition hover:bg-slate-100 dark:text-[#F8FAFC] dark:hover:bg-[#171D30]"
            >
              Chapter Practice Guides
            </Link>
            <Link
              href="/about"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#0F172A] transition hover:bg-slate-100 dark:text-[#F8FAFC] dark:hover:bg-[#171D30]"
            >
              About &amp; Methodology
            </Link>
            {adminUnlocked ? (
              <Link
                href="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className="mt-1 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-[#0F172A] dark:border-[#293147] dark:bg-[#171D30] dark:text-[#F8FAFC]"
              >
                <span>Exam Manager (Admin)</span>
                <ShieldCheck className="h-4 w-4 text-[#22C55E]" />
              </Link>
            ) : null}
          </nav>
        </div>
      ) : null}
    </header>
  );
}
