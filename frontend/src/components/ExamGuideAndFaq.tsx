"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Calculator,
  ChevronDown,
  LockOpen,
  Scale,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";

import { AdSlot } from "@/components/AdSlot";
import { RankTrendsAndCutoffs } from "@/components/RankTrendsAndCutoffs";
import { ADSENSE_SLOT_HOME } from "@/lib/site";
import type { ExamBlueprintConfig, ExamSummary } from "@/lib/types";

interface ExamGuideAndFaqProps {
  exams: ExamSummary[];
  activeBlueprint: ExamBlueprintConfig | null;
  onSimulateBenchmark?: (examId: string, targetMarks: number) => void;
}

const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Select your examination",
    body: "Choose from supported Indian competitive examinations — engineering, medical, management, law, civil services, or government recruitment.",
  },
  {
    step: "02",
    title: "Enter your marks or relevant details",
    body: "Use interactive subject sliders, validated numeric inputs, or import your official Digialm/NTA response sheet URL or HTML/CSV export.",
  },
  {
    step: "03",
    title: "Get your estimated rank and percentile",
    body: "Receive equipercentile shift-normalized scores, P10/P50/P90 rank bounds, category cutoff qualification status, and downloadable PDF/PNG reports.",
  },
];

const WHY_CHOOSE_FEATURES = [
  {
    icon: Sparkles,
    title: "Free rank predictions",
    body: "Full access to quantile intervals, what-if simulators, and PDF/image report exports at zero cost.",
  },
  {
    icon: Calculator,
    title: "Multiple exam calculators",
    body: "One unified platform powered by exam-specific marking rules, weights, shifts, and tie-breaker priorities.",
  },
  {
    icon: ShieldCheck,
    title: "No registration required",
    body: "Zero signup walls, zero OTPs, and zero phone-number collection — check scores privately in seconds.",
  },
  {
    icon: Scale,
    title: "Transparent methodology",
    body: "Every estimate displays Best-Case (P10), Expected (P50), and Conservative (P90) uncertainty intervals rather than false guarantees.",
  },
  {
    icon: Smartphone,
    title: "Mobile-friendly experience",
    body: "Touch-ready steppers, clean typography, responsive charts, and fast loading across phones, tablets, and desktops.",
  },
];

const FAQ_ITEMS = [
  {
    question: "Do I need to sign up or share my phone number to check my rank?",
    answer:
      "Never. ExamRankPredictor is 100% friction-free with zero lead-generation traps — no account signup, no OTP verification, and no phone number required.",
  },
  {
    question: "How does equipercentile shift normalization adjust my raw score?",
    answer:
      "When an exam conducts multiple sessions (such as JEE Main, CAT, CUET UG, or SSC CGL), tougher shifts naturally have lower raw averages. Equipercentile normalization maps your percentile inside your specific shift onto the baseline score scale.",
  },
  {
    question: "What do Best-Case (P10), Expected (P50), and Conservative (P90) ranks mean?",
    answer:
      "Small answer-key revisions, tie-breaker rules, and dense clustering around score bands affect final official ranks. Our LightGBM quantile models predict three calibrated bounds representing an 80% statistical confidence interval.",
  },
  {
    question: "How accurate are the response sheet negative-marking calculations?",
    answer:
      "Negative marking (+correct / incorrect / dropped question rules) is computed deterministically from each exam blueprint schema. Always review dropped or revised official keys alongside final exam body notices.",
  },
  {
    question: "Are category ranks and cutoff labels official?",
    answer:
      "No. Category ranks and historical cutoff badges (Likely Qualified, Borderline, Below Historical Cutoff) are statistical estimates derived from blueprint category shares and reference cutoffs. Always rely on official NTA, IIT, UPSC, IIM, or SSC scorecards for counseling.",
  },
  {
    question: "How can we report an updated exam scheme or cutoff?",
    answer:
      "Use our Contact page or email examrankpredictor@gmail.com with official syllabus/marking notifications to request blueprint updates.",
  },
];

export function ExamGuideAndFaq({
  exams,
  activeBlueprint,
  onSimulateBenchmark,
}: ExamGuideAndFaqProps) {
  const [openIndex, setOpenIndex] = useState<number>(0);

  return (
    <div className="mt-10 space-y-10">
      {/* AdSense Display Container */}
      <AdSlot slot={ADSENSE_SLOT_HOME} format="horizontal" />

      {/* How It Works */}
      <section
        id="how-it-works"
        aria-label="How ExamRankPredictor works"
        className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-8"
      >
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#3478F6]/10 px-3 py-1 text-xs font-bold text-[#3478F6] dark:bg-[#4F8BFF]/15 dark:text-[#4F8BFF]">
            <LockOpen className="h-3.5 w-3.5" />
            Simple 3-Step Workflow
          </span>
          <h2 className="mt-2.5 font-display text-xl font-extrabold tracking-tight text-[#101B33] dark:text-white sm:text-2xl">
            How ExamRankPredictor Works
          </h2>
          <p className="mt-1 text-sm text-[#5A677D] dark:text-slate-400">
            From raw subject scores or official response sheets to a clear quantile rank report in seconds.
          </p>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {HOW_IT_WORKS_STEPS.map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-slate-200 bg-[#F5F7FB]/80 p-5 transition hover:border-[#3478F6]/40 hover:bg-white dark:border-slate-800 dark:bg-[#16233F]/75 dark:hover:bg-[#16233F]"
            >
              <div className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#101B33] font-mono text-xs font-extrabold text-white dark:bg-[#3478F6]">
                {item.step}
              </div>
              <h3 className="mt-3 font-display text-base font-bold text-[#101B33] dark:text-white">
                {item.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5A677D] dark:text-slate-300">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Live API-Backed Previous-Year Benchmarks & Category Cutoffs */}
      <RankTrendsAndCutoffs
        exams={exams}
        activeBlueprint={activeBlueprint}
        onSimulateBenchmark={onSimulateBenchmark}
      />

      {/* Why Choose ExamRankPredictor */}
      <section
        aria-label="Why choose ExamRankPredictor"
        className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-8"
      >
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-[#16A36A] dark:bg-emerald-950/50 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Built for Indian Students
          </span>
          <h2 className="mt-2.5 font-display text-xl font-extrabold tracking-tight text-[#101B33] dark:text-white sm:text-2xl">
            Why Students Trust ExamRankPredictor
          </h2>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {WHY_CHOOSE_FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="rounded-2xl border border-slate-200 bg-[#F5F7FB]/70 p-4 dark:border-slate-800 dark:bg-[#16233F]/75"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#3478F6]/10 text-[#3478F6] dark:bg-[#4F8BFF]/20 dark:text-[#4F8BFF]">
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="mt-3 text-sm font-bold text-[#101B33] dark:text-white">
                  {feat.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#5A677D] dark:text-slate-300">
                  {feat.body}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Methodology Explanation */}
      <section
        id="methodology"
        aria-label="Statistical Rank Prediction Methodology"
        className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-8"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5 dark:border-slate-800">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F7FB] px-3 py-1 text-xs font-bold text-[#101B33] ring-1 ring-slate-200 dark:bg-[#16233F] dark:text-slate-200 dark:ring-slate-700">
              <BookOpen className="h-3.5 w-3.5 text-[#3478F6]" />
              Prediction Architecture
            </span>
            <h2 className="mt-2.5 font-display text-xl font-extrabold tracking-tight text-[#101B33] dark:text-white sm:text-2xl">
              Transparent Shift Normalization &amp; Quantile Modeling
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-[#5A677D] dark:text-slate-400">
              Instead of guessing from a flat total-score lookup table, our FastAPI + LightGBM pipeline models shift difficulty and uncertainty intervals.
            </p>
          </div>
          <Link
            href="/about"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-[#101B33] transition hover:border-[#3478F6] hover:text-[#3478F6] dark:border-slate-700 dark:bg-[#16233F] dark:text-white"
          >
            Read Full Methodology
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-[#F5F7FB]/80 p-4 dark:border-slate-800 dark:bg-[#16233F]/75">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#3478F6] dark:text-[#4F8BFF]">
              1. Equipercentile Shift Adjustment
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#5A677D] dark:text-slate-300">
              Multi-session raw totals are mapped via empirical quantile tables against the baseline difficulty shift, producing fair normalized marks and session Z-scores.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-[#F5F7FB]/80 p-4 dark:border-slate-800 dark:bg-[#16233F]/75">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#16A36A] dark:text-emerald-400">
              2. Non-Crossing Quantile Regressors
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#5A677D] dark:text-slate-300">
              Dedicated LightGBM models trained at <code className="font-mono">q = 0.1, 0.5, 0.9</code> incorporate subject weights and tie-breaker signals to enforce ordered Best, Expected, and Conservative bounds.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-[#F5F7FB]/80 p-4 dark:border-slate-800 dark:bg-[#16233F]/75">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#101B33] dark:text-slate-200">
              3. Reservation Category Scaling
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#5A677D] dark:text-slate-300">
              Predicted AIR ranges scale monotonically to category rank pools using configured population ratios and historical qualifying percentile cutoffs.
            </p>
          </div>
        </div>
      </section>

      {/* FAQ Accordion */}
      <section
        id="faq"
        aria-label="Frequently Asked Questions"
        className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-8"
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-extrabold tracking-tight text-[#101B33] dark:text-white">
              Frequently Asked Questions
            </h2>
            <p className="mt-1 text-sm text-[#5A677D] dark:text-slate-400">
              Clear answers about normalization, percentile interpretation, and estimate bounds.
            </p>
          </div>
          <Link
            href="/disclaimer"
            className="text-xs font-bold text-[#3478F6] hover:underline dark:text-[#4F8BFF]"
          >
            Read Official Disclaimer
          </Link>
        </div>

        <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-[#0B1221]">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.question}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-[#F5F7FB]/80 dark:hover:bg-[#16233F]/60 cursor-pointer"
                >
                  <span className="text-sm font-bold text-[#101B33] dark:text-white">
                    {item.question}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#5A677D] transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-[#3478F6]" : ""
                    }`}
                  />
                </button>
                {isOpen ? (
                  <div className="px-5 pb-4 text-xs leading-relaxed text-[#5A677D] dark:text-slate-300 sm:text-sm">
                    {item.answer}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
