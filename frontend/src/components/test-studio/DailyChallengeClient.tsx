"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Flame,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";

import { MathText } from "@/components/test-studio/MathText";
import { fetchDailyChallenge, fetchStudioExams, formatExamDisplayName, submitDailyChallenge } from "@/lib/testStudioApi";
import type { DailyChallengeData, DailyChallengeSubmitResponse, StudioExamSummary } from "@/lib/testStudioTypes";

const STREAK_STORAGE_KEY = "erp_daily_challenge_streak_v1";

interface LocalStreakState {
  streakDays: number;
  lastCompletedIstDate: string | null;
  enabled: boolean;
}

function readLocalStreak(): LocalStreakState {
  if (typeof window === "undefined") {
    return { streakDays: 0, lastCompletedIstDate: null, enabled: true };
  }
  try {
    const raw = window.localStorage.getItem(STREAK_STORAGE_KEY);
    if (!raw) return { streakDays: 0, lastCompletedIstDate: null, enabled: true };
    const parsed = JSON.parse(raw) as Partial<LocalStreakState>;
    return {
      streakDays: typeof parsed.streakDays === "number" ? parsed.streakDays : 0,
      lastCompletedIstDate: parsed.lastCompletedIstDate || null,
      enabled: parsed.enabled !== false,
    };
  } catch {
    return { streakDays: 0, lastCompletedIstDate: null, enabled: true };
  }
}

export function DailyChallengeClient() {
  const [exams, setExams] = useState<StudioExamSummary[]>([]);
  const [selectedExam, setSelectedExam] = useState<string>("mixed");
  const [challenge, setChallenge] = useState<DailyChallengeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<number, { keys?: string[]; value?: string }>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<DailyChallengeSubmitResponse | null>(null);
  const [streak, setStreak] = useState<LocalStreakState>({
    streakDays: 0,
    lastCompletedIstDate: null,
    enabled: true,
  });

  function loadExamChallenge(code: string) {
    setLoading(true);
    setErrorMsg(null);
    setResult(null);
    setAnswers({});
    fetchDailyChallenge(code === "mixed" ? undefined : code)
      .then((data) => {
        setChallenge(data);
        setLoading(false);
      })
      .catch((err) => {
        setErrorMsg(err instanceof Error ? err.message : "Could not load today's Daily Challenge.");
        setLoading(false);
      });
  }

  useEffect(() => {
    setStreak(readLocalStreak());
    const urlExam =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("exam")?.trim().toLowerCase() || "mixed"
        : "mixed";
    setSelectedExam(urlExam);
    fetchStudioExams()
      .then((items) => setExams(items))
      .catch(() => setExams([]));
    loadExamChallenge(urlExam);
  }, []);

  async function handleSubmit() {
    if (!challenge) return;
    setSubmitting(true);
    try {
      const res = await submitDailyChallenge(challenge.ist_date, answers);
      setResult(res);

      if (streak.enabled && typeof window !== "undefined") {
        let nextDays = streak.streakDays;
        if (streak.lastCompletedIstDate !== challenge.ist_date) {
          const prevDate = streak.lastCompletedIstDate
            ? new Date(`${streak.lastCompletedIstDate}T00:00:00Z`)
            : null;
          const curDate = new Date(`${challenge.ist_date}T00:00:00Z`);
          const diffDays =
            prevDate !== null
              ? Math.round((curDate.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24))
              : 0;
          nextDays = diffDays === 1 ? streak.streakDays + 1 : 1;
        }
        const updated: LocalStreakState = {
          streakDays: nextDays,
          lastCompletedIstDate: challenge.ist_date,
          enabled: true,
        };
        setStreak(updated);
        window.localStorage.setItem(STREAK_STORAGE_KEY, JSON.stringify(updated));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleToggleStreak(enabled: boolean) {
    const next = {
      streakDays: enabled ? streak.streakDays : 0,
      lastCompletedIstDate: enabled ? streak.lastCompletedIstDate : null,
      enabled,
    };
    setStreak(next);
    if (typeof window !== "undefined") {
      if (enabled) {
        window.localStorage.setItem(STREAK_STORAGE_KEY, JSON.stringify(next));
      } else {
        window.localStorage.removeItem(STREAK_STORAGE_KEY);
      }
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[260px] items-center justify-center rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111C33]">
        <Loader2 className="h-5 w-5 animate-spin text-[#3478F6]" />
      </div>
    );
  }

  if (errorMsg || !challenge) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        {errorMsg || "Daily Practice Challenge is preparing."}
      </div>
    );
  }

  const resultMap = new Map(result?.results.map((r) => [r.question_id, r]) ?? []);

  return (
    <div className="space-y-6">
      {/* Top Status & Optional Streak Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#111C33]">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#16A36A]">
            <ShieldCheck className="h-4 w-4" />
            Verified Question Bank Only · Zero Signup Required
          </div>
          <p className="text-xs text-[#5A677D] dark:text-slate-300">
            IST Challenge Date: <strong>{challenge.ist_date}</strong> · Set:{" "}
            <strong>{challenge.examination_label}</strong> · Rotates daily at 00:00 IST
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {exams.length > 0 && (
            <select
              aria-label="Select examination for Daily Challenge"
              value={selectedExam}
              onChange={(e) => {
                const nextCode = e.target.value;
                setSelectedExam(nextCode);
                loadExamChallenge(nextCode);
              }}
              className="rounded-xl border border-slate-200 bg-[#F5F7FB] px-3 py-1.5 text-xs font-semibold text-[#101B33] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="mixed">Cross-Exam Verified Mix</option>
              {exams.map((ex) => (
                <option key={ex.code} value={ex.code}>
                  {formatExamDisplayName(ex.code, ex.short_name)}
                </option>
              ))}
            </select>
          )}
          {streak.enabled ? (
            <div className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <Flame className="h-4 w-4 text-amber-600" />
              Browser Streak: {streak.streakDays} {streak.streakDays === 1 ? "day" : "days"}
            </div>
          ) : null}
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={streak.enabled}
              onChange={(e) => handleToggleStreak(e.target.checked)}
            />
            Save local streak
          </label>
        </div>
      </div>

      {result ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-5 dark:border-emerald-900/50 dark:bg-emerald-950/30">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#16A36A]">
                Challenge Evaluated
              </div>
              <h2 className="mt-1 text-xl font-extrabold text-[#101B33] dark:text-white">
                Score: {result.total_score} / {result.maximum_marks} · {result.correct_count} Correct,{" "}
                {result.incorrect_count} Incorrect
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setAnswers({});
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-[#101B33] dark:border-slate-700 dark:bg-slate-900 dark:text-white cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Reattempt Set
              </button>
              <Link
                href="/test-generator/pricing"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#3478F6] px-4 py-2 text-xs font-bold text-white"
              >
                Generate 10 Custom Tests/Day (₹49/mo) <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      ) : null}

      <div className="space-y-4">
        {challenge.questions.map((q) => {
          const current = answers[q.id];
          const evalItem = resultMap.get(q.id);
          return (
            <div
              key={q.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111C33]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#3478F6]">
                  Challenge Q{q.challenge_number} · {q.subject_name} · {q.chapter_name}
                </span>
                <span className="rounded-full bg-[#F5F7FB] px-2.5 py-0.5 font-semibold text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                  +{q.max_marks} / -{q.negative_marks}
                </span>
              </div>

              <div className="mt-2.5 text-sm leading-relaxed text-[#101B33] dark:text-slate-100">
                <MathText text={q.question_text} />
              </div>

              {q.question_type === "numerical" || q.question_type === "tita" ? (
                <div className="mt-3 max-w-xs">
                  <input
                    type="text"
                    disabled={Boolean(result)}
                    value={current?.value ?? ""}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [q.id]: { value: e.target.value } }))
                    }
                    placeholder="Enter numerical value"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              ) : (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {q.options.map((opt) => {
                    const selected = (current?.keys || []).includes(opt.option_key);
                    return (
                      <button
                        key={opt.option_key}
                        type="button"
                        disabled={Boolean(result)}
                        onClick={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [q.id]: { keys: [opt.option_key] },
                          }))
                        }
                        className={`flex items-start gap-2 rounded-xl border p-3 text-left text-xs transition cursor-pointer ${
                          selected
                            ? "border-[#3478F6] bg-blue-50/70 font-semibold dark:bg-blue-950/30"
                            : "border-slate-200 hover:border-slate-300 dark:border-slate-800"
                        }`}
                      >
                        <span className="font-bold text-[#3478F6]">({opt.option_key})</span>
                        <span>
                          <MathText text={opt.option_text} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {evalItem ? (
                <div className="mt-3 rounded-xl border border-slate-200 bg-[#F5F7FB] p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center gap-1.5 font-bold">
                    {evalItem.is_correct ? (
                      <span className="inline-flex items-center gap-1 text-[#16A36A]">
                        <CheckCircle2 className="h-4 w-4" /> Correct (+{evalItem.marks_awarded})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-rose-600">
                        <XCircle className="h-4 w-4" /> Answer:{" "}
                        {evalItem.correct_answer?.keys?.join(", ") || evalItem.correct_answer?.value}
                      </span>
                    )}
                  </div>
                  {evalItem.detailed_solution ? (
                    <div className="mt-1.5 text-slate-700 dark:text-slate-300">
                      <MathText text={evalItem.detailed_solution} />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {!result ? (
        <div className="flex justify-end">
          <button
            type="button"
            disabled={submitting || Object.keys(answers).length === 0}
            onClick={() => void handleSubmit()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#3478F6] px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#2563EB] disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "Checking Answers..." : "Submit Daily Challenge"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
