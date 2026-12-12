"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Cpu,
  Layers,
  Loader2,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import { DynamicSubjectInputs } from "@/components/DynamicSubjectInputs";
import { PredictionResultCard } from "@/components/PredictionResultCard";
import { ResponseSheetImporter } from "@/components/ResponseSheetImporter";
import {
  ADMIN_AUTH_EVENT,
  ApiError,
  fetchActiveExams,
  fetchAdminAuthStatus,
  fetchExamDetail,
  predictExamRank,
} from "@/lib/api";
import {
  adjustSubjectScoresByDelta,
  allocateSubjectScoresForTarget,
  formatCandidatesCompact,
} from "@/lib/blueprintUtils";
import {
  getExamGradient,
  getExamSecondaryAccent,
  getShiftDifficultyTone,
  hexToRgba,
} from "@/lib/themeUtils";
import type {
  ExamBlueprintConfig,
  ExamSummary,
  PredictResponse,
  RankScale,
  ResponseAnalysisSummary,
  ResponseSheetPredictionResponse,
} from "@/lib/types";

type ScaleFilter = "ALL" | RankScale;

export function PredictorWorkbench() {
  const [exams, setExams] = useState<ExamSummary[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [scaleFilter, setScaleFilter] = useState<ScaleFilter>("ALL");

  const [blueprint, setBlueprint] = useState<ExamBlueprintConfig | null>(null);
  const [modelReady, setModelReady] = useState<boolean>(false);

  const [scores, setScores] = useState<Record<string, number>>({});
  const [shiftId, setShiftId] = useState<string>("");
  const [categoryId, setCategoryId] = useState<string>("");

  const [liveMode, setLiveMode] = useState<boolean>(true);
  const [result, setResult] = useState<PredictResponse | null>(null);
  const [responseAnalysis, setResponseAnalysis] = useState<ResponseAnalysisSummary | null>(null);
  const [loadingExams, setLoadingExams] = useState<boolean>(true);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [predicting, setPredicting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);

  const activeRequestAbortRef = useRef<AbortController | null>(null);
  const skipNextAutoPredictRef = useRef<boolean>(false);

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
          : "Unable to connect to the backend service.";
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
    setResponseAnalysis(null);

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
        setErrorMsg(err instanceof ApiError ? err.detail : "Failed to load exam details.");
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedExamId]);

  const runPrediction = useCallback(
    async (
      examId: string,
      subjectScores: Record<string, number>,
      selectedShiftId: string,
      selectedCategoryId: string
    ) => {
      activeRequestAbortRef.current?.abort();
      const controller = new AbortController();
      activeRequestAbortRef.current = controller;

      setPredicting(true);
      setErrorMsg(null);
      try {
        const prediction = await predictExamRank(
          examId,
          {
            subject_scores: subjectScores,
            shift_id: selectedShiftId,
            category_id: selectedCategoryId,
          },
          controller.signal
        );
        if (!controller.signal.aborted) {
          setResult(prediction);
        }
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === "AbortError") ||
          (err instanceof Error && err.name === "AbortError")
        ) {
          return;
        }
        setErrorMsg(err instanceof ApiError ? err.detail : "Prediction request failed.");
      } finally {
        if (!controller.signal.aborted) {
          setPredicting(false);
        }
      }
    },
    []
  );

  // Instant live auto-prediction whenever marks, shift, or category change
  useEffect(() => {
    if (!liveMode || loadingDetail || !blueprint || !modelReady || !shiftId || !categoryId) {
      return;
    }
    if (skipNextAutoPredictRef.current) {
      skipNextAutoPredictRef.current = false;
      return;
    }

    const delayMs = result && result.exam_id === blueprint.exam_id ? 220 : 60;
    const timer = window.setTimeout(() => {
      void runPrediction(blueprint.exam_id, scores, shiftId, categoryId);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
    // `result` intentionally excluded to avoid re-triggering on prediction state write
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blueprint, scores, shiftId, categoryId, modelReady, liveMode, loadingDetail, runPrediction]);

  useEffect(() => {
    return () => {
      activeRequestAbortRef.current?.abort();
    };
  }, []);

  const filteredExams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exams.filter((exam) => {
      const matchesScale = scaleFilter === "ALL" || exam.scoring.rank_scale === scaleFilter;
      if (!matchesScale) return false;
      if (!q) return true;
      return (
        exam.short_name.toLowerCase().includes(q) ||
        exam.display_name.toLowerCase().includes(q) ||
        exam.conducting_body.toLowerCase().includes(q)
      );
    });
  }, [exams, searchQuery, scaleFilter]);

  const subjectIndexMap = useMemo(() => {
    const map: Record<string, number> = {};
    blueprint?.subjects.forEach((s, idx) => {
      map[s.id] = idx;
    });
    return map;
  }, [blueprint]);

  const handleParsedResponse = useCallback((res: ResponseSheetPredictionResponse) => {
    const nextScores: Record<string, number> = {};
    for (const sec of res.response_analysis.section_breakdown) {
      nextScores[sec.subject_id] = sec.clamped_marks;
    }
    skipNextAutoPredictRef.current = true;
    activeRequestAbortRef.current?.abort();
    setResponseAnalysis(res.response_analysis);
    setScores(nextScores);
    setShiftId(res.response_analysis.resolved_shift_id);
    setResult(res.prediction);
  }, []);

  if (loadingExams) {
    return (
      <div className="flex min-h-[360px] items-center justify-center rounded-3xl border border-indigo-100 bg-white/90 shadow-sm">
        <div className="flex flex-col items-center gap-3 text-sm font-semibold text-slate-600">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
          <span>Loading your exam predictors...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Step 1: Cheerful Hero & Exam Selector */}
      <section className="relative overflow-hidden rounded-3xl border border-indigo-100/90 bg-white/90 p-5 shadow-sm backdrop-blur-sm sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-indigo-500 via-fuchsia-500 to-amber-500"
        />

        <div className="flex flex-wrap items-start justify-between gap-4 pt-1">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-indigo-600 text-[10px] text-white">
                  1
                </span>
                Pick Your Exam
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 px-3 py-1 text-xs font-bold text-emerald-800 shadow-2xs">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                No Signup or Phone Number Required
              </span>
            </div>
            <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Predict Your{" "}
              <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 bg-clip-text text-transparent">
                Rank &amp; Percentile
              </span>{" "}
              Instantly
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Choose an exam below, move the subject sliders, and see your shift-adjusted rank update live.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setLiveMode((prev) => !prev)}
              aria-pressed={liveMode}
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                liveMode
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 shadow-2xs"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
              title="Toggle instant updates while moving sliders"
            >
              <Radio className={`h-3.5 w-3.5 ${liveMode ? "animate-pulse text-emerald-600" : "text-slate-400"}`} />
              {liveMode ? "Live Auto-Predict ON" : "Live Auto-Predict OFF"}
            </button>

            <button
              type="button"
              onClick={() => void loadExams()}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
              title="Reload exam list"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            {isAdmin ? (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
              >
                Add Exam
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : null}
          </div>
        </div>

        {/* Filter & Search Bar */}
        {exams.length > 0 ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "ALL", label: `All Exams (${exams.length})` },
                  { id: "AIR", label: "All-India Rank" },
                  { id: "PERCENTILE_FIRST", label: "Percentile Focus" },
                ] as const
              ).map((tab) => {
                const active = scaleFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setScaleFilter(tab.id)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? "bg-slate-900 text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {exams.length > 3 ? (
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search JEE, NEET, UPSC, CAT..."
                  className="w-full rounded-full border border-slate-200 bg-slate-50/80 py-1.5 pl-8 pr-3 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none"
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Vibrant Exam Cards */}
        {filteredExams.length > 0 ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredExams.map((exam) => {
              const isSelected = exam.exam_id === selectedExamId;
              const secondary = getExamSecondaryAccent(exam.theme_accent);
              return (
                <button
                  key={exam.exam_id}
                  type="button"
                  onClick={() => setSelectedExamId(exam.exam_id)}
                  style={
                    isSelected
                      ? {
                          borderColor: exam.theme_accent,
                          backgroundColor: hexToRgba(exam.theme_accent, 0.08),
                          boxShadow: `0 6px 20px -6px ${hexToRgba(exam.theme_accent, 0.35)}`,
                        }
                      : undefined
                  }
                  className={`group relative overflow-hidden rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                    isSelected
                      ? "-translate-y-0.5 border-2"
                      : "border-slate-200/90 bg-white hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm"
                  }`}
                >
                  <div
                    className="absolute inset-y-0 left-0 w-1.5"
                    style={{
                      background: `linear-gradient(180deg, ${exam.theme_accent}, ${secondary})`,
                    }}
                  />

                  <div className="pl-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="rounded-lg px-2 py-0.5 text-xs font-extrabold text-white shadow-2xs"
                          style={{ background: getExamGradient(exam.theme_accent) }}
                        >
                          {exam.short_name}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500">
                          {exam.conducting_body}
                        </span>
                      </div>

                      {isSelected ? (
                        <span
                          className="flex h-5 w-5 items-center justify-center rounded-full text-white shadow-2xs"
                          style={{ backgroundColor: exam.theme_accent }}
                        >
                          <Check className="h-3 w-3" />
                        </span>
                      ) : (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            exam.model_ready
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {exam.model_ready ? "Ready" : "Setup"}
                        </span>
                      )}
                    </div>

                    <p className="mt-2 line-clamp-1 text-sm font-bold text-slate-900">
                      {exam.display_name}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-600 tabular-nums">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5">
                        {exam.scoring.total_max_marks} Max Marks
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5">
                        {formatCandidatesCompact(exam.total_candidates)} Pool
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5">
                        {exam.subject_count} Subjects
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : exams.length > 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center text-sm text-slate-600">
            No exams match your filter.{" "}
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setScaleFilter("ALL");
              }}
              className="font-bold text-indigo-600 underline cursor-pointer"
            >
              Show all exams
            </button>
          </div>
        ) : (
          <div className="mt-5 rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
            No active exams available yet.{" "}
            <Link href="/admin" className="font-semibold text-indigo-600 underline">
              Open Exam Manager
            </Link>{" "}
            to configure one.
          </div>
        )}
      </section>

      {errorMsg ? (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 shadow-2xs">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-bold">Something went wrong</div>
            <div className="mt-0.5 text-xs text-rose-700">{errorMsg}</div>
          </div>
        </div>
      ) : null}

      {loadingDetail ? (
        <div className="flex min-h-[260px] items-center justify-center rounded-3xl border border-indigo-100 bg-white/90">
          <div className="flex items-center gap-3 text-sm font-semibold text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            Preparing {selectedExamId.toUpperCase()} calculator...
          </div>
        </div>
      ) : blueprint ? (
        <div className="grid items-start gap-6 lg:grid-cols-12">
          {/* Steps 2 & 3: Interactive Inputs */}
          <div className="space-y-6 lg:col-span-6">
            <div className="rounded-3xl border border-slate-200/80 bg-white/95 p-5 shadow-sm sm:p-6">
              {/* Exam Banner Header */}
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white"
                      style={{ background: getExamGradient(blueprint.theme_accent) }}
                    >
                      Step 2 · Marks &amp; Setup
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      {blueprint.conducting_body} · {blueprint.academic_year}
                    </span>
                  </div>
                  <h2 className="mt-1.5 text-lg font-extrabold text-slate-900">
                    {blueprint.display_name}
                  </h2>
                </div>

                <div className="rounded-xl bg-slate-50 px-3 py-1.5 text-right text-xs font-semibold text-slate-600 ring-1 ring-slate-200/70 tabular-nums">
                  <div>
                    Marking: <span className="text-emerald-700">+{blueprint.scoring.correct_marks}</span>{" "}
                    / <span className="text-rose-600">{blueprint.scoring.incorrect_marks}</span>
                  </div>
                </div>
              </div>

              {!modelReady ? (
                <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                  <div className="flex items-center gap-2">
                    <Cpu className="h-4 w-4 shrink-0" />
                    <span>
                      Prediction model for <strong>{blueprint.short_name}</strong> is not trained yet.
                    </span>
                  </div>
                  {isAdmin ? (
                    <Link
                      href="/admin"
                      className="shrink-0 rounded-xl bg-amber-900 px-3 py-1.5 font-semibold text-white hover:bg-amber-800"
                    >
                      Train in Admin
                    </Link>
                  ) : null}
                </div>
              ) : null}

              <ResponseSheetImporter
                blueprint={blueprint}
                shiftId={shiftId}
                categoryId={categoryId}
                modelReady={modelReady}
                subjectIndexMap={subjectIndexMap}
                analysis={responseAnalysis}
                normalizedMarks={result?.shift_analysis.normalized_marks ?? null}
                onClearAnalysis={() => setResponseAnalysis(null)}
                onResultApplied={handleParsedResponse}
              />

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

              {/* Step 3A: Interactive Clickable Shift Difficulty Cards */}
              <div className="mt-6 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold text-white"
                      style={{ backgroundColor: blueprint.theme_accent }}
                    >
                      3
                    </span>
                    <span className="text-sm font-bold text-slate-900">
                      Exam Shift / Paper Difficulty
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-slate-400">Tap to choose</span>
                </div>

                <div
                  className={`grid gap-2.5 ${
                    blueprint.shifts.length > 2 ? "sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-2"
                  }`}
                >
                  {blueprint.shifts.map((shift) => {
                    const active = shift.id === shiftId;
                    const tone = getShiftDifficultyTone(shift.difficulty_index);
                    return (
                      <button
                        key={shift.id}
                        type="button"
                        onClick={() => setShiftId(shift.id)}
                        style={
                          active
                            ? {
                                borderColor: blueprint.theme_accent,
                                backgroundColor: hexToRgba(blueprint.theme_accent, 0.08),
                              }
                            : undefined
                        }
                        className={`rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                          active
                            ? "border-2 shadow-xs"
                            : "border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-white"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold ${tone.badgeClass}`}
                          >
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: tone.dotColor }}
                            />
                            {tone.label}
                          </span>
                          {active ? (
                            <Check
                              className="h-4 w-4 shrink-0"
                              style={{ color: blueprint.theme_accent }}
                            />
                          ) : null}
                        </div>
                        <div className="mt-1.5 text-xs font-bold text-slate-900">{shift.label}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">{tone.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 3B: Interactive Category Pills */}
              <div className="mt-5 space-y-2.5">
                <div className="text-sm font-bold text-slate-900">Reservation Category</div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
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
                                background: getExamGradient(blueprint.theme_accent),
                                borderColor: blueprint.theme_accent,
                              }
                            : undefined
                        }
                        className={`rounded-2xl border px-3.5 py-2.5 text-left text-xs font-medium transition-all cursor-pointer ${
                          active
                            ? "text-white shadow-sm"
                            : "border-slate-200 bg-slate-50/70 text-slate-700 hover:border-slate-300 hover:bg-white"
                        }`}
                      >
                        <div className="font-bold">{cat.label}</div>
                        <div className={active ? "text-white/85" : "text-slate-500"}>
                          Cutoff ~{cat.cutoff_percentile}%ile
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled={predicting || !modelReady}
                onClick={() =>
                  void runPrediction(blueprint.exam_id, scores, shiftId, categoryId)
                }
                style={{ background: getExamGradient(blueprint.theme_accent) }}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-bold text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {predicting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Updating Rank Estimate...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    {liveMode ? "Recalculate Rank Now" : "Calculate My Rank"}
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Live Sticky Result Display Panel */}
          <div className="lg:sticky lg:top-20 lg:col-span-6">
            {result ? (
              <PredictionResultCard
                result={result}
                accentColor={blueprint.theme_accent}
                isUpdating={predicting}
                subjectIndexMap={subjectIndexMap}
                onSimulateBoost={(delta) =>
                  setScores((prev) => adjustSubjectScoresByDelta(blueprint, prev, delta))
                }
              />
            ) : (
              <div className="flex min-h-[420px] flex-col items-center justify-center rounded-3xl border border-dashed border-indigo-200 bg-white/80 p-8 text-center shadow-2xs">
                <div
                  className="flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-md"
                  style={{ background: getExamGradient(blueprint.theme_accent) }}
                >
                  {predicting ? (
                    <Loader2 className="h-7 w-7 animate-spin" />
                  ) : (
                    <Layers className="h-7 w-7" />
                  )}
                </div>
                <h3 className="mt-4 text-lg font-extrabold text-slate-900">
                  {predicting ? "Calculating your live rank..." : "Your Rank Estimate Appears Here"}
                </h3>
                <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500">
                  Move any subject slider, tap a score preset, or switch exam shifts to see your
                  Optimistic, Expected, and Safe rank range right away.
                </p>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
