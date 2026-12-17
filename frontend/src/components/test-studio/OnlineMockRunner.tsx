"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Award,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eraser,
  Flag,
  Maximize2,
  Minimize2,
  Send,
  TrendingUp,
  XCircle,
} from "lucide-react";

import { MathText, QuestionDataVisual } from "@/components/test-studio/MathText";
import {
  autosaveAttemptAnswer,
  startOrResumeAttempt,
  submitMockAttempt,
  toggleBookmark,
} from "@/lib/testStudioApi";
import type { AttemptStateData, EvaluatedQuestionReview, PaperQuestion, SubjectBreakdownRow } from "@/lib/testStudioTypes";

interface SavedAns {
  submitted_answer: { keys?: string[]; value?: string } | null;
  is_marked_for_review: boolean;
  time_spent_seconds: number;
}

export function OnlineMockRunner({ paperUid }: { paperUid: string }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attemptData, setAttemptData] = useState<AttemptStateData | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<number, SavedAns>>({});
  const [submitting, setSubmitting] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [bookmarkedIds, setBookmarkedIds] = useState<Record<number, boolean>>({});
  const lastSwitchRef = useRef<number>(Date.now());

  useEffect(() => {
    let active = true;
    startOrResumeAttempt(paperUid)
      .then((res) => {
        if (!active) return;
        setAttemptData(res);
        if (res.status === "in_progress") {
          setRemainingSeconds(res.remaining_seconds || 0);
          setAnswers(res.saved_answers || {});
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load mock test session.");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [paperUid]);

  // Live countdown timer + auto-submit when expired
  useEffect(() => {
    if (!attemptData || attemptData.status !== "in_progress") return;
    const timer = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          void handleSubmitTest(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptData?.attempt_id, attemptData?.status]);

  const questions: PaperQuestion[] = useMemo(() => {
    if (!attemptData) return [];
    if (attemptData.status === "submitted") return attemptData.questions || [];
    return attemptData.paper?.questions || [];
  }, [attemptData]);

  const currentQuestion = questions[currentIdx] ?? null;
  const sections = useMemo(() => {
    const map = new Map<string, number>();
    questions.forEach((q, idx) => {
      const sec = q.section_name || q.subject_name || "General";
      if (!map.has(sec)) map.set(sec, idx);
    });
    return Array.from(map.entries());
  }, [questions]);

  function formatClock(totalSec: number) {
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return [h > 0 ? String(h).padStart(2, "0") : null, String(m).padStart(2, "0"), String(s).padStart(2, "0")]
      .filter(Boolean)
      .join(":");
  }

  async function persistAnswer(
    tqId: number,
    nextAns: { keys?: string[]; value?: string } | null,
    marked: boolean
  ) {
    if (!attemptData || attemptData.status !== "in_progress") return;
    const elapsed = Math.max(1, Math.round((Date.now() - lastSwitchRef.current) / 1000));
    lastSwitchRef.current = Date.now();
    const prevSpent = answers[tqId]?.time_spent_seconds ?? 0;
    const updatedSpent = prevSpent + elapsed;

    setAnswers((prev) => ({
      ...prev,
      [tqId]: {
        submitted_answer: nextAns,
        is_marked_for_review: marked,
        time_spent_seconds: updatedSpent,
      },
    }));

    try {
      await autosaveAttemptAnswer(attemptData.attempt_id, {
        test_question_id: tqId,
        submitted_answer: nextAns,
        is_marked_for_review: marked,
        time_spent_seconds: updatedSpent,
      });
    } catch {
      // keep local state resilient
    }
  }

  function handleOptionToggle(q: PaperQuestion, key: string) {
    const tqId = q.test_question_id;
    const cur = answers[tqId]?.submitted_answer?.keys || [];
    const marked = answers[tqId]?.is_marked_for_review || false;

    if (q.question_type === "multiple_mcq") {
      const next = cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key];
      void persistAnswer(tqId, next.length ? { keys: next } : null, marked);
    } else {
      void persistAnswer(tqId, { keys: [key] }, marked);
    }
  }

  function handleNumericalChange(q: PaperQuestion, val: string) {
    const tqId = q.test_question_id;
    const marked = answers[tqId]?.is_marked_for_review || false;
    void persistAnswer(tqId, val.trim() ? { value: val } : null, marked);
  }

  async function handleSubmitTest(auto = false) {
    if (!attemptData || attemptData.status === "submitted" || submitting) return;
    if (!auto && !window.confirm("Submit your test now? Answers and detailed solutions will be revealed after scoring.")) {
      return;
    }
    setSubmitting(true);
    try {
      const result = await submitMockAttempt(attemptData.attempt_id);
      setAttemptData(result);
      setCurrentIdx(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit mock attempt.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBookmark(questionId: number) {
    try {
      const res = await toggleBookmark(questionId);
      setBookmarkedIds((prev) => ({ ...prev, [questionId]: res.bookmarked }));
    } catch {
      // bookmark requires signed-in student
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 text-center text-sm text-slate-500">
        Loading Online Mock Test Session...
      </div>
    );
  }

  if (error || !attemptData) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center dark:border-red-900/40 dark:bg-red-950/30">
          <AlertTriangle className="mx-auto h-8 w-8 text-red-600" />
          <h1 className="mt-3 text-lg font-bold text-[#101B33] dark:text-white">Cannot Start Test Session</h1>
          <p className="mt-1 text-sm text-red-700 dark:text-red-200">{error || "Paper unavailable."}</p>
          <div className="mt-4 flex justify-center gap-3">
            <Link
              href="/test-generator/pricing"
              className="rounded-xl bg-[#3478F6] px-4 py-2 text-xs font-semibold text-white"
            >
              Sign In / Unlock ExamRank AI Pro (₹49/mo)
            </Link>
            <Link
              href="/test-studio"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#101B33]"
            >
              Back to Test Studio
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // --- POST-SUBMISSION ANALYTICS & QUESTION REVIEW VIEW ---
  if (attemptData.status === "submitted") {
    const rankBridge = attemptData.predicted_rank_estimate;
    const rankLinkExam = attemptData.examination_code === "jee_adv" ? "jee-advanced" : attemptData.examination_code?.replace("_", "-");
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111C33]">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" /> Test Evaluated Server-Side
            </span>
            <h1 className="mt-2 text-2xl font-extrabold text-[#101B33] dark:text-white">
              {attemptData.paper_title} — Performance Analytics
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Practice score report. Distinct from official NTA/IIT/MCC examination scores.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/test-studio/dashboard"
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-[#101B33] hover:bg-slate-50 dark:border-slate-700 dark:text-white"
            >
              Student Dashboard &amp; Mistake Notebook
            </Link>
            <Link
              href="/test-studio"
              className="rounded-xl bg-[#3478F6] px-4 py-2 text-xs font-semibold text-white"
            >
              Create Another Test
            </Link>
          </div>
        </div>

        {/* Core Score KPIs */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: "Total Score", value: `${attemptData.total_score} / ${attemptData.maximum_marks}`, accent: "text-[#3478F6]" },
            { label: "Accuracy", value: `${attemptData.accuracy_pct}%`, accent: "text-[#16A36A]" },
            { label: "Correct / Wrong / Skipped", value: `${attemptData.correct_count} / ${attemptData.incorrect_count} / ${attemptData.unattempted_count}`, accent: "text-[#101B33] dark:text-white" },
            { label: "Negative Marking", value: `-${attemptData.negative_marking}`, accent: "text-red-600" },
            { label: "Time Spent", value: formatClock(attemptData.time_spent_seconds || 0), accent: "text-slate-700 dark:text-slate-200" },
          ].map((kpi) => (
            <div key={kpi.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#111C33]">
              <div className="text-xs font-semibold text-slate-500">{kpi.label}</div>
              <div className={`mt-1.5 text-2xl font-extrabold tabular-nums ${kpi.accent}`}>{kpi.value}</div>
            </div>
          ))}
        </div>

        {/* Subject & Chapter Breakdown + Recommendations */}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111C33]">
            <h2 className="text-sm font-bold text-[#101B33] dark:text-white">Subject-wise Marks</h2>
            <div className="mt-3 space-y-3">
              {(attemptData.subject_breakdown || []).map((sb: SubjectBreakdownRow) => (
                <div key={sb.subject_code || sb.subject_name} className="rounded-xl bg-[#F5F7FB] p-3 text-xs dark:bg-slate-900">
                  <div className="flex justify-between font-semibold">
                    <span>{sb.subject_name}</span>
                    <span className="tabular-nums">{sb.score} / {sb.max_marks}</span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    Correct: {sb.correct} · Incorrect: {sb.incorrect} · Unattempted: {sb.unattempted}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111C33]">
            <h2 className="text-sm font-bold text-[#101B33] dark:text-white">Personalized Insights &amp; Predictor Bridge</h2>
            <ul className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-300">
              {(attemptData.recommendations || []).map((rec: string, i: number) => (
                <li key={i} className="flex items-start gap-2 rounded-xl bg-blue-50/70 p-2.5 dark:bg-blue-950/30">
                  <TrendingUp className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3478F6]" />
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
            {rankBridge ? (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs dark:border-emerald-900/40 dark:bg-emerald-950/30">
                <div className="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-200">
                  <Award className="h-4 w-4" /> Indicative Hypothetical Rank: #{rankBridge.expected_rank?.toLocaleString()} ({rankBridge.expected_percentile} %ile)
                </div>
                <p className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-300">{rankBridge.disclaimer}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Link href={`/${rankLinkExam}-rank-predictor`} className="font-semibold text-[#3478F6] underline">
                    Open Rank Predictor
                  </Link>
                  <Link href="/college-predictor" className="font-semibold text-[#16A36A] underline">
                    Explore Matching Colleges
                  </Link>
                </div>
              </div>
            ) : (
              <p className="mt-4 text-[11px] text-slate-500">
                Rank estimates appear only for completed verified Official-Pattern Full Mock Tests so arbitrary practice drills are never misrepresented as official ranks.
              </p>
            )}
          </div>
        </div>

        {/* Question-by-Question Solution Review */}
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-[#101B33] dark:text-white">Question-Level Review &amp; Detailed Solutions</h2>
          {(attemptData.questions || []).map((q: EvaluatedQuestionReview) => (
            <div key={q.test_question_id} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111C33]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-[#101B33] px-2.5 py-1 font-bold text-white">Q{q.question_number}</span>
                  <span className="font-semibold">{q.subject_name} · {q.chapter_name}</span>
                  {q.is_correct === true ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> +{q.marks_awarded}
                    </span>
                  ) : q.is_correct === false ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 font-semibold text-red-700">
                      <XCircle className="h-3.5 w-3.5" /> {q.marks_awarded}
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-600">Unattempted (0)</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleBookmark(q.id)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                    bookmarkedIds[q.id] ? "border-amber-400 bg-amber-50 text-amber-800" : "border-slate-200 text-slate-600"
                  }`}
                >
                  <Bookmark className="h-3.5 w-3.5" /> {bookmarkedIds[q.id] ? "Bookmarked" : "Bookmark"}
                </button>
              </div>
              <div className="mt-3 text-sm text-[#202B3C] dark:text-slate-100">
                <MathText text={q.question_text} />
              </div>
              <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                  <span className="font-semibold text-slate-500">Your Response: </span>
                  <span className="font-bold">
                    {q.submitted_answer ? JSON.stringify(q.submitted_answer.keys || q.submitted_answer.value) : "Not attempted"}
                  </span>
                </div>
                <div className="rounded-xl bg-emerald-50/70 p-3 dark:bg-emerald-950/30">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">Verified Answer Key: </span>
                  <span className="font-bold text-emerald-900 dark:text-emerald-100">
                    {q.correct_answer?.keys?.join(", ") || q.correct_answer?.value}
                  </span>
                </div>
              </div>
              {q.detailed_solution && (
                <div className="mt-3 rounded-xl border border-slate-200/80 bg-[#F5F7FB] p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="font-bold text-[#101B33] dark:text-white">Detailed Solution</div>
                  <div className="mt-1 text-slate-700 dark:text-slate-200">
                    <MathText text={q.detailed_solution} />
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // --- LIVE IN-PROGRESS CBT EXAM INTERFACE ---
  const curAns = currentQuestion ? answers[currentQuestion.test_question_id] : undefined;

  return (
    <div className={fullscreen ? "fixed inset-0 z-50 overflow-y-auto bg-[#F5F7FB] p-4 dark:bg-[#0B1221]" : "mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8"}>
      {/* Top Exam Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm dark:border-slate-800 dark:bg-[#111C33]">
        <div>
          <div className="text-xs font-semibold text-[#3478F6]">{attemptData.paper?.examination_name}</div>
          <h1 className="text-base font-bold text-[#101B33] dark:text-white">{attemptData.paper?.title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold tabular-nums ${
            remainingSeconds < 120 ? "bg-red-50 text-red-700" : "bg-[#101B33] text-white dark:bg-[#3478F6]"
          }`}>
            <Clock className="h-4 w-4" /> {formatClock(remainingSeconds)}
          </div>
          <button
            type="button"
            onClick={() => setFullscreen((v) => !v)}
            className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            title="Toggle full-screen focus mode"
          >
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSubmitTest(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A36A] px-4 py-2 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-60"
          >
            <Send className="h-3.5 w-3.5" /> {submitting ? "Submitting..." : "Submit Test"}
          </button>
        </div>
      </div>

      {/* Section Quick Switcher */}
      {sections.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {sections.map(([secName, startIdx]) => (
            <button
              key={secName}
              type="button"
              onClick={() => setCurrentIdx(startIdx)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#101B33] hover:bg-blue-50 dark:border-slate-700 dark:bg-[#111C33] dark:text-white"
            >
              {secName}
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        {/* Active Question Workspace */}
        {currentQuestion && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111C33]">
            {currentQuestion.group && (
              <div className="mb-4 rounded-xl border border-blue-200/70 bg-blue-50/60 p-4 text-xs dark:border-blue-900/40 dark:bg-blue-950/30">
                <div className="font-bold uppercase tracking-wide text-[#3478F6]">
                  {currentQuestion.group.group_type}: {currentQuestion.group.title}
                </div>
                <div className="mt-1 text-slate-700 dark:text-slate-200">
                  <MathText text={currentQuestion.group.stimulus_text} />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 text-xs dark:border-slate-800">
              <span className="font-bold text-[#101B33] dark:text-white">
                Question {currentQuestion.question_number} of {questions.length} · {currentQuestion.subject_name}
              </span>
              <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                Marks: +{currentQuestion.max_marks} / -{currentQuestion.negative_marks}
              </span>
            </div>

            <div className="mt-4 text-base leading-relaxed text-[#202B3C] dark:text-slate-100">
              <MathText text={currentQuestion.question_text} />
            </div>

            <QuestionDataVisual data={currentQuestion.diagram_table_data} />

            {/* Input Controls per Question Type */}
            {currentQuestion.options.length > 0 ? (
              <div className="mt-5 space-y-2.5">
                {currentQuestion.options.map((opt) => {
                  const selectedKeys = curAns?.submitted_answer?.keys || [];
                  const checked = selectedKeys.includes(opt.option_key);
                  return (
                    <button
                      key={opt.option_key}
                      type="button"
                      onClick={() => handleOptionToggle(currentQuestion, opt.option_key)}
                      className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left text-sm transition ${
                        checked
                          ? "border-[#3478F6] bg-blue-50/80 ring-1 ring-[#3478F6] dark:bg-blue-950/40"
                          : "border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/50"
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
                          checked ? "bg-[#3478F6] text-white" : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {opt.option_key}
                      </span>
                      <MathText text={opt.option_text} className="pt-0.5 text-[#202B3C] dark:text-slate-100" />
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="mt-5 max-w-sm">
                <label className="mb-1.5 block text-xs font-semibold text-slate-500">
                  {currentQuestion.question_type === "numerical"
                    ? "Enter Numerical Answer"
                    : "Type Answer (TITA)"}
                </label>
                <input
                  type="text"
                  value={curAns?.submitted_answer?.value ?? ""}
                  onChange={(e) => handleNumericalChange(currentQuestion, e.target.value)}
                  placeholder="Type your exact value..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base font-semibold text-[#101B33] outline-none focus:border-[#3478F6] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            )}

            {/* Action Bar */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void persistAnswer(
                      currentQuestion.test_question_id,
                      curAns?.submitted_answer || null,
                      !(curAns?.is_marked_for_review || false)
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-semibold text-purple-700 dark:border-purple-900/40 dark:bg-purple-950/30 dark:text-purple-300"
                >
                  <Flag className="h-3.5 w-3.5" />
                  {curAns?.is_marked_for_review ? "Marked for Review" : "Mark for Review"}
                </button>
                <button
                  type="button"
                  onClick={() => void persistAnswer(currentQuestion.test_question_id, null, false)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  <Eraser className="h-3.5 w-3.5" /> Clear Response
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold disabled:opacity-40 dark:border-slate-700"
                >
                  <ChevronLeft className="h-4 w-4" /> Prev
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (currentIdx < questions.length - 1) {
                      setCurrentIdx((i) => i + 1);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#3478F6] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-600"
                >
                  Save &amp; Next <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Question Palette */}
        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#111C33]">
          <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">Question Palette</h2>
          <div className="mt-3 grid grid-cols-5 gap-2">
            {questions.map((q, idx) => {
              const st = answers[q.test_question_id];
              const hasAns = Boolean(
                st?.submitted_answer &&
                  ((st.submitted_answer.keys && st.submitted_answer.keys.length > 0) ||
                    (st.submitted_answer.value && String(st.submitted_answer.value).trim() !== ""))
              );
              const isMark = st?.is_marked_for_review;
              let cls = "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200";
              if (hasAns && isMark) cls = "border-[#3478F6] bg-blue-600 text-white";
              else if (hasAns) cls = "border-emerald-600 bg-[#16A36A] text-white";
              else if (isMark) cls = "border-purple-600 bg-purple-600 text-white";

              return (
                <button
                  key={q.test_question_id}
                  type="button"
                  onClick={() => setCurrentIdx(idx)}
                  className={`h-9 rounded-lg border text-xs font-bold transition ${cls} ${
                    idx === currentIdx ? "ring-2 ring-[#101B33] dark:ring-white" : ""
                  }`}
                >
                  {q.question_number}
                </button>
              );
            })}
          </div>
          <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-500 dark:border-slate-800">
            <div className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-[#16A36A]" /> Answered</div>
            <div className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-purple-600" /> Marked for Review</div>
            <div className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-blue-600" /> Answered &amp; Marked</div>
          </div>
        </aside>
      </div>
    </div>
  );
}
