import Link from "next/link";
import { ArrowRight, CheckCircle2, Play, ShieldCheck, Sparkles } from "lucide-react";

import { DAILY_MOCK_TEST_LIMIT } from "@/lib/site";

const INCLUDED_BENEFITS = [
  `Up to ${DAILY_MOCK_TEST_LIMIT} newly generated mock tests every day for your chosen exam`,
  "Chapter-wise, topic-wise, subject-wise, and weak-chapter practice",
  "Full-length examination simulations where 2027 bulletins are verified",
  "Detailed step-by-step solutions and verified answer keys",
  "Printable A4 PDF question papers, keys, and solution booklets (Sets A–D)",
  "Interactive online CBT test attempts with autosave & timer",
  "Subject & chapter performance analytics",
  "AI Mistake Notebook with SM-2 spaced repetition",
  "Bookmarked questions & weak-chapter recommendations",
];

export function SingleExamPricingSection({
  selectedExamCode,
  onLaunchDemo,
}: {
  selectedExamCode: string;
  onLaunchDemo: () => void;
}) {
  return (
    <section
      id="pricing"
      aria-label="ExamRank AI Pro Pricing"
      className="no-print rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs dark:border-[#314056] dark:bg-[#182233] sm:p-8 lg:p-10"
    >
      <div className="mx-auto max-w-4xl">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#6366F1]/30 bg-[#6366F1]/10 px-3 py-1 text-xs font-bold text-[#4F46E5] dark:border-[#6366F1]/40 dark:bg-[#6366F1]/15 dark:text-indigo-200">
            <Sparkles className="h-3.5 w-3.5" /> Single Transparent Student Plan
          </span>
          <h2 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-3xl">
            Serious Preparation. Student-Friendly Pricing.
          </h2>
          <p className="mt-2 text-sm text-[#475569] dark:text-[#94A3B8]">
            For one examination of your choice. No multi-tier upsells, no teacher plans, and free Rank
            &amp; College Predictors remain 100% open to everyone.
          </p>
        </div>

        <div className="mt-7 overflow-hidden rounded-2xl border border-[#6366F1]/35 bg-[#F8FAFC] dark:border-[#6366F1]/45 dark:bg-[#080B16]">
          <div className="grid gap-6 p-6 md:grid-cols-12 md:p-8">
            <div className="flex flex-col justify-between space-y-5 md:col-span-5">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#4F46E5] dark:text-indigo-300">
                  ExamRank AI Pro
                </div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="font-display text-4xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    ₹49
                  </span>
                  <span className="text-sm font-semibold text-[#475569] dark:text-[#94A3B8]">
                    /month (INR)
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                  Covers <strong>one selected examination</strong> at a time with up to{" "}
                  <strong>{DAILY_MOCK_TEST_LIMIT} newly generated tests daily</strong> resetting at{" "}
                  <strong>00:00 IST (Asia/Kolkata)</strong>.
                </p>
              </div>

              <div className="space-y-2.5">
                <Link
                  href={`/test-generator/pricing?exam=${encodeURIComponent(selectedExamCode)}`}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-95"
                >
                  Choose My Exam <ArrowRight className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={onLaunchDemo}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-[#0F172A] transition hover:border-[#6366F1] dark:border-[#293147] dark:bg-[#171D30] dark:text-[#F8FAFC] cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 text-[#6366F1]" /> Try a Free Sample Test
                </button>
              </div>
            </div>

            <div className="space-y-4 md:col-span-7 md:border-l md:border-slate-200 md:pl-7 dark:md:border-[#293147]">
              <div className="text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC]">
                Everything Included for Your Selected Exam
              </div>
              <ul className="grid gap-2 text-xs text-[#475569] dark:text-[#94A3B8] sm:grid-cols-1">
                {INCLUDED_BENEFITS.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A36A] dark:text-[#22C55E]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3.5 text-[11px] text-[#475569] dark:border-[#293147] dark:bg-[#101526] dark:text-[#94A3B8] sm:grid-cols-2">
                <div>
                  <strong className="text-[#0F172A] dark:text-white">One-Exam Rule:</strong> Only one
                  active examination subscription per student; exam switches apply at next billing cycle.
                </div>
                <div>
                  <strong className="text-[#0F172A] dark:text-white">Fair Usage &amp; Cancellation:</strong>{" "}
                  Question bank-first assembly + daily/monthly AI budget guardrails. Cancel anytime and
                  keep access until period end.
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1 text-[#16A36A] dark:text-[#22C55E]">
                  <ShieldCheck className="h-3.5 w-3.5" /> Server-Verified Razorpay Checkout
                </span>
                <Link href="/subscription-terms" className="text-[#4F46E5] hover:underline dark:text-indigo-300">
                  Read Full Subscription, Refund &amp; Switching Terms →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
