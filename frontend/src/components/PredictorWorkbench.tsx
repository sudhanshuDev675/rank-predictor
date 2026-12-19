"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Check,
  ChevronRight,
  Cpu,
  FileSpreadsheet,
  Layers,
  Loader2,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
} from "lucide-react";

import { CountdownAndHistoryBar } from "@/components/CountdownAndHistoryBar";
import { DynamicSubjectInputs } from "@/components/DynamicSubjectInputs";
import { ExamGuideAndFaq } from "@/components/ExamGuideAndFaq";
import { ExamIcon } from "@/components/ExamIcon";
import { FloatingHelpAssistant } from "@/components/FloatingHelpAssistant";
import { PredictionResultCard } from "@/components/PredictionResultCard";
import { ResponseSheetImporter } from "@/components/ResponseSheetImporter";
import { ReviewedSampleShowcase } from "@/components/test-studio/ReviewedSampleShowcase";
import { TooltipInfo } from "@/components/TooltipInfo";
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
  clearPredictionHistory,
  loadPredictionHistory,
  savePredictionToHistory,
  type PredictionHistoryItem,
} from "@/lib/historyStorage";
import { formatExamDisplayName } from "@/lib/testStudioApi";
import { getExamPath } from "@/lib/examCatalog";
import { getShiftDifficultyTone } from "@/lib/themeUtils";
import type {
  ExamBlueprintConfig,
  ExamDetailResponse,
  ExamSummary,
  PredictResponse,
  RankScale,
  ResponseAnalysisSummary,
  ResponseSheetPredictionResponse,
} from "@/lib/types";

type ScaleFilter = "ALL" | RankScale;
type InputMode = "manual" | "response_sheet";

interface PendingDeepLink {
  examId?: string;
  shiftId?: string;
  categoryId?: string;
  scores?: Record<string, number>;
}

interface PredictorWorkbenchProps {
  initialExams?: ExamSummary[];
  initialDetail?: ExamDetailResponse | null;
  lockedExamId?: string;
  examOptions?: ExamSummary[];
  hideGuideAndFaq?: boolean;
}

function resolveDefaultInputs(
  bp: ExamBlueprintConfig,
  deepLink: PendingDeepLink | null,
  pendingTarget: { examId: string; targetMarks: number } | null
) {
  let nextScores: Record<string, number>;
  if (pendingTarget && pendingTarget.examId === bp.exam_id) {
    nextScores = allocateSubjectScoresForTarget(bp, pendingTarget.targetMarks);
  } else if (deepLink && deepLink.examId === bp.exam_id && deepLink.scores) {
    nextScores = allocateSubjectScoresForTarget(bp, bp.distribution_profile.top_10_percent_marks);
    for (const subj of bp.subjects) {
      const incoming = deepLink.scores[subj.id];
      if (Number.isFinite(incoming)) {
        nextScores[subj.id] = Math.min(subj.max_marks, Math.max(subj.min_marks, incoming));
      }
    }
  } else {
    nextScores = allocateSubjectScoresForTarget(bp, bp.distribution_profile.top_10_percent_marks);
  }

  const defaultShift =
    (deepLink &&
      deepLink.examId === bp.exam_id &&
      bp.shifts.find((s) => s.id === deepLink.shiftId)) ||
    bp.shifts.find((s) => Math.abs(s.difficulty_index) < 0.05) ||
    bp.shifts[0];

  const defaultCat =
    (deepLink &&
      deepLink.examId === bp.exam_id &&
      bp.categories.find((c) => c.id === deepLink.categoryId)) ||
    bp.categories[0];

  return {
    nextScores,
    nextShiftId: defaultShift?.id ?? "",
    nextCategoryId: defaultCat?.id ?? "",
  };
}

export function PredictorWorkbench({
  initialExams = [],
  initialDetail = null,
  lockedExamId,
  examOptions,
  hideGuideAndFaq = false,
}: PredictorWorkbenchProps) {
  const isFocusedPage = Boolean(lockedExamId || (examOptions && examOptions.length > 0));
  const initialBp = initialDetail?.blueprint ?? null;
  const initialSelectionId =
    lockedExamId || initialBp?.exam_id || examOptions?.[0]?.exam_id || initialExams[0]?.exam_id || "";
  const seededDefaults = initialBp ? resolveDefaultInputs(initialBp, null, null) : null;

  const [exams, setExams] = useState<ExamSummary[]>(initialExams);
  const [selectedExamId, setSelectedExamId] = useState<string>(initialSelectionId);
  const [heroExamId, setHeroExamId] = useState<string>(initialSelectionId);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [scaleFilter, setScaleFilter] = useState<ScaleFilter>("ALL");

  const [blueprint, setBlueprint] = useState<ExamBlueprintConfig | null>(initialBp);
  const [modelReady, setModelReady] = useState<boolean>(initialDetail?.model_ready ?? false);

  const [inputMode, setInputMode] = useState<InputMode>("manual");
  const [scores, setScores] = useState<Record<string, number>>(seededDefaults?.nextScores ?? {});
  const [shiftId, setShiftId] = useState<string>(seededDefaults?.nextShiftId ?? "");
  const [categoryId, setCategoryId] = useState<string>(seededDefaults?.nextCategoryId ?? "");
  const [hasInputErrors, setHasInputErrors] = useState<boolean>(false);

  const [liveMode, setLiveMode] = useState<boolean>(true);
  const [result, setResult] = useState<PredictResponse | null>(null);
  const [responseAnalysis, setResponseAnalysis] = useState<ResponseAnalysisSummary | null>(null);
  const [history, setHistory] = useState<PredictionHistoryItem[]>([]);

  const [loadingExams, setLoadingExams] = useState<boolean>(initialExams.length === 0);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [predicting, setPredicting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);

  const calculatorSectionRef = useRef<HTMLElement | null>(null);
  const activeRequestAbortRef = useRef<AbortController | null>(null);
  const skipNextAutoPredictRef = useRef<boolean>(false);
  const pendingTargetMarksRef = useRef<{ examId: string; targetMarks: number } | null>(null);
  const pendingDeepLinkRef = useRef<PendingDeepLink | null>(null);

  // Hydrate history & parse optional shared URL query parameters safely on client mount
  useEffect(() => {
    setHistory(loadPredictionHistory());
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const qExam = params.get("exam")?.trim();
    if (!qExam) return;

    const qShift = params.get("shift")?.trim() || undefined;
    const qCat = params.get("cat")?.trim() || undefined;
    const rawScores = params.get("scores")?.trim();
    const parsedScores: Record<string, number> = {};
    if (rawScores) {
      for (const pair of rawScores.split(",")) {
        const [k, v] = pair.split(":");
        if (k && v !== undefined) {
          const num = Number(v);
          if (Number.isFinite(num)) {
            parsedScores[decodeURIComponent(k)] = num;
          }
        }
      }
    }
    pendingDeepLinkRef.current = {
      examId: qExam,
      shiftId: qShift,
      categoryId: qCat,
      scores: Object.keys(parsedScores).length > 0 ? parsedScores : undefined,
    };
  }, []);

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

  const loadExams = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingExams(true);
      setErrorMsg(null);
      try {
        const list = await fetchActiveExams();
        setExams(list);
        if (list.length > 0) {
          const allowedSet = examOptions ? new Set(examOptions.map((o) => o.exam_id)) : null;
          const deepId = lockedExamId || pendingDeepLinkRef.current?.examId;
          const matchedDeep =
            deepId && (!allowedSet || allowedSet.has(deepId))
              ? list.find((e) => e.exam_id === deepId)
              : undefined;
          setSelectedExamId((prev) => {
            if (matchedDeep) return matchedDeep.exam_id;
            return prev && list.some((e) => e.exam_id === prev)
              ? prev
              : examOptions?.[0]?.exam_id || list[0].exam_id;
          });
          setHeroExamId((prev) => {
            if (matchedDeep) return matchedDeep.exam_id;
            return prev && list.some((e) => e.exam_id === prev)
              ? prev
              : examOptions?.[0]?.exam_id || list[0].exam_id;
          });
        } else if (!silent) {
          setSelectedExamId("");
          setHeroExamId("");
          setBlueprint(null);
        }
      } catch (err) {
        if (!silent) {
          const msg =
            err instanceof ApiError
              ? err.detail
              : "Unable to connect to the prediction service.";
          setErrorMsg(msg);
        }
      } finally {
        if (!silent) setLoadingExams(false);
      }
    },
    [lockedExamId, examOptions]
  );

  useEffect(() => {
    void loadExams(initialExams.length > 0);
  }, [loadExams, initialExams.length]);

  useEffect(() => {
    if (!selectedExamId) return;
    let cancelled = false;
    const isAlreadySeeded = blueprint?.exam_id === selectedExamId;
    if (!isAlreadySeeded) {
      setLoadingDetail(true);
      setResult(null);
      setResponseAnalysis(null);
    }
    setErrorMsg(null);
    setHasInputErrors(false);
    setHeroExamId(selectedExamId);

    fetchExamDetail(selectedExamId)
      .then((detail) => {
        if (cancelled) return;
        const bp = detail.blueprint;
        setBlueprint(bp);
        setModelReady(detail.model_ready);

        // Apply deep-link parameters or benchmark override if present for this exam
        const pendingTarget = pendingTargetMarksRef.current;
        const deepLink = pendingDeepLinkRef.current;
        const shouldResetScores =
          !isAlreadySeeded ||
          Boolean(pendingTarget && pendingTarget.examId === bp.exam_id) ||
          Boolean(deepLink && deepLink.examId === bp.exam_id);

        if (shouldResetScores) {
          const resolved = resolveDefaultInputs(bp, deepLink, pendingTarget);
          if (pendingTarget && pendingTarget.examId === bp.exam_id) {
            pendingTargetMarksRef.current = null;
          }
          setScores(resolved.nextScores);
          setShiftId(resolved.nextShiftId);
          setCategoryId(resolved.nextCategoryId);
          if (deepLink && deepLink.examId === bp.exam_id) {
            pendingDeepLinkRef.current = null;
          }
        }
      })
      .catch((err) => {
        if (cancelled || isAlreadySeeded) return;
        setErrorMsg(err instanceof ApiError ? err.detail : "Failed to load exam configuration.");
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
    // `blueprint?.exam_id` intentionally omitted to prevent double-fetch after setting blueprint
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  // Instant live auto-prediction whenever valid marks, shift, or category change
  useEffect(() => {
    if (
      !liveMode ||
      loadingDetail ||
      !blueprint ||
      !modelReady ||
      !shiftId ||
      !categoryId ||
      hasInputErrors
    ) {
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    blueprint,
    scores,
    shiftId,
    categoryId,
    modelReady,
    liveMode,
    loadingDetail,
    hasInputErrors,
    runPrediction,
  ]);

  // Record finished results into local device history
  useEffect(() => {
    if (!result || !blueprint || result.exam_id !== blueprint.exam_id) return;
    const updated = savePredictionToHistory(
      result,
      blueprint.short_name,
      blueprint.scoring.total_max_marks,
      scores
    );
    setHistory(updated);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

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
        exam.conducting_body.toLowerCase().includes(q) ||
        exam.description.toLowerCase().includes(q)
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

  const scrollToCalculator = useCallback(() => {
    calculatorSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const handleSelectExamAndScroll = useCallback(
    (examId: string) => {
      setSelectedExamId(examId);
      setHeroExamId(examId);
      scrollToCalculator();
    },
    [scrollToCalculator]
  );

  const handleHeroPredictClick = () => {
    const targetId = heroExamId || selectedExamId || exams[0]?.exam_id;
    if (!targetId) return;
    if (targetId !== selectedExamId) {
      setSelectedExamId(targetId);
    } else if (blueprint && modelReady && !hasInputErrors) {
      void runPrediction(blueprint.exam_id, scores, shiftId, categoryId);
    }
    scrollToCalculator();
  };

  const handleParsedResponse = useCallback(
    (res: ResponseSheetPredictionResponse) => {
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
      setHasInputErrors(false);
    },
    []
  );

  const handleSimulateBenchmark = useCallback(
    (examId: string, targetMarks: number) => {
      if (blueprint && blueprint.exam_id === examId) {
        setScores(allocateSubjectScoresForTarget(blueprint, targetMarks));
        setInputMode("manual");
        scrollToCalculator();
        return;
      }
      pendingTargetMarksRef.current = { examId, targetMarks };
      setSelectedExamId(examId);
      setInputMode("manual");
      scrollToCalculator();
    },
    [blueprint, scrollToCalculator]
  );

  const handleRestoreHistory = useCallback(
    (item: PredictionHistoryItem) => {
      if (blueprint && blueprint.exam_id === item.exam_id) {
        setScores(item.subject_scores);
        setShiftId(item.shift_id);
        setCategoryId(item.category_id);
        setInputMode("manual");
        scrollToCalculator();
        return;
      }
      pendingDeepLinkRef.current = {
        examId: item.exam_id,
        shiftId: item.shift_id,
        categoryId: item.category_id,
        scores: item.subject_scores,
      };
      setSelectedExamId(item.exam_id);
      setInputMode("manual");
      scrollToCalculator();
    },
    [blueprint, scrollToCalculator]
  );

  const progressSteps = [
    { id: 1, label: "Select Exam", complete: Boolean(blueprint) },
    { id: 2, label: "Marks / Sheet", complete: Boolean(blueprint && !hasInputErrors) },
    { id: 3, label: "Shift & Category", complete: Boolean(shiftId && categoryId) },
    { id: 4, label: "Rank Dashboard", complete: Boolean(result) },
  ];

  return (
    <>
      <div className="space-y-10">
        {!isFocusedPage ? (
          <>
            {/* HERO SECTION */}
            <section
              id="top"
              className="no-print relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-8 lg:p-10"
            >
          <div className="grid items-center gap-8 lg:grid-cols-12">
            {/* Hero Copy & Value Badges */}
            <div className="space-y-5 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#3478F6]/10 px-3 py-1 text-xs font-bold text-[#3478F6] dark:bg-[#4F8BFF]/15 dark:text-[#4F8BFF]">
                  <Sparkles className="h-3.5 w-3.5" />
                  100% Free Prediction Tool
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-[#16A36A] dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  No Registration Required · Zero Phone/OTP
                </span>
              </div>

              <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#101B33] dark:text-white sm:text-4xl lg:text-[42px] lg:leading-[1.14]">
                Your Exam Score. Your Future.{" "}
                <span className="text-[#3478F6] dark:text-[#4F8BFF]">Your Rank.</span>
              </h1>

              <p className="max-w-2xl text-sm leading-relaxed text-[#5A677D] dark:text-slate-300 sm:text-base">
                Predict your expected All-India Rank, percentile and admission possibilities with
                our intelligent exam prediction tools.
              </p>

              {/* Verified System Capabilities Strip */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs font-semibold text-[#202B3C] dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-[#16A36A]" />
                  {exams.length > 0 ? `${exams.length} Supported Exam Models` : "Multi-Exam Configs"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-[#16A36A]" />
                  P10 / P50 / P90 Confidence Bounds
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-[#16A36A]" />
                  Equipercentile Shift Normalization
                </span>
              </div>

              {/* ExamRank AI Test Studio Announcement Strip */}
              <div className="rounded-2xl border border-blue-200/80 bg-[#F5F7FB] p-3.5 dark:border-blue-900/50 dark:bg-[#0D1629]">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-[#101B33] dark:text-white">
                      Your Exam. Your AI Preparation. Just ₹49/month.
                    </span>
                    <p className="mt-0.5 text-[#5A677D] dark:text-slate-300">
                      Choose your competitive examination and generate up to 10 personalized mock tests every day.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href="/test-generator/pricing"
                      className="rounded-lg bg-[#3478F6] px-3 py-1.5 font-semibold text-white hover:bg-blue-600"
                    >
                      Choose Exam (₹49/mo)
                    </Link>
                    <Link
                      href="/ai-test-paper-generator"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-[#101B33] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    >
                      Try Free Demo
                    </Link>
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive Quick Launch SaaS Widget */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-slate-200 bg-[#F5F7FB] p-5 shadow-xs dark:border-slate-700/80 dark:bg-[#0B1221]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#5A677D] dark:text-slate-400">
                    Quick Start Estimator
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#101B33] ring-1 ring-slate-200 dark:bg-[#16233F] dark:text-slate-200 dark:ring-slate-700">
                    Instant Results
                  </span>
                </div>

                <div className="mt-4 space-y-3.5">
                  <div>
                    <label
                      htmlFor="hero-exam-dropdown"
                      className="mb-1.5 block text-xs font-bold text-[#101B33] dark:text-white"
                    >
                      Select Your Competitive Exam
                    </label>
                    <select
                      id="hero-exam-dropdown"
                      disabled={loadingExams || exams.length === 0}
                      value={heroExamId}
                      onChange={(e) => setHeroExamId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm font-semibold text-[#101B33] shadow-2xs focus:border-[#3478F6] focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-[#111C33] dark:text-white"
                    >
                      {loadingExams ? (
                        <option value="">Loading supported exams...</option>
                      ) : exams.length === 0 ? (
                        <option value="">No active exams configured</option>
                      ) : (
                        exams.map((exam) => (
                          <option key={exam.exam_id} value={exam.exam_id}>
                            {exam.short_name} — {exam.display_name} ({exam.scoring.total_max_marks}{" "}
                            Marks)
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={loadingExams || exams.length === 0}
                    onClick={handleHeroPredictClick}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#3478F6] px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#2563EB] disabled:opacity-50 cursor-pointer"
                  >
                    <span>Predict My Rank</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <p className="text-center text-[11px] font-medium text-[#5A677D] dark:text-slate-400">
                    Supports manual marks entry &amp; official response sheet auto-calculation
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FLAGSHIP PRODUCT SHOWCASE: AI TEST GENERATOR + REVIEWED SAMPLES */}
        <ReviewedSampleShowcase />

        {/* POPULAR EXAMS CATALOG */}
        <section
          id="exams"
          aria-label="Popular Competitive Exams"
          className="no-print rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-extrabold tracking-tight text-[#101B33] dark:text-white sm:text-2xl">
                Popular Competitive Exam Predictors
              </h2>
              <p className="mt-1 text-sm text-[#5A677D] dark:text-slate-400">
                Choose an exam card to launch its dedicated rank calculator and shift normalizer.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/exams"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#3478F6]/30 bg-[#3478F6]/8 px-3 py-2 text-xs font-bold text-[#3478F6] transition hover:bg-[#3478F6] hover:text-white dark:border-[#4F8BFF]/40 dark:text-blue-300"
              >
                All Exam Pages
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => void loadExams(false)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#5A677D] transition hover:border-slate-300 hover:text-[#101B33] dark:border-slate-700 dark:bg-[#16233F] dark:text-slate-300 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingExams ? "animate-spin" : ""}`} />
                Refresh
              </button>
              {isAdmin ? (
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#101B33] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#3478F6] dark:bg-[#3478F6]"
                >
                  Manage Exams
                </Link>
              ) : null}
            </div>
          </div>

          {/* Filters & Search */}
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
                      className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        active
                          ? "bg-[#101B33] text-white dark:bg-[#3478F6]"
                          : "bg-[#F5F7FB] text-[#5A677D] hover:bg-slate-200/70 hover:text-[#101B33] dark:bg-[#16233F] dark:text-slate-300"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5A677D]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search JEE, NEET, GATE, CAT, UPSC..."
                  className="w-full rounded-xl border border-slate-200 bg-[#F5F7FB] py-2 pl-9 pr-3 text-xs font-medium text-[#101B33] placeholder:text-slate-400 focus:border-[#3478F6] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#0B1221] dark:text-white"
                />
              </div>
            </div>
          ) : null}

          {/* Exam Grid or Loading Skeletons */}
          {loadingExams ? (
            <div className="mt-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              {Array.from({ length: 10 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-[#F5F7FB] p-4 dark:border-slate-800 dark:bg-[#16233F]"
                />
              ))}
            </div>
          ) : filteredExams.length > 0 ? (
            <div className="mt-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              {filteredExams.map((exam) => {
                const isSelected = exam.exam_id === selectedExamId;
                return (
                  <div
                    key={exam.exam_id}
                    className={`group flex flex-col justify-between rounded-2xl border p-4 transition-all ${
                      isSelected
                        ? "border-[#3478F6] bg-[#3478F6]/5 ring-1 ring-[#3478F6]/30 dark:border-[#4F8BFF] dark:bg-[#3478F6]/15"
                        : "border-slate-200 bg-white hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm dark:border-slate-800 dark:bg-[#0B1221] dark:hover:border-slate-700"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${
                              isSelected
                                ? "bg-[#3478F6] text-white"
                                : "bg-[#EEF2F9] text-[#101B33] group-hover:bg-[#3478F6] group-hover:text-white dark:bg-[#16233F] dark:text-slate-200"
                            }`}
                          >
                            <ExamIcon
                              shortName={exam.short_name}
                              conductingBody={exam.conducting_body}
                              description={exam.description}
                              className="h-4 w-4"
                            />
                          </span>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#5A677D] dark:text-slate-400">
                            {exam.conducting_body}
                          </span>
                        </div>
                        {isSelected ? (
                          <span className="rounded-full bg-[#16A36A] px-2 py-0.5 text-[10px] font-bold text-white">
                            Active
                          </span>
                        ) : null}
                      </div>

                      <h3 className="mt-3 font-display text-sm font-extrabold text-[#101B33] dark:text-white">
                        <Link
                          href={getExamPath(exam.exam_id)}
                          className="transition hover:text-[#3478F6] dark:hover:text-[#4F8BFF]"
                        >
                          {exam.short_name}
                        </Link>
                      </h3>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#5A677D] dark:text-slate-400">
                        {exam.description}
                      </p>
                    </div>

                    <div className="mt-3 space-y-2 pt-2">
                      <div className="flex flex-wrap gap-1 text-[10px] font-semibold text-[#5A677D] dark:text-slate-300 tabular-nums">
                        <span className="rounded-md bg-[#F5F7FB] px-2 py-0.5 dark:bg-[#16233F]">
                          {exam.scoring.total_max_marks} Max
                        </span>
                        <span className="rounded-md bg-[#F5F7FB] px-2 py-0.5 dark:bg-[#16233F]">
                          {formatCandidatesCompact(exam.total_candidates)} Est.
                        </span>
                        <span className="rounded-md bg-[#F5F7FB] px-2 py-0.5 dark:bg-[#16233F]">
                          {exam.subject_count} Sec
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSelectExamAndScroll(exam.exam_id)}
                          className={`flex flex-1 items-center justify-between rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer ${
                            isSelected
                              ? "bg-[#101B33] text-white dark:bg-[#3478F6]"
                              : "bg-[#EEF2F9] text-[#101B33] hover:bg-[#3478F6] hover:text-white dark:bg-[#16233F] dark:text-slate-200 dark:hover:bg-[#3478F6]"
                          }`}
                        >
                          <span>{isSelected ? "Active" : "Predict"}</span>
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                        <Link
                          href={getExamPath(exam.exam_id)}
                          title={`Open dedicated ${exam.short_name} Rank Predictor page`}
                          className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-bold text-[#5A677D] transition hover:border-[#3478F6] hover:text-[#3478F6] dark:border-slate-700 dark:bg-[#16233F] dark:text-slate-300"
                        >
                          Page
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : exams.length > 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-[#F5F7FB] p-6 text-center text-sm text-[#5A677D] dark:border-slate-700 dark:bg-[#0B1221]">
              No exams match &ldquo;{searchQuery}&rdquo;.{" "}
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setScaleFilter("ALL");
                }}
                className="font-bold text-[#3478F6] underline cursor-pointer"
              >
                Show all exams
              </button>
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-[#5A677D] dark:border-slate-700">
              No active exams available.{" "}
              <Link href="/admin" className="font-bold text-[#3478F6] underline">
                Open Admin Manager
              </Link>{" "}
              to configure exams.
            </div>
          )}
        </section>
          </>
        ) : null}

        {/* INTERACTIVE CALCULATOR & RESULT WORKBENCH */}
        <section
          id="calculator"
          ref={calculatorSectionRef}
          aria-label="Interactive Rank Predictor Calculator and Results Dashboard"
          className="scroll-mt-20 space-y-5"
        >
          {/* Multi-Step Progress Strip */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-xs dark:border-slate-800 dark:bg-[#111C33]">
            <div className="flex flex-wrap items-center gap-2 sm:gap-4">
              {progressSteps.map((step, idx) => (
                <div key={step.id} className="flex items-center gap-2 text-xs">
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full font-mono text-[11px] font-bold transition ${
                      step.complete
                        ? "bg-[#16A36A] text-white"
                        : "bg-[#EEF2F9] text-[#5A677D] dark:bg-[#16233F] dark:text-slate-300"
                    }`}
                  >
                    {step.complete ? <Check className="h-3.5 w-3.5" /> : step.id}
                  </span>
                  <span
                    className={`font-semibold ${
                      step.complete
                        ? "text-[#101B33] dark:text-white"
                        : "text-[#5A677D] dark:text-slate-400"
                    }`}
                  >
                    {step.label}
                  </span>
                  {idx < progressSteps.length - 1 ? (
                    <ChevronRight className="hidden h-3.5 w-3.5 text-slate-300 dark:text-slate-700 sm:block" />
                  ) : null}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setLiveMode((prev) => !prev)}
              aria-pressed={liveMode}
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                liveMode
                  ? "border-emerald-200 bg-emerald-50 text-[#16A36A] dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                  : "border-slate-200 bg-[#F5F7FB] text-[#5A677D] dark:border-slate-700 dark:bg-[#16233F] dark:text-slate-300"
              }`}
            >
              <Radio className={`h-3.5 w-3.5 ${liveMode ? "animate-pulse" : ""}`} />
              {liveMode ? "Live Auto-Predict ON" : "Live Auto-Predict OFF"}
            </button>
          </div>

          {errorMsg ? (
            <div className="no-print flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <div className="font-bold">Calculation Notice</div>
                <div className="mt-0.5 text-xs">{errorMsg}</div>
              </div>
            </div>
          ) : null}

          {loadingDetail ? (
            <div className="flex min-h-[340px] items-center justify-center rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111C33]">
              <div className="flex items-center gap-3 text-sm font-semibold text-[#5A677D] dark:text-slate-300">
                <Loader2 className="h-5 w-5 animate-spin text-[#3478F6]" />
                Loading {formatExamDisplayName(selectedExamId)} configuration &amp; quantile curves...
              </div>
            </div>
          ) : blueprint ? (
            <div className="space-y-5">
              <div className="grid items-start gap-6 lg:grid-cols-12">
                {/* LEFT COLUMN: Structured Predictor Form */}
                <div className="no-print min-w-0 space-y-6 lg:col-span-6">
                  <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-6">
                    {/* Optional Paper / Branch Switcher for Multi-Branch Hubs (e.g. GATE) */}
                    {examOptions && examOptions.length > 1 ? (
                      <div className="mb-5">
                        <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#5A677D] dark:text-slate-400">
                          Select Paper / Track
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {examOptions.map((option) => {
                            const active = selectedExamId === option.exam_id;
                            return (
                              <button
                                key={option.exam_id}
                                type="button"
                                onClick={() => setSelectedExamId(option.exam_id)}
                                className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                                  active
                                    ? "border-[#101B33] bg-[#101B33] text-white dark:border-[#3478F6] dark:bg-[#3478F6]"
                                    : "border-slate-200 bg-[#F5F7FB] text-[#101B33] hover:border-[#3478F6] hover:text-[#3478F6] dark:border-slate-700 dark:bg-[#16233F] dark:text-slate-200"
                                }`}
                              >
                                {option.short_name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    {/* Exam Context Header */}
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg bg-[#101B33] px-2.5 py-0.5 text-[11px] font-bold text-white dark:bg-[#3478F6]">
                            {blueprint.short_name}
                          </span>
                          <span className="text-xs font-semibold text-[#5A677D] dark:text-slate-400">
                            {blueprint.conducting_body} · {blueprint.academic_year} Cycle
                          </span>
                        </div>
                        <h2 className="mt-1.5 font-display text-lg font-extrabold text-[#101B33] dark:text-white">
                          {blueprint.display_name}
                        </h2>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-[#F5F7FB] px-3 py-1.5 text-xs font-semibold text-[#202B3C] dark:border-slate-700 dark:bg-[#16233F] dark:text-slate-200 tabular-nums">
                        Marking:{" "}
                        <span className="font-bold text-[#16A36A]">
                          +{blueprint.scoring.correct_marks}
                        </span>{" "}
                        /{" "}
                        <span className="font-bold text-rose-600 dark:text-rose-400">
                          {blueprint.scoring.incorrect_marks}
                        </span>
                      </div>
                    </div>

                    {!modelReady ? (
                      <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
                        <div className="flex items-center gap-2">
                          <Cpu className="h-4 w-4 shrink-0" />
                          <span>
                            Model artifact for <strong>{blueprint.short_name}</strong> is not trained yet.
                          </span>
                        </div>
                        {isAdmin ? (
                          <Link
                            href="/admin"
                            className="shrink-0 rounded-xl bg-amber-900 px-3 py-1.5 font-semibold text-white hover:bg-amber-800"
                          >
                            Train Model
                          </Link>
                        ) : null}
                      </div>
                    ) : null}

                    {/* Clean Mode Switcher: Manual Marks vs Response Sheet */}
                    <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-[#F5F7FB] p-1 dark:border-slate-700 dark:bg-[#0B1221]">
                      <button
                        type="button"
                        onClick={() => setInputMode("manual")}
                        className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer ${
                          inputMode === "manual"
                            ? "bg-white text-[#101B33] shadow-2xs dark:bg-[#16233F] dark:text-white"
                            : "text-[#5A677D] hover:text-[#101B33] dark:text-slate-400"
                        }`}
                      >
                        <Sliders className="h-3.5 w-3.5" />
                        <span>Enter Marks Manually</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setInputMode("response_sheet")}
                        className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer ${
                          inputMode === "response_sheet"
                            ? "bg-white text-[#101B33] shadow-2xs dark:bg-[#16233F] dark:text-white"
                            : "text-[#5A677D] hover:text-[#101B33] dark:text-slate-400"
                        }`}
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5" />
                        <span>Import Response Sheet</span>
                      </button>
                    </div>

                    {inputMode === "manual" ? (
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
                        onValidationChange={setHasInputErrors}
                      />
                    ) : (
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
                    )}

                    {/* Step 3A: Exam Shift / Paper Difficulty */}
                    <div className="mt-6 space-y-2.5 border-t border-slate-100 pt-5 dark:border-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-[#101B33] dark:text-white">
                            Hypothetical Paper Difficulty Scenario
                          </span>
                          <TooltipInfo
                            term="Hypothetical Difficulty Calibration"
                            explanation="Simulates how tough vs high-scoring question papers scale scores via equipercentile normalization. These synthetic difficulty bands are distinct from official exam board shift releases."
                          />
                        </div>
                        <span className="text-[11px] font-medium text-[#5A677D] dark:text-slate-400">
                          {blueprint.shifts.length} scenarios (not official shift dates)
                        </span>
                      </div>

                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {blueprint.shifts.map((shift) => {
                          const active = shift.id === shiftId;
                          const tone = getShiftDifficultyTone(shift.difficulty_index);
                          return (
                            <button
                              key={shift.id}
                              type="button"
                              onClick={() => setShiftId(shift.id)}
                              className={`rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                                active
                                  ? "border-[#3478F6] bg-[#3478F6]/6 ring-1 ring-[#3478F6]/30 dark:border-[#4F8BFF] dark:bg-[#3478F6]/15"
                                  : "border-slate-200 bg-[#F5F7FB]/70 hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-[#0B1221] dark:hover:border-slate-700"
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
                                {active ? <Check className="h-4 w-4 text-[#3478F6]" /> : null}
                              </div>
                              <div className="mt-1.5 text-xs font-bold text-[#101B33] dark:text-white">
                                {shift.label}
                              </div>
                              <div className="mt-0.5 text-[11px] text-[#5A677D] dark:text-slate-400">
                                {tone.hint}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Step 3B: Reservation Category */}
                    <div className="mt-5 space-y-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-[#101B33] dark:text-white">
                          Reservation Category
                        </span>
                        <TooltipInfo
                          term="Category Cutoff Percentile"
                          explanation="Displays estimated rank within your reservation category and compares your standing against reference historical qualifying percentiles."
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {blueprint.categories.map((cat) => {
                          const active = cat.id === categoryId;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setCategoryId(cat.id)}
                              className={`rounded-2xl border px-3.5 py-2.5 text-left text-xs font-medium transition-all cursor-pointer ${
                                active
                                  ? "border-[#101B33] bg-[#101B33] text-white shadow-xs dark:border-[#3478F6] dark:bg-[#3478F6]"
                                  : "border-slate-200 bg-[#F5F7FB]/70 text-[#202B3C] hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-[#0B1221] dark:text-slate-200 dark:hover:border-slate-700"
                              }`}
                            >
                              <div className="font-bold">{cat.label}</div>
                              <div className={active ? "text-slate-300" : "text-[#5A677D] dark:text-slate-400"}>
                                Cutoff ~{cat.cutoff_percentile}%ile
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={predicting || !modelReady || hasInputErrors}
                      onClick={() =>
                        void runPrediction(blueprint.exam_id, scores, shiftId, categoryId)
                      }
                      className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#3478F6] px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#2563EB] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                    >
                      {predicting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Calculating Rank Interval...
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-4 w-4" />
                          {liveMode ? "Recalculate My Rank" : "Predict My Rank"}
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* RIGHT COLUMN: Sticky Premium Result Dashboard */}
                <div className="min-w-0 lg:sticky lg:top-20 lg:col-span-6">
                  {result ? (
                    <PredictionResultCard
                      result={result}
                      blueprint={blueprint}
                      currentScores={scores}
                      isUpdating={predicting}
                      subjectIndexMap={subjectIndexMap}
                      onSimulateBoost={(delta) =>
                        setScores((prev) => adjustSubjectScoresByDelta(blueprint, prev, delta))
                      }
                      onSelectShift={(sid) => setShiftId(sid)}
                    />
                  ) : (
                    <div className="flex min-h-[440px] flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-[#111C33]">
                      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#101B33] text-white dark:bg-[#3478F6]">
                        {predicting ? (
                          <Loader2 className="h-7 w-7 animate-spin" />
                        ) : (
                          <Layers className="h-7 w-7" />
                        )}
                      </div>
                      <h3 className="mt-4 font-display text-lg font-extrabold text-[#101B33] dark:text-white">
                        {predicting
                          ? "Computing quantile rank distribution..."
                          : "Your Prediction Dashboard Appears Here"}
                      </h3>
                      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[#5A677D] dark:text-slate-400">
                        Adjust your subject scores or import your response sheet to generate Best-Case,
                        Expected, and Conservative rank estimates alongside distribution charts.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Countdown & Local Prediction History */}
              <CountdownAndHistoryBar
                examId={blueprint.exam_id}
                shortName={blueprint.short_name}
                academicYear={blueprint.academic_year}
                history={history}
                onRestoreHistory={handleRestoreHistory}
                onClearHistory={() => {
                  clearPredictionHistory();
                  setHistory([]);
                }}
              />
            </div>
          ) : null}
        </section>

        {/* OFFICIAL COLLEGE PREDICTOR SPOTLIGHT */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-[#111C33]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#3478F6] dark:text-[#4F8BFF]">
                <Building2 className="h-3.5 w-3.5" />
                Official Admission Cutoffs &amp; Counselling Tools
              </div>
              <h2 className="mt-1 font-display text-xl font-extrabold text-[#101B33] dark:text-white">
                Already Have a Rank? Predict Your Colleges
              </h2>
              <p className="mt-1 text-xs text-[#5A677D] dark:text-slate-400">
                Compare Safe, Moderate, and Ambitious institutions with JoSAA, CSAB &amp; MCC historical cutoffs and build your choice list.
              </p>
            </div>
            <Link
              href="/college-predictor"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#101B33] px-4 py-2 text-xs font-bold text-white hover:bg-[#1e3159] dark:bg-[#3478F6]"
            >
              Open College Predictor Hub <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              {
                href: "/jee-main-college-predictor",
                title: "JEE Main College Predictor",
                desc: "NITs, IIITs & GFTIs via JoSAA + CSAB Special cutoffs, Home State quotas, and CRL vs Category rank handling.",
              },
              {
                href: "/jee-advanced-college-predictor",
                title: "JEE Advanced IIT Predictor",
                desc: "All participating IITs across JoSAA All-India (AI) opening/closing ranks and Female-only pools.",
              },
              {
                href: "/neet-college-predictor",
                title: "NEET UG Medical Predictor",
                desc: "AIIMS, JIPMER, 15% AIQ, Central Universities, Deemed Universities & Dental colleges via MCC cutoffs.",
              },
            ].map((card) => (
              <Link
                key={card.href}
                href={card.href}
                className="group rounded-xl border border-slate-200 bg-[#F5F7FB] p-4 transition hover:border-[#3478F6] dark:border-slate-800 dark:bg-[#0B1221]"
              >
                <div className="flex items-center justify-between gap-2 text-sm font-bold text-[#101B33] group-hover:text-[#3478F6] dark:text-white">
                  <span>{card.title}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-[#3478F6]" />
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#5A677D] dark:text-slate-400">
                  {card.desc}
                </p>
              </Link>
            ))}
          </div>
        </section>

        {/* HOW IT WORKS, TRENDS, WHY US, METHODOLOGY, FAQ */}
        {!hideGuideAndFaq ? (
          <ExamGuideAndFaq
            exams={exams}
            activeBlueprint={blueprint}
            onSimulateBenchmark={handleSimulateBenchmark}
          />
        ) : null}
      </div>

      <FloatingHelpAssistant activeBlueprint={blueprint} />
    </>
  );
}
