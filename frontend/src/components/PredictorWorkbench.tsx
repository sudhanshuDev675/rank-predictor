"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Cpu,
  Layers,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";

import { DynamicSubjectInputs } from "@/components/DynamicSubjectInputs";
import { PredictionResultCard } from "@/components/PredictionResultCard";
import {
  ADMIN_AUTH_EVENT,
  ApiError,
  fetchActiveExams,
  fetchAdminAuthStatus,
  fetchExamDetail,
  predictExamRank,
} from "@/lib/api";
import { allocateSubjectScoresForTarget, formatCandidatesCompact } from "@/lib/blueprintUtils";
import type { ExamBlueprintConfig, ExamSummary, PredictResponse } from "@/lib/types";

export function PredictorWorkbench() {
  const [exams, setExams] = useState<ExamSummary[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>("");
  const [blueprint, setBlueprint] = useState<ExamBlueprintConfig | null>(null);
  const [modelReady, setModelReady] = useState<boolean>(false);

  const [scores, setScores] = useState<Record<string, number>>({});
  const [shiftId, setShiftId] = useState<string>("");
  const [categoryId, setCategoryId] = useState<string>("");

  const [result, setResult] = useState<PredictResponse | null>(null);
  const [loadingExams, setLoadingExams] = useState<boolean>(true);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [predicting, setPredicting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    const syncAuth = () => {
      fetchAdminAuthStatus()
        .then((status) => {
          if (active) setIsAdmin(status.authenticated);
        })
        .catch(() => {
          if (active) setIsAdmin(false);
        });
    };
    syncAuth();
    window.addEventListener(ADMIN_AUTH_EVENT, syncAuth);
    return () => {
      active = false;
      window.removeEventListener(ADMIN_AUTH_EVENT, syncAuth);
    };
  }, []);

  const loadExams = useCallback(async () => {
    setLoadingExams(true);
    setErrorMsg(null);
    try {
      const list = await fetchActiveExams();
      setExams(list);
      if (list.length > 0) {
        setSelectedExamId((prev) =>
          prev && list.some((e) => e.exam_id === prev) ? prev : list[0].exam_id
        );
      } else {
        setSelectedExamId("");
        setBlueprint(null);
      }
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.detail
          : "Unable to connect to the FastAPI backend on port 8000.";
      setErrorMsg(msg);
    } finally {
      setLoadingExams(false);
    }
  }, []);

  useEffect(() => {
    void loadExams();
  }, [loadExams]);

  useEffect(() => {
    if (!selectedExamId) return;
    let cancelled = false;
    setLoadingDetail(true);
    setErrorMsg(null);
    setResult(null);

    fetchExamDetail(selectedExamId)
      .then((detail) => {
        if (cancelled) return;
        const bp = detail.blueprint;
        setBlueprint(bp);
        setModelReady(detail.model_ready);
        setScores(allocateSubjectScoresForTarget(bp, bp.distribution_profile.top_10_percent_marks));
        const defaultShift =
          bp.shifts.find((s) => Math.abs(s.difficulty_index) < 0.05) ?? bp.shifts[0];
        setShiftId(defaultShift?.id ?? "");
        setCategoryId(bp.categories[0]?.id ?? "");
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorMsg(err instanceof ApiError ? err.detail : "Failed to load exam blueprint.");
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedExamId]);

  const handlePredict = async () => {
    if (!blueprint) return;
    setPredicting(true);
    setErrorMsg(null);
    try {
      const prediction = await predictExamRank(blueprint.exam_id, {
        subject_scores: scores,
        shift_id: shiftId,
        category_id: categoryId,
      });
      setResult(prediction);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.detail : "Prediction request failed.");
    } finally {
      setPredicting(false);
    }
  };

  if (loadingExams) {
    return (
      <div className="flex min-h-[340px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-slate-900" />
          Loading exam blueprints...
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Hero / Dynamic Exam Selector */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Dynamic Exam Rank Predictor
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Select any configured exam blueprint to render subject scales, shift normalization,
              and LightGBM quantile intervals (<code>P10 / P50 / P90</code>).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadExams()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Blueprints
            </button>
            {isAdmin ? (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Onboard New Exam
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : null}
          </div>
        </div>

        {exams.length > 0 ? (
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {exams.map((exam) => {
              const isSelected = exam.exam_id === selectedExamId;
              return (
                <button
                  key={exam.exam_id}
                  type="button"
                  onClick={() => setSelectedExamId(exam.exam_id)}
                  style={
                    isSelected
                      ? { borderColor: exam.theme_accent, boxShadow: `0 0 0 1px ${exam.theme_accent}` }
                      : undefined
                  }
                  className={`rounded-xl border p-4 text-left transition ${
                    isSelected
                      ? "bg-slate-50/80"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">{exam.short_name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        exam.model_ready
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {exam.model_ready ? "Model Ready" : "Needs Training"}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-1 text-xs text-slate-500">{exam.display_name}</p>
                  <div className="mt-3 flex items-center gap-3 text-[11px] font-medium text-slate-600">
                    <span>{exam.subject_count} Subjects</span>
                    <span>•</span>
                    <span>{exam.shift_count} Shifts</span>
                    <span>•</span>
                    <span>{formatCandidatesCompact(exam.total_candidates)} Pool</span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="mt-5 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
            No active exams returned. Start the FastAPI backend (`uvicorn backend.app.main:app`) or
            create an exam in <Link href="/admin" className="font-semibold underline">Exam Manager</Link>.
          </div>
        )}
      </section>

      {errorMsg ? (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-semibold">Action / Connection Notice</div>
            <div className="mt-0.5 text-xs text-rose-700">{errorMsg}</div>
          </div>
        </div>
      ) : null}

      {loadingDetail ? (
        <div className="flex min-h-[240px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <Loader2 className="h-5 w-5 animate-spin text-slate-700" />
        </div>
      ) : blueprint ? (
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Dynamic Form Panel */}
          <div className="space-y-6 lg:col-span-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <span
                    className="inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold text-white"
                    style={{ backgroundColor: blueprint.theme_accent }}
                  >
                    {blueprint.conducting_body} • {blueprint.academic_year}
                  </span>
                  <h2 className="mt-1.5 text-lg font-bold text-slate-900">
                    {blueprint.display_name}
                  </h2>
                </div>
                <div className="text-right text-xs text-slate-500">
                  <div>Scale: {blueprint.scoring.rank_scale}</div>
                  <div>
                    Marking: +{blueprint.scoring.correct_marks} / {blueprint.scoring.incorrect_marks}
                  </div>
                </div>
              </div>

              {!modelReady ? (
                <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                  <div className="flex items-center gap-2">
                    <Cpu className="h-4 w-4 shrink-0" />
                    <span>
                      Serialized model <code>models/{blueprint.exam_id}.joblib</code> is not trained
                      yet.
                    </span>
                  </div>
                  {isAdmin ? (
                    <Link
                      href="/admin"
                      className="shrink-0 rounded-lg bg-amber-900 px-2.5 py-1 font-semibold text-white hover:bg-amber-800"
                    >
                      Train in Admin
                    </Link>
                  ) : null}
                </div>
              ) : null}

              <DynamicSubjectInputs
                blueprint={blueprint}
                scores={scores}
                onChangeScore={(sid, value) =>
                  setScores((prev) => ({
                    ...prev,
                    [sid]: value,
                  }))
                }
                onApplyPreset={(marks) =>
                  setScores(allocateSubjectScoresForTarget(blueprint, marks))
                }
              />

              {/* Shift Selector */}
              <div className="mt-6 space-y-2">
                <label
                  htmlFor="shift-select"
                  className="block text-sm font-semibold text-slate-900"
                >
                  Exam Shift / Paper Difficulty
                </label>
                <select
                  id="shift-select"
                  value={shiftId}
                  onChange={(e) => setShiftId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  {blueprint.shifts.map((shift) => (
                    <option key={shift.id} value={shift.id}>
                      {shift.label} (difficulty {shift.difficulty_index >= 0 ? "+" : ""}
                      {shift.difficulty_index.toFixed(2)}, offset{" "}
                      {shift.mean_shift_offset >= 0 ? "+" : ""}
                      {shift.mean_shift_offset})
                    </option>
                  ))}
                </select>
              </div>

              {/* Category Selector */}
              <div className="mt-5 space-y-2">
                <div className="text-sm font-semibold text-slate-900">Reservation Category</div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {blueprint.categories.map((cat) => {
                    const active = cat.id === categoryId;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryId(cat.id)}
                        style={
                          active
                            ? {
                                backgroundColor: blueprint.theme_accent,
                                borderColor: blueprint.theme_accent,
                              }
                            : undefined
                        }
                        className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition ${
                          active
                            ? "text-white shadow-xs"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        <div className="font-semibold">{cat.label}</div>
                        <div className={active ? "text-white/80" : "text-slate-500"}>
                          Cutoff ~{cat.cutoff_percentile}%
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled={predicting || !modelReady}
                onClick={() => void handlePredict()}
                style={{ backgroundColor: blueprint.theme_accent }}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {predicting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Running Quantile Inference...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Predict Quantile Rank Interval
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Result Display Panel */}
          <div className="lg:col-span-6">
            {result ? (
              <PredictionResultCard result={result} accentColor={blueprint.theme_accent} />
            ) : (
              <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/60 p-8 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-600">
                  <Layers className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  Ready for Shift-Normalized Inference
                </h3>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                  Adjust subject marks, pick your exam shift and category, and run quantile
                  LightGBM inference to estimate your Optimistic (`P10`), Expected (`P50`), and
                  Conservative (`P90`) All-India &amp; Category rank bounds.
                </p>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
