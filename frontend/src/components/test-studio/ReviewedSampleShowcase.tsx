"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  CheckCircle2,
  Eye,
  FileText,
  Flame,
  Play,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import { MathText } from "@/components/test-studio/MathText";
import { bootstrapDemoPaper, trackPrivacyEvent } from "@/lib/testStudioApi";

export interface ReviewedSampleQuestionItem {
  examLabel: string;
  examCode: string;
  subject: string;
  topic: string;
  typeLabel: string;
  questionText: string;
  options?: Array<{ key: string; text: string }>;
  correctAnswerLabel: string;
  solutionText: string;
}

const DEFAULT_SHOWCASE_QUESTIONS: ReviewedSampleQuestionItem[] = [
  {
    examLabel: "JEE Main",
    examCode: "jee_main",
    subject: "Physics",
    topic: "Current Electricity",
    typeLabel: "Numerical (+4 / 0)",
    questionText:
      "Two resistors of $6\\,\\Omega$ and $3\\,\\Omega$ are connected in parallel across a $12\\,\\text{V}$ ideal battery. Find the total current (in A) drawn from the battery.",
    correctAnswerLabel: "6",
    solutionText:
      "Equivalent resistance $R_{eq} = \\frac{6 \\times 3}{6 + 3} = 2\\,\\Omega$. Total current $I = \\frac{V}{R_{eq}} = \\frac{12}{2} = 6\\,\\text{A}$.",
  },
  {
    examLabel: "NEET UG",
    examCode: "neet_ug",
    subject: "Chemistry",
    topic: "Ionic Equilibrium",
    typeLabel: "Single MCQ (+4 / -1)",
    questionText:
      "What is the pH of a $10^{-3}\\,\\text{M}$ aqueous $\\text{HCl}$ solution at $298\\,\\text{K}$, assuming complete dissociation?",
    options: [
      { key: "A", text: "1" },
      { key: "B", text: "2" },
      { key: "C", text: "3" },
      { key: "D", text: "4" },
    ],
    correctAnswerLabel: "C (pH = 3)",
    solutionText:
      "Since $\\text{HCl}$ is a strong monoprotic acid, $[\\text{H}^+] = 10^{-3}\\,\\text{M}$, so $\\text{pH} = -\\log_{10}(10^{-3}) = 3$.",
  },
  {
    examLabel: "JEE Main",
    examCode: "jee_main",
    subject: "Mathematics",
    topic: "Definite Integration",
    typeLabel: "Single MCQ (+4 / -1)",
    questionText: "Evaluate the definite integral $\\int_0^2 3x^2\\,dx$.",
    options: [
      { key: "A", text: "4" },
      { key: "B", text: "6" },
      { key: "C", text: "8" },
      { key: "D", text: "12" },
    ],
    correctAnswerLabel: "C (8)",
    solutionText:
      "Antiderivative of $3x^2$ is $x^3$. Evaluating from $0$ to $2$ gives $2^3 - 0^3 = 8$.",
  },
];

export function ReviewedSampleShowcase({
  examName = "Competitive Exams",
  examCode,
  sampleQuestions = DEFAULT_SHOWCASE_QUESTIONS,
  compact = false,
}: {
  examName?: string;
  examCode?: string;
  sampleQuestions?: ReviewedSampleQuestionItem[];
  compact?: boolean;
}) {
  const [revealedIdx, setRevealedIdx] = useState<Record<number, boolean>>({ 0: true });
  const [previewTab, setPreviewTab] = useState<"paper" | "analytics">("paper");
  const [launchingDemo, setLaunchingDemo] = useState(false);
  const [demoNotice, setDemoNotice] = useState<string | null>(null);

  async function handleInstantDemoLaunch() {
    setLaunchingDemo(true);
    setDemoNotice(null);
    try {
      void trackPrivacyEvent("demo_started", examCode || "jee_main");
      const demo = await bootstrapDemoPaper();
      window.location.href = `/test-studio/attempt/${encodeURIComponent(demo.public_uid)}`;
    } catch {
      setDemoNotice("Open AI Test Studio directly to load the free 5-question sample test.");
      setLaunchingDemo(false);
    }
  }

  return (
    <section
      aria-label="AI Test Studio Reviewed Samples and Product Preview"
      className="no-print space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#3478F6] dark:bg-blue-950/50 dark:text-blue-300">
              <Sparkles className="h-3.5 w-3.5" /> ExamRank AI Test Studio · Flagship Practice Engine
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-[#16A36A] dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" /> ₹49/month per Selected Exam · 10 Tests/Day
            </span>
          </div>
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#101B33] dark:text-white sm:text-3xl">
            {examCode
              ? `Practice ${examName} with Verified Mock Tests & A4 PDFs`
              : "Your Exam. Your AI Preparation. Up to 10 Mock Tests Every Day."}
          </h2>
          <p className="text-sm leading-relaxed text-[#5A677D] dark:text-slate-300">
            Generate chapter-wise drills, subject tests, and full-length practice papers built from our
            validated question bank first. Preview a free 5-question sample instantly without signing up,
            or unlock daily 10-test generation for one exam at ₹49/month.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={launchingDemo}
            onClick={() => void handleInstantDemoLaunch()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#3478F6] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#2563EB] disabled:opacity-60 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            {launchingDemo ? "Starting Free 5-Q Demo..." : "Attempt Free 5-Q Online Demo"}
          </button>
          <Link
            href={examCode ? `/test-generator/pricing?exam=${encodeURIComponent(examCode)}` : "/test-generator/pricing"}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101B33] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#1E2E52] dark:bg-slate-800 dark:hover:bg-[#3478F6]"
          >
            Choose Exam — ₹49/mo <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/daily-practice"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-900 transition hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <Flame className="h-3.5 w-3.5" /> Daily Practice Challenge
          </Link>
        </div>
      </div>

      {demoNotice ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
          {demoNotice}{" "}
          <Link href="/ai-test-paper-generator" className="font-bold underline">
            Open AI Test Generator →
          </Link>
        </div>
      ) : null}

      <div className={`grid gap-6 ${compact ? "lg:grid-cols-1" : "lg:grid-cols-12"}`}>
        {/* Left: Interactive Reviewed Sample Questions */}
        <div className={compact ? "space-y-3" : "space-y-3 lg:col-span-7"}>
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[#101B33] dark:text-white">
              <BookOpenCheck className="h-4 w-4 text-[#16A36A]" />
              Reviewed Question Bank Samples (SymPy &amp; Schema Checked)
            </h3>
            <span className="text-[11px] font-semibold text-[#5A677D] dark:text-slate-400">
              KaTeX Math · Detailed Solutions
            </span>
          </div>

          <div className="space-y-3">
            {sampleQuestions.map((item, idx) => {
              const showSol = Boolean(revealedIdx[idx]);
              return (
                <div
                  key={`${item.topic}-${idx}`}
                  className="rounded-2xl border border-slate-200 bg-[#F5F7FB]/80 p-4 dark:border-slate-800 dark:bg-[#0B1221]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-[#3478F6] dark:text-[#4F8BFF]">
                      {item.examLabel} · {item.subject} · {item.topic}
                    </span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold text-slate-600 ring-1 ring-slate-200 dark:bg-[#111C33] dark:text-slate-300 dark:ring-slate-700">
                      {item.typeLabel}
                    </span>
                  </div>

                  <div className="mt-2 text-sm leading-relaxed text-[#101B33] dark:text-slate-100">
                    <MathText text={item.questionText} />
                  </div>

                  {item.options && item.options.length > 0 ? (
                    <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
                      {item.options.map((opt) => (
                        <div
                          key={opt.key}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-[#202B3C] dark:border-slate-800 dark:bg-[#111C33] dark:text-slate-200"
                        >
                          <strong className="mr-1.5 text-[#3478F6]">({opt.key})</strong>
                          <MathText text={opt.text} />
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setRevealedIdx((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1 text-[11px] font-bold text-[#101B33] hover:border-[#3478F6] dark:border-slate-700 dark:bg-[#111C33] dark:text-white cursor-pointer"
                    >
                      <Eye className="h-3 w-3 text-[#3478F6]" />
                      {showSol ? "Hide Verified Solution" : "View Answer & Step-by-Step Solution"}
                    </button>
                  </div>

                  {showSol ? (
                    <div className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-100">
                      <div className="font-bold text-[#16A36A] dark:text-emerald-300">
                        Verified Answer: {item.correctAnswerLabel}
                      </div>
                      <div className="mt-1 leading-relaxed">
                        <MathText text={item.solutionText} />
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Authentic Product & A4 PDF Preview Mockup */}
        {!compact ? (
          <div className="space-y-3 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#101B33] dark:text-white">
                <FileText className="h-4 w-4 text-[#3478F6]" /> Live Output Preview
              </h3>
              <div className="flex gap-1 rounded-xl bg-[#F5F7FB] p-1 text-[11px] font-bold dark:bg-[#0B1221]">
                <button
                  type="button"
                  onClick={() => setPreviewTab("paper")}
                  className={`rounded-lg px-2.5 py-1 cursor-pointer ${
                    previewTab === "paper"
                      ? "bg-[#101B33] text-white dark:bg-[#3478F6]"
                      : "text-slate-500"
                  }`}
                >
                  A4 PDF Sheet
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab("analytics")}
                  className={`rounded-lg px-2.5 py-1 cursor-pointer ${
                    previewTab === "analytics"
                      ? "bg-[#101B33] text-white dark:bg-[#3478F6]"
                      : "text-slate-500"
                  }`}
                >
                  Mock Analytics
                </button>
              </div>
            </div>

            {previewTab === "paper" ? (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#0B1221]">
                <div className="bg-[#101B33] px-4 py-2.5 text-center text-xs font-extrabold text-white">
                  ExamRankPredictor.in — ExamRank Test Studio
                </div>
                <div className="bg-[#EEF2F9] px-4 py-2 text-center text-[11px] font-bold text-[#101B33] dark:bg-[#16233F] dark:text-white">
                  {examCode ? examName : "JEE Main (Paper 1)"} · Set A — Question Paper &amp; Solutions
                </div>
                <div className="grid grid-cols-4 border-y border-slate-200 text-center text-[10px] font-semibold text-slate-600 dark:border-slate-800 dark:text-slate-300">
                  <div className="border-r border-slate-200 py-1.5 dark:border-slate-800">A4 Print</div>
                  <div className="border-r border-slate-200 py-1.5 dark:border-slate-800">Sets A–D</div>
                  <div className="border-r border-slate-200 py-1.5 dark:border-slate-800">EN + HI Unicode</div>
                  <div className="py-1.5">Separate Keys</div>
                </div>
                <div className="space-y-2.5 p-4 text-[11px] text-[#202B3C] dark:text-slate-300">
                  <div className="rounded bg-slate-100 px-2.5 py-1 font-bold text-[#101B33] dark:bg-slate-900 dark:text-white">
                    EXPORT FORMATS INCLUDED
                  </div>
                  <ul className="space-y-1.5">
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#16A36A]" />
                      Student Question Paper (zero answer spoilers)
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#16A36A]" />
                      Official-Style Tabular Answer Key &amp; Marking Guide
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#16A36A]" />
                      Step-by-Step Worked Solutions &amp; Combined Copy
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#16A36A]" />
                      Single-Column &amp; Two-Column Anti-Clipping Layout
                    </li>
                  </ul>
                  <div className="pt-1">
                    <Link
                      href="/test-studio"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#EEF2F9] px-3 py-2 text-xs font-bold text-[#101B33] hover:bg-[#3478F6] hover:text-white dark:bg-[#16233F] dark:text-white"
                    >
                      Open Interactive PDF Builder <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#F5F7FB] p-4 dark:border-slate-700 dark:bg-[#0B1221]">
                <div className="flex items-center justify-between text-xs font-bold text-[#101B33] dark:text-white">
                  <span className="flex items-center gap-1.5">
                    <Award className="h-4 w-4 text-[#16A36A]" /> Post-Mock Mistake &amp; Chapter Engine
                  </span>
                  <span className="rounded bg-white px-2 py-0.5 text-[10px] text-[#3478F6] ring-1 ring-blue-100 dark:bg-[#111C33]">
                    Server-Scored
                  </span>
                </div>
                <ul className="space-y-2 text-xs text-[#5A677D] dark:text-slate-300">
                  <li className="rounded-xl bg-white p-2.5 dark:bg-[#111C33]">
                    <strong className="text-[#101B33] dark:text-white">Exam CBT Interface:</strong> Countdown
                    timer, section palette, mark-for-review, numerical keypad &amp; refresh recovery.
                  </li>
                  <li className="rounded-xl bg-white p-2.5 dark:bg-[#111C33]">
                    <strong className="text-[#101B33] dark:text-white">Automated Mistake Notebook:</strong>{" "}
                    Wrong answers auto-queue into SM-2 spaced repetition revision drills.
                  </li>
                  <li className="rounded-xl bg-white p-2.5 dark:bg-[#111C33]">
                    <strong className="text-[#101B33] dark:text-white">10 Tests/Day · IST Reset:</strong> Track
                    daily test allowance &amp; weak chapters inside Student Dashboard.
                  </li>
                </ul>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
