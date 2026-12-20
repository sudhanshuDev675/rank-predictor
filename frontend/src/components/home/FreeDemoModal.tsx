"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Loader2,
  Sparkles,
  Target,
  X,
  XCircle,
} from "lucide-react";

import { MathText } from "@/components/test-studio/MathText";
import {
  bootstrapDemoPaper,
  formatExamDisplayName,
  submitDailyChallenge,
  trackPrivacyEvent,
} from "@/lib/testStudioApi";
import type { AssembledTestPaper, DailyChallengeSubmitResponse } from "@/lib/testStudioTypes";

interface FreeDemoModalProps {
  open: boolean;
  examCode: string;
  configSummary: {
    subjectCode?: string;
    subjectName: string;
    chapterCode?: string;
    chapterName: string;
    difficulty: string;
    testType?: string;
    testTypeLabel: string;
  };
  onClose: () => void;
}

export function FreeDemoModal({ open, examCode, configSummary, onClose }: FreeDemoModalProps) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [paper, setPaper] = useState<AssembledTestPaper | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, { keys?: string[]; value?: string }>>({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<DailyChallengeSubmitResponse | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    setResult(null);
    setAnswers({});
    setActiveIdx(0);
    setElapsedSeconds(0);

    void trackPrivacyEvent("demo_started", examCode);
    bootstrapDemoPaper({
      examCode,
      subjectCode: configSummary.subjectCode,
      chapterCode: configSummary.chapterCode,
      difficulty: configSummary.difficulty,
      testType: configSummary.testType,
    })
      .then((res) => {
        if (!active) return;
        setPaper(res);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : `No sample questions available right now for ${formatExamDisplayName(examCode)}.`
        );
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    open,
    examCode,
    configSummary.subjectCode,
    configSummary.chapterCode,
    configSummary.difficulty,
    configSummary.testType,
  ]);

  useEffect(() => {
    if (!open || loading || errorMsg || !paper || result) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, loading, errorMsg, paper, result]);

  const resultMap = useMemo(
    () => new Map(result?.results.map((r) => [r.question_id, r]) ?? []),
    [result]
  );

  // Compute genuine evidence-based topic recommendation strictly from incorrect questions
  const recommendedTopics = useMemo(() => {
    const qs = paper?.questions || [];
    if (!result || !qs.length) return [];
    const missed = new Set<string>();
    for (const q of qs) {
      const r = resultMap.get(q.id);
      if (r && r.is_correct === false && q.chapter_name) {
        missed.add(q.chapter_name);
      }
    }
    return Array.from(missed);
  }, [result, paper, resultMap]);

  if (!open) return null;

  const examName = formatExamDisplayName(examCode, paper?.examination_name);
  const questions = paper?.questions || [];
  const currentQ = questions[activeIdx];
  const answeredCount = questions.filter((q) => {
    const a = answers[q.id];
    return Boolean((a?.keys && a.keys.length > 0) || (a?.value && a.value.trim().length > 0));
  }).length;

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  };

  async function handleSubmitDemo() {
    if (!paper || questions.length === 0) return;
    setSubmitting(true);
    setErrorMsg(null);
    const istToday = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    try {
      const evaluated = await submitDailyChallenge(istToday, answers, {
        question_ids: questions.map((q) => q.id),
        examination_code: examCode,
      });
      setResult(evaluated);
      void trackPrivacyEvent("demo_completed", examCode);
      void trackPrivacyEvent("results_viewed", examCode);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not grade demonstration responses.");
    } finally {
      setSubmitting(false);
    }
  }

  const attemptedTotal = (result?.correct_count || 0) + (result?.incorrect_count || 0);
  const accuracyPct =
    attemptedTotal > 0 ? Math.round(((result?.correct_count || 0) / attemptedTotal) * 100) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="free-demo-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#080B16]/75 p-3 backdrop-blur-sm sm:p-6"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-[#293147] dark:bg-[#101526]">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-5 py-3.5 dark:border-[#293147] dark:bg-[#080B16]">
          <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#6366F1]/12 px-2.5 py-0.5 text-[#4F46E5] dark:text-indigo-300">
                <Sparkles className="h-3 w-3" /> Free {questions.length || 5}-Question Demo
              </span>
              <span className="text-slate-500 dark:text-[#94A3B8]">
                {configSummary.subjectName}
                {configSummary.chapterCode && configSummary.chapterCode !== "all"
                  ? ` · ${configSummary.chapterName}`
                  : ""}{" "}
                · {configSummary.difficulty.toUpperCase()}
              </span>
            </div>
            <h2
              id="free-demo-modal-title"
              className="mt-0.5 truncate font-display text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC] sm:text-lg"
            >
              {examName} — Verified Sample Practice
            </h2>
          </div>

          <div className="flex items-center gap-3">
            {!loading && paper && !result ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs font-bold text-[#0F172A] dark:border-[#293147] dark:bg-[#171D30] dark:text-[#F8FAFC]">
                <Clock className="h-3.5 w-3.5 text-[#6366F1]" />
                {formatTimer(elapsedSeconds)}
              </div>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sample test"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-[#293147] dark:bg-[#171D30] dark:text-slate-300 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {loading ? (
            <div className="flex min-h-[300px] flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-[#6366F1]" />
              <div className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                Preparing {examName} verified sample questions...
              </div>
              <p className="max-w-md text-xs text-slate-500 dark:text-[#94A3B8]">
                Retrieving validated bank items calibrated to your selected examination without requiring signup or login.
              </p>
            </div>
          ) : errorMsg ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
                <div className="space-y-2">
                  <div className="font-bold">Sample Test Notice</div>
                  <p className="text-xs leading-relaxed">{errorMsg}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Link
                      href={`/daily-practice?exam=${encodeURIComponent(examCode)}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#6366F1] px-3.5 py-2 text-xs font-bold text-white"
                    >
                      Open {examName} Daily Challenge <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                      href="/ai-test-paper-generator"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs font-bold text-amber-900"
                    >
                      Go to Full Test Studio
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          ) : result ? (
            /* Polished Results & Conversion Screen */
            <div className="space-y-6 animate-fade-slide-up">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 dark:border-[#22C55E]/30 dark:bg-[#171D30]">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#22C55E]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#16A36A] dark:text-[#22C55E]">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Sample Evaluation Complete
                    </span>
                    <h3 className="mt-1.5 font-display text-2xl font-extrabold text-[#0F172A] dark:text-[#F8FAFC] tabular-nums">
                      Score: {result.total_score} / {result.maximum_marks}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-[#94A3B8]">
                      Brief 5-question sample preview — not a measure of full-syllabus exam readiness.
                    </p>
                  </div>

                  {paper ? (
                    <Link
                      href={`/test-studio/attempt/${encodeURIComponent(paper.public_uid)}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] transition hover:border-[#6366F1] dark:border-[#293147] dark:bg-[#101526] dark:text-[#F8FAFC]"
                    >
                      Full CBT Mode &amp; A4 PDF <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  ) : null}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-slate-200/80 bg-white p-3 dark:border-[#293147] dark:bg-[#101526]">
                    <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Correct</div>
                    <div className="mt-0.5 font-mono text-lg font-extrabold text-[#16A36A] dark:text-[#22C55E]">
                      {result.correct_count}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200/80 bg-white p-3 dark:border-[#293147] dark:bg-[#101526]">
                    <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Incorrect</div>
                    <div className="mt-0.5 font-mono text-lg font-extrabold text-rose-600 dark:text-rose-400">
                      {result.incorrect_count}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200/80 bg-white p-3 dark:border-[#293147] dark:bg-[#101526]">
                    <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Accuracy</div>
                    <div className="mt-0.5 font-mono text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                      {accuracyPct}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200/80 bg-white p-3 dark:border-[#293147] dark:bg-[#101526]">
                    <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">Time Taken</div>
                    <div className="mt-0.5 font-mono text-lg font-extrabold text-[#6366F1] dark:text-indigo-300">
                      {formatTimer(elapsedSeconds)}
                    </div>
                  </div>
                </div>

                {/* Evidence-backed next practice recommendation */}
                <div className="mt-3 rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2.5 text-xs text-slate-700 dark:border-[#293147] dark:bg-[#101526] dark:text-slate-300">
                  <strong className="inline-flex items-center gap-1.5 text-[#0F172A] dark:text-[#F8FAFC]">
                    <Target className="h-3.5 w-3.5 text-[#6366F1]" /> Recommended Next Topic:
                  </strong>{" "}
                  {recommendedTopics.length > 0
                    ? `Review ${recommendedTopics.join(", ")} (missed in this sample).`
                    : attemptedTotal === 0
                    ? "Submit answers to identify chapter-level gaps in this sample."
                    : "All attempted sample questions were accurate — try a full 20-question chapter mock inside Test Studio for deeper coverage."}
                </div>
              </div>

              {/* Relevant Single-Exam ₹49/mo Offer */}
              <div className="rounded-2xl border border-[#6366F1]/40 bg-gradient-to-r from-[#101526] to-[#171D30] p-5 text-white">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="max-w-lg space-y-1">
                    <div className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                      Ready for your next challenge?
                    </div>
                    <h4 className="font-display text-lg font-extrabold sm:text-xl">
                      Unlock {examName} AI Pro — ₹49/month
                    </h4>
                    <p className="text-xs leading-relaxed text-slate-300">
                      Generate up to 10 personalized mock tests every day for your selected examination,
                      with chapter drills, full mocks, detailed solutions, A4 PDFs, and Mistake Notebook.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                      href={`/test-generator/pricing?exam=${encodeURIComponent(examCode)}`}
                      onClick={() => void trackPrivacyEvent("checkout_initiated", examCode)}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95"
                    >
                      Unlock {examName} AI Pro <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setResult(null);
                        setAnswers({});
                        setActiveIdx(0);
                        setElapsedSeconds(0);
                      }}
                      className="rounded-xl border border-slate-600 bg-slate-800/60 px-3.5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
                    >
                      Retry Sample
                    </button>
                  </div>
                </div>
              </div>

              {/* Question-by-Question Review & Solutions */}
              <div className="space-y-3">
                <h4 className="font-display text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  Question-by-Question Review &amp; Detailed Solutions
                </h4>
                {questions.map((q, idx) => {
                  const evalItem = resultMap.get(q.id);
                  const submitted = answers[q.id];
                  const userAnsLabel =
                    submitted?.keys?.join(", ") || submitted?.value || "Skipped";
                  const correctLabel =
                    evalItem?.correct_answer?.keys?.join(", ") ||
                    evalItem?.correct_answer?.value ||
                    "—";
                  return (
                    <div
                      key={q.id}
                      className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 text-xs dark:border-[#293147] dark:bg-[#080B16]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#6366F1] dark:text-indigo-300">
                          Q{idx + 1} · {q.subject_name} · {q.chapter_name}
                        </span>
                        {evalItem?.is_correct === true ? (
                          <span className="inline-flex items-center gap-1 font-bold text-[#16A36A] dark:text-[#22C55E]">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Correct (+{evalItem.marks_awarded})
                          </span>
                        ) : evalItem?.is_correct === false ? (
                          <span className="inline-flex items-center gap-1 font-bold text-rose-600 dark:text-rose-400">
                            <XCircle className="h-3.5 w-3.5" /> Incorrect ({evalItem.marks_awarded})
                          </span>
                        ) : (
                          <span className="font-semibold text-slate-500">Unattempted (0)</span>
                        )}
                      </div>

                      <div className="mt-2 text-sm leading-relaxed text-[#0F172A] dark:text-[#F8FAFC]">
                        <MathText text={q.question_text} />
                      </div>

                      <div className="mt-2 flex flex-wrap gap-4 text-[11px] font-semibold">
                        <span className="text-slate-600 dark:text-slate-300">
                          Your Answer: <strong className="text-[#0F172A] dark:text-white">{userAnsLabel}</strong>
                        </span>
                        <span className="text-[#16A36A] dark:text-[#22C55E]">
                          Verified Answer: <strong>{correctLabel}</strong>
                        </span>
                      </div>

                      {evalItem?.detailed_solution ? (
                        <div className="mt-2 rounded-xl border border-slate-200 bg-white p-3 leading-relaxed text-slate-700 dark:border-[#293147] dark:bg-[#101526] dark:text-slate-300">
                          <MathText text={evalItem.detailed_solution} />
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : currentQ ? (
            /* Active Interactive Question Runner */
            <div className="space-y-5">
              {paper?.shortage_report?.message ? (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{paper.shortage_report.message}</span>
                </div>
              ) : null}
              {/* Question Palette Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {questions.map((q, idx) => {
                    const hasAns = Boolean(
                      (answers[q.id]?.keys && answers[q.id].keys!.length > 0) ||
                        answers[q.id]?.value?.trim()
                    );
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setActiveIdx(idx)}
                        className={`h-8 w-8 rounded-lg font-mono text-xs font-bold transition cursor-pointer ${
                          activeIdx === idx
                            ? "bg-[#6366F1] text-white ring-2 ring-[#6366F1]/30"
                            : hasAns
                            ? "bg-emerald-100 text-[#16A36A] dark:bg-emerald-950/60 dark:text-[#22C55E]"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-[#171D30] dark:text-slate-300"
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
                <span className="text-xs font-semibold text-slate-500 dark:text-[#94A3B8]">
                  {answeredCount}/{questions.length} Answered
                </span>
              </div>

              {/* Active Question Card */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 dark:border-[#293147] dark:bg-[#080B16]">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#6366F1] dark:text-indigo-300">
                    Question {activeIdx + 1} of {questions.length} · {currentQ.subject_name} ·{" "}
                    {currentQ.chapter_name}
                  </span>
                  <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-[#293147] dark:bg-[#171D30] dark:text-slate-300">
                    +{currentQ.max_marks} / -{currentQ.negative_marks}
                  </span>
                </div>

                <div className="mt-3 text-sm leading-relaxed text-[#0F172A] dark:text-[#F8FAFC] sm:text-base">
                  <MathText text={currentQ.question_text} />
                </div>

                {currentQ.question_type === "numerical" || currentQ.question_type === "tita" ? (
                  <div className="mt-4 max-w-xs space-y-1.5">
                    <label
                      htmlFor={`demo-num-${currentQ.id}`}
                      className="block text-xs font-semibold text-slate-600 dark:text-[#94A3B8]"
                    >
                      Enter numerical value
                    </label>
                    <input
                      id={`demo-num-${currentQ.id}`}
                      type="text"
                      value={answers[currentQ.id]?.value ?? ""}
                      onChange={(e) =>
                        setAnswers((prev) => ({
                          ...prev,
                          [currentQ.id]: { value: e.target.value },
                        }))
                      }
                      placeholder="Type your numerical answer..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-[#0F172A] focus:border-[#6366F1] focus:outline-none dark:border-[#293147] dark:bg-[#171D30] dark:text-[#F8FAFC]"
                    />
                  </div>
                ) : (
                  <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                    {currentQ.options.map((opt) => {
                      const isMulti = currentQ.question_type === "multiple_mcq";
                      const chosenKeys = answers[currentQ.id]?.keys || [];
                      const selected = chosenKeys.includes(opt.option_key);

                      return (
                        <button
                          key={opt.option_key}
                          type="button"
                          onClick={() =>
                            setAnswers((prev) => {
                              if (!isMulti) {
                                return {
                                  ...prev,
                                  [currentQ.id]: { keys: [opt.option_key] },
                                };
                              }
                              const nextKeys = selected
                                ? chosenKeys.filter((k) => k !== opt.option_key)
                                : [...chosenKeys, opt.option_key];
                              return { ...prev, [currentQ.id]: { keys: nextKeys } };
                            })
                          }
                          className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-left text-xs transition cursor-pointer sm:text-sm ${
                            selected
                              ? "border-[#6366F1] bg-[#6366F1]/10 font-semibold text-[#0F172A] dark:bg-[#6366F1]/20 dark:text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-[#293147] dark:bg-[#171D30] dark:text-slate-200 dark:hover:border-slate-500"
                          }`}
                        >
                          <span className="font-mono font-bold text-[#6366F1] dark:text-indigo-300">
                            ({opt.option_key})
                          </span>
                          <span className="min-w-0 flex-1">
                            <MathText text={opt.option_text} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Navigation & Submit Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={activeIdx === 0}
                    onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#0F172A] disabled:opacity-40 dark:border-[#293147] dark:bg-[#171D30] dark:text-[#F8FAFC] cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Previous
                  </button>
                  <button
                    type="button"
                    disabled={activeIdx >= questions.length - 1}
                    onClick={() => setActiveIdx((i) => Math.min(questions.length - 1, i + 1))}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#0F172A] disabled:opacity-40 dark:border-[#293147] dark:bg-[#171D30] dark:text-[#F8FAFC] cursor-pointer"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSubmitDemo()}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Scoring Sample...
                    </>
                  ) : (
                    <>
                      Submit &amp; View Solutions <ArrowRight className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
