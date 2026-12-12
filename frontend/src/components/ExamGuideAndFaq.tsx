"use client";

import { useState } from "react";
import Link from "next/link";
import { BookOpen, ChevronDown, HelpCircle, Scale, Sparkles } from "lucide-react";

interface ExamReferenceRow {
  shortName: string;
  body: string;
  maxMarks: string;
  marking: string;
  scale: string;
  accent: string;
  focus: string;
}

const EXAM_ROWS: ExamReferenceRow[] = [
  {
    shortName: "JEE Main",
    body: "NTA",
    maxMarks: "300 Marks",
    marking: "+4 / -1",
    scale: "Percentile + AIR",
    accent: "#2563eb",
    focus: "Physics, Chemistry, Mathematics across multi-day shifts",
  },
  {
    shortName: "NEET UG",
    body: "NTA",
    maxMarks: "720 Marks",
    marking: "+4 / -1",
    scale: "All-India Rank",
    accent: "#059669",
    focus: "Physics, Chemistry, Botany, Zoology single/session pool",
  },
  {
    shortName: "UPSC Prelims",
    body: "UPSC",
    maxMarks: "200 Marks",
    marking: "+2 / -0.66",
    scale: "All-India Rank",
    accent: "#b45309",
    focus: "GS Paper I merit ranking (History, Polity, Economy, Env, Sci-Tech)",
  },
  {
    shortName: "CUET UG",
    body: "NTA",
    maxMarks: "800 Marks",
    marking: "+5 / -1",
    scale: "Percentile + AIR",
    accent: "#0284c7",
    focus: "Language + 3 Domain subjects composite normalization",
  },
  {
    shortName: "CAT",
    body: "IIM",
    maxMarks: "198 Marks",
    marking: "+3 / -1",
    scale: "Percentile + AIR",
    accent: "#7c3aed",
    focus: "VARC, DILR, Quantitative Ability slot-scaled percentiles",
  },
  {
    shortName: "SSC CGL",
    body: "SSC",
    maxMarks: "200 Marks",
    marking: "+2 / -0.5",
    scale: "All-India Rank",
    accent: "#dc2626",
    focus: "Tier-I General Intelligence, Awareness, Quant & English",
  },
  {
    shortName: "CLAT UG",
    body: "Consortium of NLUs",
    maxMarks: "120 Marks",
    marking: "+1 / -0.25",
    scale: "All-India Rank",
    accent: "#db2777",
    focus: "English, Current Affairs & GK, Legal, Logical & Quant",
  },
  {
    shortName: "GATE CS",
    body: "IIT / GATE",
    maxMarks: "100 Marks",
    marking: "+2 / -0.66",
    scale: "All-India Rank",
    accent: "#4f46e5",
    focus: "General Aptitude, Engineering Math & Core CS multi-session scaling",
  },
  {
    shortName: "JEE Advanced",
    body: "IIT (JAB)",
    maxMarks: "360 Marks",
    marking: "+4 / -1",
    scale: "All-India Rank",
    accent: "#ea580c",
    focus: "Paper 1 & Paper 2 composite Physics, Chemistry, and Mathematics",
  },
  {
    shortName: "UGC NET",
    body: "NTA",
    maxMarks: "300 Marks",
    marking: "+2 / 0",
    scale: "Percentile + AIR",
    accent: "#0d9488",
    focus: "Paper I Teaching & Research Aptitude + Paper II Subject",
  },
];

const FAQ_ITEMS = [
  {
    question: "Do I need to sign up or share my phone number to check my rank?",
    answer:
      "Never. Rank Predictor is 100% friction-free with zero lead-generation traps — no account signup, no OTP verification, no phone number, and no coaching spam calls.",
  },
  {
    question: "How does equipercentile shift normalization adjust my raw score?",
    answer:
      "When an exam conducts multiple sessions (such as JEE Main, CAT, CUET UG, or SSC CGL), harder paper shifts typically produce lower average raw marks. Equipercentile normalization maps your percentile position inside your specific shift onto the baseline score curve—boosting raw scores from harder shifts and scaling down easier high-scoring shifts.",
  },
  {
    question: "What do Optimistic (P10), Expected (P50), and Safe (P90) ranks mean?",
    answer:
      "Because small answer-key changes, tie-breakers, and dense clustering around popular score bands shift real ranks, our LightGBM quantile engine predicts three calibrated bounds. Expected (P50) represents the median outcome, while P10 and P90 define an 80% confidence range.",
  },
  {
    question: "Why does the What-If Explorer (+5 / +10 / +20 Marks) help?",
    answer:
      "Near the middle or upper-middle of an exam distribution, adding just 10 marks can jump tens of thousands of ranks, whereas near the top 0.1% tail small score gains shift fewer ranks. The What-If buttons let you inspect that local slope immediately.",
  },
  {
    question: "Are category ranks and cutoff tags official?",
    answer:
      "No. Category ranks and historical cutoff labels (Likely Qualified, Borderline, Below Historical Cutoff) are statistical estimates derived from configured category population shares and historical reference cutoffs. Always rely on official NTA, UPSC, IIM, or SSC scorecards for counseling.",
  },
  {
    question: "How can institutions or exam creators request updates or sponsorships?",
    answer:
      "Visit our Contact page to report updated candidate pools, revised marking schemes, or inquire about advertising and exam-prep partnerships.",
  },
];

export function ExamGuideAndFaq() {
  const [openIndex, setOpenIndex] = useState<number>(0);

  return (
    <section
      aria-label="Exam Marks vs Rank Guide and FAQ"
      className="mt-10 space-y-8"
    >
      {/* Methodology & Marks-vs-Percentile Reference */}
      <div className="rounded-3xl border border-indigo-100/90 bg-white/90 p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
              <BookOpen className="h-3.5 w-3.5" />
              Guide &amp; Reference
            </span>
            <h2 className="mt-2.5 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
              Supported Exams &amp; Shift Normalization Guide
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">
              Compare marking rules across supported competitive exams and learn how raw subject
              scores map to normalized percentiles and rank confidence ranges.
            </p>
          </div>
          <Link
            href="/about"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700"
          >
            <Scale className="h-3.5 w-3.5" />
            Read Full Methodology
          </Link>
        </div>

        {/* Supported Exams Snapshot Grid */}
        <div className="mt-6 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {EXAM_ROWS.map((row) => (
            <div
              key={row.shortName}
              className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 transition hover:bg-white hover:shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="rounded-lg px-2.5 py-0.5 text-xs font-extrabold text-white"
                  style={{ backgroundColor: row.accent }}
                >
                  {row.shortName}
                </span>
                <span className="text-[11px] font-semibold text-slate-500">{row.body}</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">{row.focus}</p>
              <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-semibold text-slate-700 tabular-nums">
                <span className="rounded-md bg-white px-2 py-0.5 ring-1 ring-slate-200/80">
                  {row.maxMarks}
                </span>
                <span className="rounded-md bg-white px-2 py-0.5 ring-1 ring-slate-200/80">
                  {row.marking}
                </span>
                <span className="rounded-md bg-white px-2 py-0.5 ring-1 ring-slate-200/80">
                  {row.scale}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Plain-English Workflow Summary */}
        <div className="mt-6 grid gap-3.5 md:grid-cols-3">
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-indigo-800">
              <Sparkles className="h-3.5 w-3.5" />
              Step 1 · Raw Subject Profile
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Weighted subject inputs capture both total marks and tie-breaker strengths across
              sections instead of relying on a single flat total.
            </p>
          </div>
          <div className="rounded-2xl border border-sky-100 bg-sky-50/50 p-4">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-sky-800">
              <Scale className="h-3.5 w-3.5" />
              Step 2 · Equipercentile Shift Adjustment
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Scores are normalized relative to the chosen exam session&apos;s difficulty curve and
              score spread before computing rank percentiles.
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-800">
              <HelpCircle className="h-3.5 w-3.5" />
              Step 3 · 80% Rank Interval
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Three quantile models predict Optimistic, Expected, and Safe rank bounds so you see a
              realistic spread around your target percentile.
            </p>
          </div>
        </div>
      </div>

      {/* Interactive FAQ Accordion */}
      <div className="rounded-3xl border border-indigo-100/90 bg-white/90 p-6 shadow-sm sm:p-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900">
              Frequently Asked Questions
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Clear answers about normalization, percentile interpretation, and accuracy bounds.
            </p>
          </div>
          <Link
            href="/disclaimer"
            className="text-xs font-bold text-indigo-700 underline hover:text-indigo-800"
          >
            Read Disclaimer
          </Link>
        </div>

        <div className="divide-y divide-slate-200/80 rounded-2xl border border-slate-200/80 bg-white">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.question}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-slate-50/80 cursor-pointer"
                >
                  <span className="text-sm font-bold text-slate-900">{item.question}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-indigo-600" : ""
                    }`}
                  />
                </button>
                {isOpen ? (
                  <div className="px-5 pb-4 text-xs leading-relaxed text-slate-600 sm:text-sm">
                    {item.answer}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
