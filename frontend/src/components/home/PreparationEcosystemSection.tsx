import Link from "next/link";
import { ArrowRight, Building2, Calculator, Sparkles } from "lucide-react";

export function PreparationEcosystemSection({
  selectedExamCode,
  onScrollToCalculator,
  onTryFreeDemo,
}: {
  selectedExamCode: string;
  onScrollToCalculator: () => void;
  onTryFreeDemo: () => void;
}) {
  return (
    <section
      id="rank-predictors"
      aria-label="ExamRankPredictor Complete Preparation Ecosystem"
      className="no-print space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-[#293147] dark:bg-[#101526] sm:p-8"
    >
      <div className="max-w-2xl space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#6366F1]/25 bg-[#6366F1]/10 px-3 py-1 text-xs font-bold text-[#4F46E5] dark:border-[#6366F1]/40 dark:bg-[#6366F1]/15 dark:text-indigo-200">
          Complete Preparation Journey
        </span>
        <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-3xl">
          From Your First Mock Test to Your Dream College.
        </h2>
        <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
          Practice rigorously in AI Test Studio, convert expected mock or exam marks into P10–P90 rank
          intervals for free, and evaluate historical admission cutoffs cleanly.
        </p>
      </div>

      {/* Connected 3-Stage Ecosystem Path */}
      <div className="relative grid gap-4 md:grid-cols-12">
        {/* Stage 1: Prepare (Visually Dominant Flagship Stage) */}
        <div className="flex flex-col justify-between rounded-2xl border-2 border-[#6366F1] bg-gradient-to-br from-[#6366F1]/8 via-white to-[#8B5CF6]/8 p-5 shadow-sm dark:border-[#6366F1] dark:from-[#6366F1]/20 dark:via-[#101526] dark:to-[#8B5CF6]/15 md:col-span-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="rounded-lg bg-[#6366F1] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
                Stage 1 · Prepare
              </span>
              <span className="text-[11px] font-bold text-[#4F46E5] dark:text-indigo-300">
                Flagship · ₹49/mo per Exam
              </span>
            </div>
            <h3 className="flex items-center gap-2 pt-1 font-display text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Sparkles className="h-5 w-5 text-[#6366F1]" /> AI Test Generator
            </h3>
            <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
              Generate up to 10 personalized mock tests daily, attempt online CBT mocks, export A4
              PDFs, and master weak chapters via spaced repetition.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onTryFreeDemo}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              Try Free 5-Q Demo <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <Link
              href={`/test-studio?exam=${encodeURIComponent(selectedExamCode)}`}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-[#0F172A] dark:border-[#293147] dark:bg-[#171D30] dark:text-white"
            >
              Open Studio
            </Link>
          </div>
        </div>

        {/* Stage 2: Predict (Free Rank Predictor) */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5 dark:border-[#293147] dark:bg-[#080B16] md:col-span-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="rounded-lg bg-emerald-100 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#16A36A] dark:bg-[#22C55E]/15 dark:text-[#22C55E]">
                Stage 2 · Predict
              </span>
              <span className="text-[11px] font-bold text-[#16A36A] dark:text-[#22C55E]">
                100% Free
              </span>
            </div>
            <h3 className="flex items-center gap-2 pt-1 font-display text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Calculator className="h-4 w-4 text-[#16A36A]" /> Free Rank Predictor
            </h3>
            <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
              Explore estimated Best-Case (P10), Expected (P50), and Conservative (P90) ranks plus
              equipercentile shift normalization across 12 exams.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onScrollToCalculator}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#6366F1] dark:bg-[#171D30] dark:hover:bg-[#6366F1] cursor-pointer"
            >
              Launch Calculator Below <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Stage 3: Discover (Free College Predictor) */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5 dark:border-[#293147] dark:bg-[#080B16] md:col-span-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="rounded-lg bg-slate-200 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#0F172A] dark:bg-[#171D30] dark:text-slate-200">
                Stage 3 · Discover
              </span>
              <span className="text-[11px] font-bold text-[#16A36A] dark:text-[#22C55E]">
                100% Free
              </span>
            </div>
            <h3 className="flex items-center gap-2 pt-1 font-display text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              <Building2 className="h-4 w-4 text-[#6366F1]" /> Free College Predictor
            </h3>
            <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
              Evaluate NITs, IIITs, IITs, AIIMS &amp; MBBS seats via official JoSAA, CSAB &amp; MCC
              historical cutoffs.
            </p>
          </div>
          <div className="mt-4">
            <Link
              href="/college-predictor"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] transition hover:border-[#6366F1] hover:text-[#4F46E5] dark:border-[#293147] dark:bg-[#171D30] dark:text-white"
            >
              Open College Finder <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
