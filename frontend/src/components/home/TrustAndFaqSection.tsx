"use client";

import Link from "next/link";
import { useState } from "react";
import {
  BookOpenCheck,
  ChevronDown,
  CreditCard,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";

const TRUST_PILLARS = [
  {
    icon: BookOpenCheck,
    title: "Exam Syllabus Alignment",
    body: "Blueprints sync directly from configs and syllabus trees across 12 competitive exams, separating verified 2027 bulletins from pending notices.",
  },
  {
    icon: Sparkles,
    title: "Deterministic Question Validation",
    body: "Every generated item is checked for schema integrity, option uniqueness, duplicate hashing, and SymPy numerical consistency before entering the verified bank.",
  },
  {
    icon: ShieldCheck,
    title: "DPDP Privacy & Minimal Data",
    body: "Rank predictors, college predictors, and the 5-question sample work without phone numbers or forced OTP signup. Test answers stay server-scored.",
  },
  {
    icon: CreditCard,
    title: "Transparent ₹49/mo Billing",
    body: "Razorpay signature & webhook verification activate plans strictly server-side with simple one-click renewal cancellation and clear refund terms.",
  },
];

const HOME_FAQS = [
  {
    question: "What does the ₹49/month ExamRank AI Pro subscription include?",
    answer:
      "You choose one competitive examination (such as JEE Main, NEET UG, GATE CS, CAT, CLAT, or UPSC Prelims) and unlock up to 10 newly generated mock tests per day, chapter-wise drills, online CBT attempts, A4 PDFs, analytics, and your Mistake Notebook.",
  },
  {
    question: "Do I need an account or payment to try ExamRank AI Studio?",
    answer:
      "No. You can launch our verified 5-question Free Sample Test or Daily Practice Challenge directly on the homepage without signing up or sharing a phone number.",
  },
  {
    question: "Are the Rank Predictor and College Predictor tools still completely free?",
    answer:
      "Yes. All 12 exam rank & percentile calculators, response-sheet analyzers, and JoSAA/CSAB/MCC college predictors remain 100% free and accessible without signing up.",
  },
  {
    question: "Can I switch examinations during an active month?",
    answer:
      "You hold one active examination per student at ₹49/month. To switch exams, schedule a target examination in Student Dashboard — your current exam remains active until the end of your paid cycle, and the switch takes effect on your next renewal.",
  },
  {
    question: "When does the 10-test daily generation allowance reset?",
    answer:
      "Daily mock test allowances reset automatically at 00:00 midnight Indian Standard Time (Asia/Kolkata). Viewing, reattempting, or downloading existing test PDFs does not consume your daily allowance.",
  },
  {
    question: "How accurate are predicted ranks and cutoff classifications?",
    answer:
      "Rank predictions report statistical Best-Case (P10), Expected (P50), and Conservative (P90) bands, and college labels (Safe, Moderate, Ambitious) rely deterministically on historical JoSAA, CSAB, and MCC cutoffs. Estimates are never guaranteed official outcomes.",
  },
];

export function TrustAndFaqSection({
  selectedExamCode,
  onLaunchDemo,
  showStickyMobileCta,
  onDismissStickyMobileCta,
}: {
  selectedExamCode: string;
  onLaunchDemo: () => void;
  showStickyMobileCta: boolean;
  onDismissStickyMobileCta: () => void;
}) {
  const [openIdx, setOpenIdx] = useState<number>(0);

  return (
    <>
      {/* Trust & Credibility */}
      <section
        aria-label="Trust, Validation and Privacy Practices"
        className="no-print space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-[#293147] dark:bg-[#101526] sm:p-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-[#16A36A] dark:border-[#22C55E]/30 dark:bg-[#22C55E]/10 dark:text-[#22C55E]">
              <Lock className="h-3.5 w-3.5" /> Built on Verifiable Engineering
            </span>
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-3xl">
              Transparent Methodology &amp; Student-First Policies
            </h2>
            <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
              Every test validation check, cutoff rule, and subscription limit runs deterministically
              on verified code — never fabricated accuracy metrics or dark-pattern lead forms.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-bold">
            <Link
              href="/about"
              className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-[#0F172A] hover:border-[#6366F1] dark:border-[#293147] dark:bg-[#171D30] dark:text-white"
            >
              About &amp; Methodology
            </Link>
            <Link
              href="/privacy-policy"
              className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-[#0F172A] hover:border-[#6366F1] dark:border-[#293147] dark:bg-[#171D30] dark:text-white"
            >
              Privacy Policy
            </Link>
            <Link
              href="/subscription-terms"
              className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-[#0F172A] hover:border-[#6366F1] dark:border-[#293147] dark:bg-[#171D30] dark:text-white"
            >
              Terms &amp; Refunds
            </Link>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 dark:border-[#293147] dark:bg-[#080B16]"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#6366F1]/12 text-[#4F46E5] dark:text-indigo-300">
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="mt-3 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                  {item.body}
                </p>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 pt-4 text-xs font-semibold text-[#475569] dark:border-[#293147] dark:text-[#94A3B8]">
          <Link href="/about" className="hover:text-[#6366F1]">About</Link>
          <Link href="/about#methodology" className="hover:text-[#6366F1]">Methodology</Link>
          <Link href="/privacy-policy" className="hover:text-[#6366F1]">Privacy Policy</Link>
          <Link href="/subscription-terms" className="hover:text-[#6366F1]">Terms &amp; Conditions</Link>
          <Link href="/subscription-terms#refund" className="hover:text-[#6366F1]">Refund Policy</Link>
          <Link href="/disclaimer" className="hover:text-[#6366F1]">Disclaimer</Link>
          <Link href="/contact" className="hover:text-[#6366F1]">Contact &amp; Support</Link>
        </div>
      </section>

      {/* FAQs Accordion */}
      <section
        id="faq"
        aria-label="Frequently Asked Questions"
        className="no-print rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-[#293147] dark:bg-[#101526] sm:p-8"
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] sm:text-2xl">
              Frequently Asked Questions
            </h2>
            <p className="mt-1 text-xs text-[#475569] dark:text-[#94A3B8] sm:text-sm">
              Clear answers about AI test generation, single-exam ₹49 pricing, and free predictors.
            </p>
          </div>
          <Link href="/disclaimer" className="text-xs font-bold text-[#4F46E5] hover:underline dark:text-indigo-300">
            Official Disclaimer →
          </Link>
        </div>

        <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-[#F8FAFC] dark:divide-[#293147] dark:border-[#293147] dark:bg-[#080B16]">
          {HOME_FAQS.map((faq, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div key={faq.question}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-white/80 dark:hover:bg-[#171D30]/70 cursor-pointer"
                >
                  <span className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {faq.question}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-[#6366F1]" : ""
                    }`}
                  />
                </button>
                {isOpen ? (
                  <div className="px-5 pb-4 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8] sm:text-sm">
                    {faq.answer}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* Final Conversion CTA */}
      <section className="no-print rounded-3xl border border-[#6366F1]/30 bg-gradient-to-r from-[#101526] to-[#171D30] p-6 text-white shadow-sm sm:p-9">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-indigo-300">
              Start Practicing Today
            </div>
            <h2 className="font-display text-2xl font-extrabold sm:text-3xl">
              Experience ExamRank AI Studio in Under 60 Seconds
            </h2>
            <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
              Attempt a free 5-question verified sample test now with zero signup, or unlock up to
              10 personalized tests daily for your chosen exam at ₹49/month.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onLaunchDemo}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] px-5 py-3 text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" /> Try Free 5-Q Sample
            </button>
            <Link
              href={`/test-generator/pricing?exam=${encodeURIComponent(selectedExamCode)}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-600 bg-white/10 px-4 py-3 text-xs font-bold text-white hover:bg-white/20"
            >
              Choose Exam (₹49/mo)
            </Link>
          </div>
        </div>
      </section>

      {/* Dismissible Mobile Sticky Bottom CTA (only shown when Hero CTA scrolls out of view) */}
      {showStickyMobileCta ? (
        <div className="no-print fixed inset-x-0 bottom-3 z-30 mx-auto flex max-w-sm items-center gap-2 px-3 md:hidden">
          <div className="flex w-full items-center justify-between gap-2 rounded-2xl border border-[#6366F1]/40 bg-[#101526]/95 px-3 py-2 text-white shadow-lg backdrop-blur-md">
            <button
              type="button"
              onClick={onLaunchDemo}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] px-3 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Try Free AI Test
            </button>
            <button
              type="button"
              onClick={onDismissStickyMobileCta}
              aria-label="Dismiss quick action bar"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
