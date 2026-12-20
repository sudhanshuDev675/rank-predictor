"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  BarChart3,
  BookMarked,
  CheckCircle2,
  Clock,
  Sliders,
  Sparkles,
} from "lucide-react";

type WalkthroughTab = "generate" | "practice" | "analyze" | "improve";

const TABS: Array<{
  id: WalkthroughTab;
  label: string;
  subtitle: string;
  href: string;
  cta: string;
}> = [
  {
    id: "generate",
    label: "1. Generate",
    subtitle: "Configure examination, chapters, difficulty distribution, and output PDF or CBT mode.",
    href: "/ai-test-paper-generator",
    cta: "Launch AI Test Studio",
  },
  {
    id: "practice",
    label: "2. Practice",
    subtitle: "Attempt online with countdown sync, question palette, mark-for-review, and autosave.",
    href: "/daily-practice",
    cta: "Try Daily Practice Challenge",
  },
  {
    id: "analyze",
    label: "3. Analyze",
    subtitle: "Inspect server-graded total score, negative marks, subject splits, and worked keys.",
    href: "/test-studio/dashboard",
    cta: "Open Student Analytics",
  },
  {
    id: "improve",
    label: "4. Improve",
    subtitle: "Convert wrong answers into SM-2 spaced repetition revisions inside your Mistake Notebook.",
    href: "/test-studio/dashboard",
    cta: "Review Mistake Notebook",
  },
];

export function ProductWalkthroughTabs({ selectedExamCode }: { selectedExamCode: string }) {
  const [activeTab, setActiveTab] = useState<WalkthroughTab>("generate");
  const activeMeta = TABS.find((t) => t.id === activeTab) || TABS[0];

  return (
    <section
      aria-label="Interactive Product Walkthrough"
      className="no-print space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-[#293147] dark:bg-[#101526] sm:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-[#F8FAFC] px-3 py-1 text-xs font-bold text-[#0F172A] dark:border-[#293147] dark:bg-[#171D30] dark:text-[#F8FAFC]">
            <Sparkles className="h-3.5 w-3.5 text-[#6366F1]" /> Inside ExamRank AI Pro
          </span>
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-3xl">
            Walk Through the Complete Study Loop
          </h2>
          <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
            Switch between screens below to preview how ExamRank AI Pro moves from blueprint
            generation to mistake-driven improvement (demonstration preview frames).
          </p>
        </div>

        {/* Interactive Tab Pills */}
        <div
          role="tablist"
          aria-label="Product workflow screens"
          className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-1.5 dark:border-[#293147] dark:bg-[#080B16]"
        >
          {TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                  active
                    ? "bg-[#6366F1] text-white shadow-xs"
                    : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-white"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Responsive Browser-Style Demonstration Frame */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-[#F8FAFC] shadow-sm dark:border-[#293147] dark:bg-[#080B16]">
        {/* Browser Chrome Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-[#293147] dark:bg-[#171D30]">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            <span className="ml-2 rounded-md bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] text-slate-600 dark:bg-[#080B16] dark:text-[#94A3B8]">
              examrankpredictor.in{activeMeta.href}
            </span>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Demonstration Screen Preview
          </span>
        </div>

        <div className="p-5 sm:p-6 animate-fade-slide-up" key={activeTab}>
          {activeTab === "generate" ? (
            <div className="grid gap-4 md:grid-cols-12">
              <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-[#293147] dark:bg-[#101526] md:col-span-7">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  <Sliders className="h-4 w-4 text-[#6366F1]" /> Test Configuration Engine
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-[#171D30]">
                    <div className="text-[10px] text-slate-400">Selected Exam</div>
                    <div className="font-bold text-[#0F172A] dark:text-white">Single Active Subscription</div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-[#171D30]">
                    <div className="text-[10px] text-slate-400">Daily Allowance</div>
                    <div className="font-bold text-[#16A36A] dark:text-[#22C55E]">10 Tests / Day (IST Reset)</div>
                  </div>
                </div>
                <div className="rounded-lg border border-dashed border-slate-200 p-3 text-xs text-[#475569] dark:border-[#293147] dark:text-[#94A3B8]">
                  Our test builder prioritizes verified bank questions first, filters out duplicate
                  problems, enforces exam marking rules (+4/-1, NAT, MSQ), and builds Sets A–D.
                </div>
              </div>
              <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 dark:border-[#293147] dark:bg-[#101526] md:col-span-5">
                <div className="space-y-2 text-xs">
                  <div className="font-bold text-[#0F172A] dark:text-white">Included Output Formats</div>
                  <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#22C55E]" /> Student Question Paper (PDF)
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#22C55E]" /> Answer Key + Worked Solutions
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#22C55E]" /> Interactive CBT Online Attempt
                  </div>
                </div>
                <Link
                  href={`/test-studio?exam=${encodeURIComponent(selectedExamCode)}`}
                  className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#6366F1] px-4 py-2 text-xs font-bold text-white"
                >
                  {activeMeta.cta} <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ) : activeTab === "practice" ? (
            <div className="grid gap-4 md:grid-cols-12">
              <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-[#293147] dark:bg-[#101526] md:col-span-8">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2 text-xs dark:border-[#293147]">
                  <span className="font-bold text-[#6366F1]">Section A · Single-Correct / Numerical</span>
                  <span className="inline-flex items-center gap-1 font-mono font-bold text-[#0F172A] dark:text-white">
                    <Clock className="h-3.5 w-3.5 text-[#6366F1]" /> Countdown Synced
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                  Clean distraction-free runner supporting keyboard navigation, full-screen practice mode,
                  mark-for-review flags, numerical tolerances, and automatic recovery if a page refreshes.
                </p>
              </div>
              <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 dark:border-[#293147] dark:bg-[#101526] md:col-span-4">
                <div>
                  <div className="text-xs font-bold text-[#0F172A] dark:text-white">Question Palette</div>
                  <div className="mt-2 grid grid-cols-5 gap-1.5">
                    {["Answered", "Saved", "Review", "Skipped", "Next"].map((state, idx) => (
                      <span
                        key={state}
                        className={`flex h-7 items-center justify-center rounded-md text-[10px] font-bold ${
                          idx < 2
                            ? "bg-emerald-100 text-[#16A36A] dark:bg-emerald-950/60 dark:text-[#22C55E]"
                            : idx === 2
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                            : "bg-slate-100 text-slate-600 dark:bg-[#171D30] dark:text-slate-300"
                        }`}
                      >
                        Q{idx + 1}
                      </span>
                    ))}
                  </div>
                </div>
                <Link
                  href={`/daily-practice?exam=${encodeURIComponent(selectedExamCode)}`}
                  className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#6366F1] px-4 py-2 text-xs font-bold text-white"
                >
                  {activeMeta.cta} <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ) : activeTab === "analyze" ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-[#293147] dark:bg-[#101526]">
              <div className="max-w-2xl space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#16A36A] dark:text-[#22C55E]">
                  <BarChart3 className="h-4 w-4" /> Deterministic Score &amp; Rank Scenario Bridge
                </div>
                <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                  After submission, inspect subject-wise net marks, negative marking impact, partial
                  credits, and indicative score scenarios (distinct from official ranks and only enabled
                  for comparable full mocks).
                </p>
              </div>
              <Link
                href="/test-studio/dashboard"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#6366F1] px-4 py-2.5 text-xs font-bold text-white"
              >
                {activeMeta.cta} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-[#293147] dark:bg-[#101526]">
              <div className="max-w-2xl space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#8B5CF6]">
                  <BookMarked className="h-4 w-4" /> SM-2 Spaced Repetition Mistake Notebook
                </div>
                <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                  Every incorrect answer automatically saves with editable notes, mistake-tag
                  corrections, bookmarking, mastery checkboxes, and 1-click reattempt paper generation.
                </p>
              </div>
              <Link
                href="/test-studio/dashboard"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#6366F1] px-4 py-2.5 text-xs font-bold text-white"
              >
                {activeMeta.cta} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
