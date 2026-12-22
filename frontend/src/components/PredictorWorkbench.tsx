"use client";

import dynamic from "next/dynamic";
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
  Sliders,
  Sparkles,
} from "lucide-react";

import { AdSlot } from "@/components/AdSlot";
import { CountdownAndHistoryBar } from "@/components/CountdownAndHistoryBar";
import { DynamicSubjectInputs } from "@/components/DynamicSubjectInputs";
import { ExamGuideAndFaq } from "@/components/ExamGuideAndFaq";
import { FloatingHelpAssistant } from "@/components/FloatingHelpAssistant";
import { AICommandCenter } from "@/components/home/AICommandCenter";
import { ExamDiscoveryGrid } from "@/components/home/ExamDiscoveryGrid";
import { SingleExamPricingSection } from "@/components/home/SingleExamPricingSection";
import { TrustAndFaqSection } from "@/components/home/TrustAndFaqSection";
import { PredictionResultCard } from "@/components/PredictionResultCard";
import { RankTrendsAndCutoffs } from "@/components/RankTrendsAndCutoffs";
import { ResponseSheetImporter } from "@/components/ResponseSheetImporter";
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
} from "@/lib/blueprintUtils";
import {
  clearPredictionHistory,
  loadPredictionHistory,
  savePredictionToHistory,
  type PredictionHistoryItem,
} from "@/lib/historyStorage";
import { ADSENSE_SLOT_HOME } from "@/lib/site";
import {
  fetchCurrentStudent,
  fetchStudioExams,
  formatExamDisplayName,
  trackPrivacyEvent,
  type StudentSessionData,
} from "@/lib/testStudioApi";
import type { StudioExamSummary } from "@/lib/testStudioTypes";
import { getShiftDifficultyTone } from "@/lib/themeUtils";
import type {
  ExamBlueprintConfig,
  ExamDetailResponse,
  ExamSummary,
  PredictResponse,
  ResponseAnalysisSummary,
  ResponseSheetPredictionResponse,
} from "@/lib/types";

const FreeDemoModal = dynamic(
  () => import("@/components/home/FreeDemoModal").then((m) => m.FreeDemoModal),
  { ssr: false }
);

type InputMode = "manual" | "response_sheet";

interface PendingDeepLink {
  examId?: string;
  shiftId?: string;
  categoryId?: string;
  scores?: Record<string, number>;
}

interface PredictorWorkbenchProps {
  initialExams?: ExamSummary[];
  initialStudioExams?: StudioExamSummary[];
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
  initialStudioExams = [],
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
  const [studioExams, setStudioExams] = useState<StudioExamSummary[]>(initialStudioExams);
  const [studentSession, setStudentSession] = useState<StudentSessionData | null>(null);
  const [studioExamCode, setStudioExamCode] = useState<string>(initialSelectionId || "jee_main");
  const [demoModalOpen, setDemoModalOpen] = useState<boolean>(false);
  const [demoConfigSummary, setDemoConfigSummary] = useState<{
    subjectCode?: string;
    subjectName: string;
    chapterCode?: string;
    chapterName: string;
    difficulty: string;
    testType?: string;
    testTypeLabel: string;
  }>({
    subjectCode: "all",
    subjectName: "All Subjects",
    chapterCode: "all",
    chapterName: "Mixed Syllabus Chapters",
    difficulty: "mixed",
    testType: "custom_practice",
    testTypeLabel: "Personalized Practice",
  });
  const [heroCtaOutOfView, setHeroCtaOutOfView] = useState<boolean>(false);
  const [stickyDismissed, setStickyDismissed] = useState<boolean>(false);
  const [selectedExamId, setSelectedExamId] = useState<string>(initialSelectionId);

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
  const heroPrimaryCtaRef = useRef<HTMLButtonElement | null>(null);
  const commandCenterRef = useRef<HTMLDivElement | null>(null);
  const pricingObserverRef = useRef<HTMLDivElement | null>(null);
  const pricingTrackedRef = useRef<boolean>(false);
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
        } else if (!silent) {
          setSelectedExamId("");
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

  // Flagship homepage hydration: live Test Studio exams, student session personalization, funnel tracking, sticky CTA observer
  useEffect(() => {
    if (isFocusedPage) return;
    let active = true;
    void trackPrivacyEvent("homepage_viewed");

    Promise.all([
      fetchStudioExams().catch(() => []),
      fetchCurrentStudent().catch(() => null),
    ]).then(([stList, me]) => {
      if (!active) return;
      if (stList.length > 0) setStudioExams(stList);
      setStudentSession(me);
      if (
        me?.authenticated &&
        me.subscription?.active &&
        !me.subscription.is_legacy_all_exam &&
        me.subscription.subscribed_examination?.code
      ) {
        const subCode = me.subscription.subscribed_examination.code;
        setStudioExamCode(subCode);
        setSelectedExamId(subCode);
      }
    });

    const ctaEl = heroPrimaryCtaRef.current;
    let ctaObserver: IntersectionObserver | null = null;
    if (ctaEl && typeof IntersectionObserver !== "undefined") {
      ctaObserver = new IntersectionObserver(
        ([entry]) => {
          setHeroCtaOutOfView(!entry.isIntersecting);
        },
        { threshold: 0.1 }
      );
      ctaObserver.observe(ctaEl);
    }

    const pricingEl = pricingObserverRef.current;
    let pricingObserver: IntersectionObserver | null = null;
    if (pricingEl && typeof IntersectionObserver !== "undefined") {
      pricingObserver = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting && !pricingTrackedRef.current) {
            pricingTrackedRef.current = true;
            void trackPrivacyEvent("pricing_viewed", studioExamCode);
          }
        },
        { threshold: 0.2 }
      );
      pricingObserver.observe(pricingEl);
    }

    return () => {
      active = false;
      ctaObserver?.disconnect();
      pricingObserver?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFocusedPage]);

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
    setStudioExamCode((prev) => (prev === selectedExamId ? prev : selectedExamId));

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

    // Wait for a short pause in typing before starting server-side inference.
    const delayMs = result && result.exam_id === blueprint.exam_id ? 400 : 250;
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

  const handleOpenDemoForExam = useCallback(
    (
      examCode: string,
      summary?: {
        subjectCode?: string;
        subjectName: string;
        chapterCode?: string;
        chapterName: string;
        difficulty: string;
        testType?: string;
        testTypeLabel: string;
      }
    ) => {
      setStudioExamCode(examCode);
      setSelectedExamId(examCode);
      if (summary) {
        setDemoConfigSummary(summary);
      } else {
        setDemoConfigSummary({
          subjectCode: "all",
          subjectName: "All Subjects",
          chapterCode: "all",
          chapterName: "Mixed Syllabus Chapters",
          difficulty: "mixed",
          testType: "custom_practice",
          testTypeLabel: "Personalized Practice",
        });
      }
      setDemoModalOpen(true);
    },
    []
  );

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
            {/* 1. CENTERED AI TEST STUDIO + GENERATOR CARD */}
            <div ref={commandCenterRef} className="space-y-4">
              <AICommandCenter
                studioExams={studioExams}
                selectedExamCode={studioExamCode}
                onChangeExamCode={(code) => {
                  setStudioExamCode(code);
                  if (exams.some((e) => e.exam_id === code)) {
                    setSelectedExamId(code);
                  }
                }}
                studentSession={studentSession}
                onLaunchFreeDemo={handleOpenDemoForExam}
                onExploreRankPredictors={scrollToCalculator}
                primaryCtaRef={heroPrimaryCtaRef}
              />

              {/* 2. COMPACT SECONDARY PREDICTOR SHORTCUT CARDS */}
              <div
                aria-label="Free Rank and College Predictors"
                className="no-print mx-auto grid w-full max-w-[960px] gap-4 sm:grid-cols-2"
              >
                <button
                  type="button"
                  onClick={scrollToCalculator}
                  className="group flex min-h-[88px] w-full items-start justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 text-left shadow-xs transition hover:border-[#6366F1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1] dark:border-[#314056] dark:bg-[#182233] dark:hover:border-[#6366F1] sm:p-5 cursor-pointer"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F4F6FA] text-[#6366F1] dark:bg-[#111827] dark:text-[#A5B4FC]">
                      <Sliders className="h-4.5 w-4.5" />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#111827] group-hover:text-[#6366F1] dark:text-[#F8FAFC] sm:text-base">
                          Rank Predictor
                        </span>
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-[#16A36A] dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-[#22C55E]">
                          Free
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#64748B] dark:text-[#A7B2C8]">
                        Estimate your expected rank based on your marks.
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-[#64748B] transition-transform group-hover:translate-x-0.5 group-hover:text-[#6366F1] dark:text-[#A7B2C8]" />
                </button>

                <Link
                  href="/college-predictor"
                  className="group flex min-h-[88px] w-full items-start justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 text-left shadow-xs transition hover:border-[#6366F1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1] dark:border-[#314056] dark:bg-[#182233] dark:hover:border-[#6366F1] sm:p-5"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F4F6FA] text-[#6366F1] dark:bg-[#111827] dark:text-[#A5B4FC]">
                      <Building2 className="h-4.5 w-4.5" />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#111827] group-hover:text-[#6366F1] dark:text-[#F8FAFC] sm:text-base">
                          College Predictor
                        </span>
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-[#16A36A] dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-[#22C55E]">
                          Free
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#64748B] dark:text-[#A7B2C8]">
                        Find likely colleges based on your rank.
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-[#64748B] transition-transform group-hover:translate-x-0.5 group-hover:text-[#6366F1] dark:text-[#A7B2C8]" />
                </Link>
              </div>
            </div>

            {/* 3. EXISTING RELEVANT EXAM NAVIGATION */}
            <ExamDiscoveryGrid
              studioExams={studioExams}
              selectedExamCode={studioExamCode}
              studentSession={studentSession}
              onSelectExamInStudio={(code) => {
                setStudioExamCode(code);
                if (exams.some((e) => e.exam_id === code)) {
                  setSelectedExamId(code);
                }
                commandCenterRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              onTryFreeExamDemo={(code) => handleOpenDemoForExam(code)}
            />
          </>
        ) : null}

        {/* INTERACTIVE CALCULATOR & RESULT WORKBENCH */}
        <div id="rank-predictors" className="scroll-mt-20">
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
                Loading {formatExamDisplayName(selectedExamId)} blueprint &amp; historical curves...
              </div>
            </div>
          ) : blueprint ? (
            <div className="space-y-5">
              <div className="grid items-start gap-6 lg:grid-cols-12">
                {/* LEFT COLUMN: Structured Predictor Form */}
                <div className="no-print min-w-0 space-y-6 lg:col-span-6">
                  <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-6">
                    {/* Homepage Rank Predictor Switcher when not locked to an exam route */}
                    {!isFocusedPage && exams.length > 1 ? (
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 dark:border-[#293147] dark:bg-[#080B16]">
                        <label
                          htmlFor="calculator-exam-switch"
                          className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
                        >
                          Switch Free Rank Predictor
                        </label>
                        <select
                          id="calculator-exam-switch"
                          disabled={loadingExams}
                          value={selectedExamId}
                          onChange={(e) => setSelectedExamId(e.target.value)}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#293147] dark:bg-[#171D30] dark:text-white"
                        >
                          {exams.map((ex) => (
                            <option key={ex.exam_id} value={ex.exam_id}>
                              {ex.short_name} — {ex.display_name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}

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
                          ? "Computing statistical rank distribution..."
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
        </div>

        {/* OFFICIAL COLLEGE PREDICTOR SPOTLIGHT */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 dark:border-[#314056] dark:bg-[#182233]">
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

        {/* HOW IT WORKS, TRENDS, PRICING, TRUST & FAQ */}
        {!isFocusedPage ? (
          <>
            <RankTrendsAndCutoffs
              exams={exams}
              activeBlueprint={blueprint}
              onSimulateBenchmark={handleSimulateBenchmark}
            />

            <AdSlot slot={ADSENSE_SLOT_HOME} format="horizontal" />

            <div ref={pricingObserverRef}>
              <SingleExamPricingSection
                selectedExamCode={studioExamCode}
                onLaunchDemo={() => handleOpenDemoForExam(studioExamCode)}
              />
            </div>

            <TrustAndFaqSection
              selectedExamCode={studioExamCode}
              onLaunchDemo={() => handleOpenDemoForExam(studioExamCode)}
              showStickyMobileCta={heroCtaOutOfView && !stickyDismissed && !demoModalOpen}
              onDismissStickyMobileCta={() => setStickyDismissed(true)}
            />
          </>
        ) : !hideGuideAndFaq ? (
          <ExamGuideAndFaq
            exams={exams}
            activeBlueprint={blueprint}
            onSimulateBenchmark={handleSimulateBenchmark}
          />
        ) : null}
      </div>

      <FreeDemoModal
        open={demoModalOpen}
        examCode={studioExamCode}
        configSummary={demoConfigSummary}
        onClose={() => setDemoModalOpen(false)}
      />

      <FloatingHelpAssistant
        activeBlueprint={blueprint}
        stickyCtaVisible={heroCtaOutOfView && !stickyDismissed && !demoModalOpen}
      />
    </>
  );
}
