"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  Edit3,
  FileText,
  Flag,
  Layers,
  Lock,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import { MathText, QuestionDataVisual } from "@/components/test-studio/MathText";
import {
  assembleTestPaper,
  bootstrapDemoPaper,
  fetchCurrentStudent,
  fetchExamSyllabus,
  fetchStudioExams,
  fetchTestPaper,
  formatExamDisplayName,
  getPdfDownloadUrl,
  regenerateTestQuestion,
  renameTestPaper,
  reportQuestionDefect,
  requestPdfExportJob,
  trackPrivacyEvent,
  type StudentSessionData,
} from "@/lib/testStudioApi";
import type {
  AssembledTestPaper,
  ExamSyllabusTree,
  StudioExamSummary,
} from "@/lib/testStudioTypes";

const TEST_TYPE_OPTIONS = [
  { value: "chapter_wise", label: "Chapter-wise Test" },
  { value: "topic_wise", label: "Topic-wise Test" },
  { value: "subject_wise", label: "Subject-wise Test" },
  { value: "full_mock", label: "Full Syllabus Mock Test" },
  { value: "custom_practice", label: "Custom Practice Test" },
  { value: "pyq_pattern", label: "Previous Year Pattern Practice" },
  { value: "revision", label: "Revision Test" },
  { value: "weak_chapter", label: "Weak Chapter Practice Test" },
  { value: "mixed_subject", label: "Mixed Subject Test" },
  { value: "daily_practice", label: "Daily Practice Test" },
];

const QUESTION_TYPE_OPTIONS = [
  { value: "single_mcq", label: "Single-Correct MCQ" },
  { value: "multiple_mcq", label: "Multiple-Correct MCQ" },
  { value: "numerical", label: "Numerical Value" },
  { value: "tita", label: "Type-In-The-Answer" },
  { value: "assertion_reason", label: "Assertion & Reason" },
  { value: "statement_based", label: "Statement-Based" },
  { value: "match_following", label: "Match the Following" },
  { value: "passage_comprehension", label: "Passage Comprehension" },
];

export function TestStudioWorkbench({
  initialExamCode = "jee_main",
  showFreeDemoBanner = true,
  lockInitialExam = false,
}: {
  initialExamCode?: string;
  showFreeDemoBanner?: boolean;
  lockInitialExam?: boolean;
}) {
  const [exams, setExams] = useState<StudioExamSummary[]>([]);
  const [selectedExamCode, setSelectedExamCode] = useState<string>(initialExamCode);
  const [session, setSession] = useState<StudentSessionData | null>(null);
  const [syllabus, setSyllabus] = useState<ExamSyllabusTree | null>(null);
  const [loadingExams, setLoadingExams] = useState(true);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [mode, setMode] = useState<"custom_practice" | "official_pattern">("custom_practice");
  const [testType, setTestType] = useState("custom_practice");
  const [title, setTitle] = useState("");
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [selectedChapters, setSelectedChapters] = useState<string[]>([]);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [questionCount, setQuestionCount] = useState<number>(20);
  const [questionTypes, setQuestionTypes] = useState<string[]>(["single_mcq", "numerical"]);
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard" | "mixed" | "custom">("mixed");
  const [easyPct, setEasyPct] = useState<number>(30);
  const [mediumPct, setMediumPct] = useState<number>(50);
  const [hardPct, setHardPct] = useState<number>(20);
  const [durationMinutes, setDurationMinutes] = useState<number>(45);
  const [marksPerQuestion, setMarksPerQuestion] = useState<number>(4);
  const [negativeMarks, setNegativeMarks] = useState<number>(1);
  const [language, setLanguage] = useState<string>("en");
  const [allowPartial, setAllowPartial] = useState<boolean>(true);
  const [allowAiFallback, setAllowAiFallback] = useState<boolean>(false);

  const [assembling, setAssembling] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [paper, setPaper] = useState<AssembledTestPaper | null>(null);
  const [paperSet, setPaperSet] = useState<"A" | "B" | "C" | "D">("A");
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [actionBusyId, setActionBusyId] = useState<number | null>(null);

  const [pdfDocType, setPdfDocType] = useState<"question_paper" | "answer_key" | "detailed_solutions" | "combined">("question_paper");
  const [pdfLayout, setPdfLayout] = useState<"single" | "two_column">("single");
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfStatusMsg, setPdfStatusMsg] = useState<string | null>(null);

  const [reportingQuestionId, setReportingQuestionId] = useState<number | null>(null);
  const [reportReason, setReportReason] = useState("Incorrect answer or calculation");
  const [reportDetails, setReportDetails] = useState("");

  useEffect(() => {
    setSelectedExamCode(initialExamCode);
  }, [initialExamCode]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchStudioExams().catch(() => []),
      fetchCurrentStudent().catch(() => null),
    ]).then(([list, me]) => {
      if (!active) return;
      setExams(list);
      setSession(me);
      if (
        !lockInitialExam &&
        me?.subscription?.active &&
        !me.subscription.is_legacy_all_exam &&
        me.subscription.subscribed_examination?.code &&
        initialExamCode === "jee_main"
      ) {
        setSelectedExamCode(me.subscription.subscribed_examination.code);
      }
      setLoadingExams(false);
    });
    return () => {
      active = false;
    };
  }, [initialExamCode, lockInitialExam]);

  useEffect(() => {
    let active = true;
    fetchExamSyllabus(selectedExamCode)
      .then((tree) => {
        if (!active) return;
        setSyllabus(tree);
        setSelectedSubjects(tree.subjects.slice(0, 1).map((s) => s.code));
        setSelectedChapters([]);
        setSelectedTopics([]);
      })
      .catch(() => {
        if (active) setSyllabus(null);
      });
    return () => {
      active = false;
    };
  }, [selectedExamCode]);

  const currentExam = useMemo(
    () => exams.find((e) => e.code === selectedExamCode) ?? null,
    [exams, selectedExamCode]
  );

  const isSubscribed = Boolean(session?.subscription?.active);
  const subExamCode = session?.subscription?.subscribed_examination?.code ?? null;
  const subExamName = session?.subscription?.subscribed_examination?.name ?? null;
  const isLegacyAllExam = Boolean(session?.subscription?.is_legacy_all_exam);
  const isSelectedExamLocked = Boolean(
    isSubscribed && !isLegacyAllExam && subExamCode && subExamCode !== selectedExamCode
  );
  const dailyUsage = session?.daily_usage ?? paper?.daily_usage ?? null;

  const diffSum = easyPct + mediumPct + hardPct;
  const activePattern = currentExam?.latest_verified_pattern ?? currentExam?.latest_unverified_pattern ?? null;

  function toggleItem(list: string[], value: string, setter: (v: string[]) => void) {
    setter(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);
  }

  async function handleDemoLaunch() {
    setErrorMessage(null);
    setAssembling(true);
    try {
      void trackPrivacyEvent("demo_started", selectedExamCode);
      const demo = await bootstrapDemoPaper({
        examCode: selectedExamCode,
        subjectCode: selectedSubjects.length === 1 ? selectedSubjects[0] : "all",
        chapterCode: selectedChapters.length === 1 ? selectedChapters[0] : "all",
        difficulty,
        testType,
      });
      setPaper(demo);
      setTitleDraft(demo.title);
      setPaperSet("A");
      setStep(3);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not load free demonstration paper.");
    } finally {
      setAssembling(false);
    }
  }

  async function handleAssemble() {
    setErrorMessage(null);
    if (difficulty === "custom" && diffSum !== 100) {
      setErrorMessage(`Custom difficulty distribution must equal 100% (currently ${diffSum}%).`);
      return;
    }
    setAssembling(true);
    try {
      const computedTitle =
        title.trim() ||
        `${currentExam?.short_name || formatExamDisplayName(selectedExamCode)} ${
          TEST_TYPE_OPTIONS.find((t) => t.value === testType)?.label || "Practice Test"
        }`;
      const assembled = await assembleTestPaper({
        examination_code: selectedExamCode,
        exam_year: activePattern?.exam_year || 2027,
        title: computedTitle,
        test_type: testType,
        mode,
        subject_codes: selectedSubjects,
        chapter_codes: selectedChapters,
        topic_codes: selectedTopics,
        question_count: questionCount,
        question_types: questionTypes.length ? questionTypes : ["single_mcq"],
        difficulty,
        difficulty_distribution:
          difficulty === "custom"
            ? { easy_pct: easyPct, medium_pct: mediumPct, hard_pct: hardPct }
            : undefined,
        duration_minutes: mode === "official_pattern" && activePattern ? activePattern.duration_minutes : durationMinutes,
        marks_per_question: marksPerQuestion,
        negative_marks: negativeMarks,
        language,
        allow_partial: allowPartial,
        allow_ai_fallback: allowAiFallback,
        shuffle_seed: Math.floor(Math.random() * 10000) + 1,
      });
      setPaper(assembled);
      if (assembled.daily_usage) {
        setSession((prev) =>
          prev ? { ...prev, daily_usage: assembled.daily_usage ?? prev.daily_usage } : prev
        );
      }
      setTitleDraft(assembled.title);
      setPaperSet("A");
      setStep(3);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to assemble test paper.");
    } finally {
      setAssembling(false);
    }
  }

  async function handleSetChange(nextSet: "A" | "B" | "C" | "D") {
    if (!paper) return;
    setPaperSet(nextSet);
    try {
      const updated = await fetchTestPaper(paper.public_uid, nextSet);
      setPaper(updated);
    } catch {
      // ignore transient errors cleanly
    }
  }

  async function handleSaveRename() {
    if (!paper || titleDraft.trim().length < 3) return;
    try {
      const updated = await renameTestPaper(paper.public_uid, titleDraft.trim());
      setPaper(updated);
      setEditingTitle(false);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not rename test paper.");
    }
  }

  async function handleReplaceQuestion(testQuestionId: number) {
    if (!paper) return;
    setActionBusyId(testQuestionId);
    setErrorMessage(null);
    try {
      const updated = await regenerateTestQuestion(paper.public_uid, testQuestionId);
      setPaper(updated);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "No alternative validated question found for swap.");
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleDownloadPdf() {
    if (!paper) return;
    setPdfLoading(true);
    setPdfStatusMsg(null);
    setErrorMessage(null);
    try {
      const job = await requestPdfExportJob(paper.public_uid, {
        doc_type: pdfDocType,
        paper_set: paperSet,
        layout: pdfLayout,
      });
      if (job.status === "failed") {
        setErrorMessage(job.error || "PDF generation failed.");
      } else {
        setPdfStatusMsg(`Ready: ${pdfDocType.replace("_", " ")} (Set ${paperSet})`);
        const url = getPdfDownloadUrl(job.signed_url);
        window.open(url, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to prepare PDF export.");
    } finally {
      setPdfLoading(false);
    }
  }

  async function handleReportSubmit() {
    if (!reportingQuestionId || !paper) return;
    try {
      await reportQuestionDefect(reportingQuestionId, {
        test_paper_id: paper.id,
        reason: reportReason,
        details: reportDetails,
      });
      setReportingQuestionId(null);
      setReportDetails("");
      setPdfStatusMsg("Question defect report logged for reviewer inspection.");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not submit defect report.");
    }
  }

  const visibleChapters = useMemo(() => {
    if (!syllabus) return [];
    return syllabus.subjects
      .filter((s) => selectedSubjects.length === 0 || selectedSubjects.includes(s.code))
      .flatMap((s) => s.chapters.map((c) => ({ ...c, subjectName: s.name })));
  }, [syllabus, selectedSubjects]);

  return (
    <div className="space-y-6">
      {showFreeDemoBanner && (
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#3478F6]/25 bg-gradient-to-r from-[#101B33] to-[#1A2B4C] p-5 text-white shadow-sm sm:flex-row sm:items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-blue-200">
              <Sparkles className="h-3.5 w-3.5" /> Free Visitor Demo + Single ₹49/mo Pro Plan
            </div>
            <h2 className="mt-1.5 text-lg font-bold">
              Your Exam. Your AI Preparation. Just ₹49/month.
            </h2>
            <p className="mt-0.5 text-xs text-slate-300">
              Try a real 5-question demonstration paper free without registration, or choose your competitive exam to generate up to 5 personalized mock tests daily.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleDemoLaunch}
              disabled={assembling}
              className="inline-flex items-center gap-2 rounded-xl bg-[#3478F6] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-500 disabled:opacity-60"
            >
              <Play className="h-4 w-4" />
              {assembling ? "Loading Demo..." : "Try Free Demo Paper"}
            </button>
            <Link
              href={`/test-generator/pricing?exam=${encodeURIComponent(selectedExamCode)}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
            >
              Subscribe This Exam — ₹49/mo <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}

      {/* Active Subscriber Daily IST Allowance Bar */}
      {isSubscribed && dailyUsage && (
        <div
          className={`space-y-2 rounded-2xl border px-4 py-3 text-xs ${
            dailyUsage.remaining_tests === 0
              ? "border-amber-200 bg-amber-50/70 dark:border-amber-900/40 dark:bg-amber-950/25"
              : "border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/40 dark:bg-emerald-950/25"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-semibold text-[#101B33] dark:text-white">
              <CheckCircle2
                className={`h-4 w-4 ${dailyUsage.remaining_tests === 0 ? "text-amber-600" : "text-[#16A36A]"}`}
              />
              <span>
                {isLegacyAllExam
                  ? "Legacy All-Exam Access"
                  : `${subExamName || "Subscribed Exam"} Active Subscription`}
                :{" "}
                <strong>
                  {dailyUsage.completed_tests}/{dailyUsage.daily_limit} tests generated today
                  {dailyUsage.remaining_tests === 0 ? " — daily limit reached" : ""}
                </strong>{" "}
                ({dailyUsage.remaining_tests} remaining · {dailyUsage.reset_label})
              </span>
            </div>
            <Link href="/test-studio/dashboard" className="font-bold text-[#3478F6] hover:underline">
              Manage Subscription &amp; Exam Switch
            </Link>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/80 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all ${
                dailyUsage.remaining_tests === 0 ? "bg-amber-500" : "bg-[#16A36A]"
              }`}
              style={{
                width: `${Math.min(
                  100,
                  Math.round((dailyUsage.completed_tests / Math.max(1, dailyUsage.daily_limit)) * 100)
                )}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Multi-step Builder Progress Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-[#111C33]">
        <div className="flex flex-wrap gap-2">
          {[
            { num: 1 as const, label: "1. Exam & Mode" },
            { num: 2 as const, label: "2. Syllabus & Difficulty" },
            { num: 3 as const, label: "3. Preview & A4 PDF Export" },
          ].map((item) => (
            <button
              key={item.num}
              type="button"
              onClick={() => {
                if (item.num === 3 && !paper) return;
                setStep(item.num);
              }}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                step === item.num
                  ? "bg-[#101B33] text-white dark:bg-[#3478F6]"
                  : item.num === 3 && !paper
                  ? "cursor-not-allowed text-slate-400 dark:text-slate-600"
                  : "bg-slate-100 text-[#202B3C] hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {currentExam && (
          <div className="flex items-center gap-2 text-xs">
            {currentExam.official_pattern_ready ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" /> Official Pattern Verified
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                <Lock className="h-3.5 w-3.5" /> 2027 Pattern Awaiting Admin Verification (Practice Mode Open)
              </span>
            )}
          </div>
        )}
      </div>

      {errorMessage && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {pdfStatusMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{pdfStatusMsg}</span>
        </div>
      )}

      {/* STEP 1 */}
      {step === 1 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111C33]">
          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Select Competitive Examination ({exams.length || 12} Supported)
              </label>
              <select
                value={selectedExamCode}
                onChange={(e) => setSelectedExamCode(e.target.value)}
                disabled={loadingExams}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-[#101B33] outline-none focus:border-[#3478F6] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {exams.length > 0 ? (
                  exams.map((ex) => {
                    const isActiveSubEx = isSubscribed && !isLegacyAllExam && subExamCode === ex.code;
                    const isOtherLockedEx = isSubscribed && !isLegacyAllExam && subExamCode && subExamCode !== ex.code;
                    return (
                      <option key={ex.code} value={ex.code}>
                        {ex.name} ({ex.conducting_body})
                        {isActiveSubEx ? " — Active Subscription" : isOtherLockedEx ? " (Locked — Schedule Change)" : ""}
                      </option>
                    );
                  })
                ) : (
                  <option value={selectedExamCode}>{formatExamDisplayName(selectedExamCode)}</option>
                )}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Test Type
              </label>
              <select
                value={testType}
                onChange={(e) => setTestType(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-[#101B33] outline-none focus:border-[#3478F6] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {TEST_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Generation Mode
              </label>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setMode("custom_practice")}
                  className={`rounded-xl border p-3 text-left transition ${
                    mode === "custom_practice"
                      ? "border-[#3478F6] bg-blue-50/70 dark:bg-blue-950/30"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <div className="text-sm font-semibold text-[#101B33] dark:text-white">Custom Practice Mode</div>
                  <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Flexible chapters & counts; clearly labelled non-official practice.
                  </div>
                </button>
                <button
                  type="button"
                  disabled={!currentExam?.official_pattern_ready}
                  onClick={() => setMode("official_pattern")}
                  className={`rounded-xl border p-3 text-left transition ${
                    mode === "official_pattern"
                      ? "border-[#16A36A] bg-emerald-50/70 dark:bg-emerald-950/30"
                      : !currentExam?.official_pattern_ready
                      ? "cursor-not-allowed border-slate-200 bg-slate-50 opacity-60 dark:border-slate-800 dark:bg-slate-900"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between text-sm font-semibold text-[#101B33] dark:text-white">
                    Official-Pattern Mode
                    {!currentExam?.official_pattern_ready && <Lock className="h-3.5 w-3.5 text-amber-600" />}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {currentExam?.official_pattern_ready
                      ? "Enforces verified official exam blueprint & marking rules."
                      : "Locked until Admin verifies official 2027 bulletin."}
                  </div>
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Paper Title (Optional)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Electrostatics & Current Electricity Drill"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#101B33] outline-none focus:border-[#3478F6] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          {activePattern && (
            <div className="mt-5 rounded-xl border border-slate-200 bg-[#F5F7FB] p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
              <span className="font-semibold text-[#101B33] dark:text-white">
                {activePattern.exam_year} Blueprint Snapshot ({activePattern.verification_status}):
              </span>{" "}
              {activePattern.total_questions} questions, {activePattern.duration_minutes} mins, max{" "}
              {activePattern.maximum_marks} marks ({activePattern.negative_marking_summary}).
            </div>
          )}

          {isSelectedExamLocked && (
            <div className="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
              <div className="flex items-start gap-2.5">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
                <div className="space-y-2.5">
                  <p className="font-semibold">
                    Your current subscription is for {subExamName}. To access this examination, schedule an examination change for your next billing period.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {subExamCode && (
                      <button
                        type="button"
                        onClick={() => setSelectedExamCode(subExamCode)}
                        className="rounded-lg bg-[#101B33] px-3 py-1.5 font-semibold text-white"
                      >
                        Switch Back to {subExamName}
                      </button>
                    )}
                    <Link
                      href="/test-studio/dashboard"
                      className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 font-semibold text-amber-900 dark:bg-slate-900 dark:text-amber-200"
                    >
                      View Current Subscription
                    </Link>
                    <Link
                      href="/test-studio/dashboard?tab=subscription"
                      className="rounded-lg bg-[#3478F6] px-3 py-1.5 font-semibold text-white"
                    >
                      Schedule Examination Change
                    </Link>
                    <Link
                      href="/"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-[#101B33] dark:bg-slate-900 dark:text-white"
                    >
                      Explore Free Rank Predictor
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#3478F6] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-600"
            >
              Continue to Syllabus & Distribution <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2 */}
      {step === 2 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111C33]">
          <div className="space-y-6">
            <div>
              <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Subjects ({syllabus?.subjects.length || 0})
              </label>
              <div className="flex flex-wrap gap-2">
                {syllabus?.subjects.map((sub) => {
                  const active = selectedSubjects.includes(sub.code);
                  return (
                    <button
                      key={sub.code}
                      type="button"
                      onClick={() => toggleItem(selectedSubjects, sub.code, setSelectedSubjects)}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                        active
                          ? "border-[#3478F6] bg-blue-50 text-[#101B33] dark:bg-blue-950/40 dark:text-white"
                          : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {sub.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {visibleChapters.length > 0 && (
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Chapters (Leave empty to include all selected subjects)
                </label>
                <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  {visibleChapters.map((ch) => {
                    const active = selectedChapters.includes(ch.code);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => toggleItem(selectedChapters, ch.code, setSelectedChapters)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                          active
                            ? "bg-[#101B33] text-white dark:bg-[#3478F6]"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {ch.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Question Count
                </label>
                <select
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  {[10, 20, 30, 50].map((n) => (
                    <option key={n} value={n}>
                      {n} Questions
                    </option>
                  ))}
                  {activePattern && (
                    <option value={activePattern.total_questions}>
                      Full-Length ({activePattern.total_questions} Questions)
                    </option>
                  )}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Difficulty Level
                </label>
                <select
                  value={difficulty}
                  onChange={(e) =>
                    setDifficulty(e.target.value as "easy" | "medium" | "hard" | "mixed" | "custom")
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="mixed">Mixed (30/50/20)</option>
                  <option value="easy">Easy Focus</option>
                  <option value="medium">Medium Focus</option>
                  <option value="hard">Hard Focus</option>
                  <option value="custom">Custom % Split</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Duration (Minutes)
                </label>
                <input
                  type="number"
                  min={5}
                  max={480}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value) || 45)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Language
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi (हिन्दी)</option>
                </select>
              </div>
            </div>

            {difficulty === "custom" && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold">
                  <span>Custom Difficulty Distribution</span>
                  <span className={diffSum === 100 ? "text-emerald-600" : "text-red-600"}>
                    Total: {diffSum}% {diffSum === 100 ? "(Valid)" : "(Must equal 100%)"}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] text-slate-500">Easy %</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={easyPct}
                      onChange={(e) => setEasyPct(Number(e.target.value) || 0)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Medium %</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={mediumPct}
                      onChange={(e) => setMediumPct(Number(e.target.value) || 0)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500">Hard %</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={hardPct}
                      onChange={(e) => setHardPct(Number(e.target.value) || 0)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                </div>
              </div>
            )}

            <div>
              <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Question Formats
              </label>
              <div className="flex flex-wrap gap-2">
                {QUESTION_TYPE_OPTIONS.map((qt) => {
                  const active = questionTypes.includes(qt.value);
                  return (
                    <button
                      key={qt.value}
                      type="button"
                      onClick={() => toggleItem(questionTypes, qt.value, setQuestionTypes)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                        active
                          ? "border-[#3478F6] bg-blue-50 text-[#101B33] dark:bg-blue-950/40 dark:text-white"
                          : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {qt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">Marks (+)</label>
                <input
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={20}
                  value={marksPerQuestion}
                  onChange={(e) => setMarksPerQuestion(Number(e.target.value) || 4)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">Negative Marks (-)</label>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  max={10}
                  value={negativeMarks}
                  onChange={(e) => setNegativeMarks(Number(e.target.value) || 0)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div className="flex flex-col justify-end gap-1.5 text-xs">
                <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={allowPartial}
                    onChange={(e) => setAllowPartial(e.target.checked)}
                  />
                  Allow clearly labelled partial assembly if bank has fewer verified questions
                </label>
                <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={allowAiFallback}
                    onChange={(e) => setAllowAiFallback(e.target.checked)}
                  />
                  Enable verified AI generation when bank is short
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleAssemble}
                disabled={assembling}
                className="inline-flex items-center gap-2 rounded-xl bg-[#16A36A] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-600 disabled:opacity-60"
              >
                <Layers className="h-4 w-4" />
                {assembling ? "Assembling Validated Paper..." : "Assemble Test Paper"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: PREVIEW, EDITOR & PDF EXPORTS */}
      {step === 3 && paper && (
        <div className="space-y-5">
          {/* Paper Header + Rename + Mode Notice */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111C33]">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="space-y-1">
                {editingTitle ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={titleDraft}
                      onChange={(e) => setTitleDraft(e.target.value)}
                      className="rounded-xl border border-slate-300 px-3 py-1.5 text-base font-bold text-[#101B33] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={handleSaveRename}
                      className="rounded-lg bg-[#16A36A] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTitle(false)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold dark:border-slate-700"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <h3 className="text-xl font-bold text-[#101B33] dark:text-white">{paper.title}</h3>
                    <button
                      type="button"
                      onClick={() => {
                        setTitleDraft(paper.title);
                        setEditingTitle(true);
                      }}
                      title="Rename test paper"
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-[#101B33] dark:hover:bg-slate-800"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                  </div>
                )}
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {paper.examination_name} · {paper.total_questions} Questions · Max {paper.maximum_marks} Marks ·{" "}
                  {paper.duration_minutes} mins · <span className="font-semibold text-[#3478F6]">{paper.mode_notice}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-500">Paper Set:</span>
                {(["A", "B", "C", "D"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => handleSetChange(s)}
                    className={`h-8 w-8 rounded-lg text-xs font-bold transition ${
                      paperSet === s
                        ? "bg-[#101B33] text-white dark:bg-[#3478F6]"
                        : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    }`}
                  >
                    {s}
                  </button>
                ))}
                <Link
                  href={`/test-studio/attempt/${paper.public_uid}`}
                  className="ml-2 inline-flex items-center gap-1.5 rounded-xl bg-[#16A36A] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-600"
                >
                  <Play className="h-3.5 w-3.5" /> Start Online Mock Test
                </Link>
              </div>
            </div>

            {/* PDF Export Bar */}
            <div className="mt-4 flex flex-col gap-3 rounded-xl border border-slate-200 bg-[#F5F7FB] p-3.5 dark:border-slate-800 dark:bg-slate-900/60 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <FileText className="h-4 w-4 text-[#3478F6]" />
                <select
                  value={pdfDocType}
                  onChange={(e) =>
                    setPdfDocType(
                      e.target.value as "question_paper" | "answer_key" | "detailed_solutions" | "combined"
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="question_paper">Student Question Paper (No Answers)</option>
                  <option value="answer_key">Answer Key Only</option>
                  <option value="detailed_solutions">Detailed Solutions Only</option>
                  <option value="combined">Combined Practice Document</option>
                </select>
                <select
                  value={pdfLayout}
                  onChange={(e) => setPdfLayout(e.target.value as "single" | "two_column")}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-medium dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="single">Single Column A4</option>
                  <option value="two_column">Two-Column Exam Layout</option>
                </select>
              </div>
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={pdfLoading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#101B33] px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 dark:bg-[#3478F6]"
              >
                <Download className="h-3.5 w-3.5" />
                {pdfLoading ? "Preparing Signed A4 PDF..." : `Download A4 PDF (Set ${paperSet})`}
              </button>
            </div>
          </div>

          {/* Questions List */}
          <div className="space-y-4">
            {paper.questions.map((q) => (
              <div
                key={q.test_question_id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#111C33]"
              >
                {q.group && (
                  <div className="mb-3 rounded-xl border border-blue-200/70 bg-blue-50/60 p-3.5 text-xs dark:border-blue-900/40 dark:bg-blue-950/30">
                    <div className="font-bold uppercase tracking-wide text-[#3478F6]">
                      {q.group.group_type}: {q.group.title}
                    </div>
                    <div className="mt-1 text-slate-700 dark:text-slate-200">
                      <MathText text={q.group.stimulus_text} />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-[#101B33] px-2.5 py-1 font-bold text-white dark:bg-[#3478F6]">
                      Q{q.question_number}
                    </span>
                    <span className="font-semibold text-slate-600 dark:text-slate-300">
                      {q.subject_name} · {q.chapter_name}
                    </span>
                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                      +{q.max_marks} / -{q.negative_marks}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={actionBusyId === q.test_question_id}
                      onClick={() => handleReplaceQuestion(q.test_question_id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                    >
                      <RefreshCw className="h-3 w-3" />
                      {actionBusyId === q.test_question_id ? "Swapping..." : "Swap Question"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportingQuestionId(q.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:text-slate-300"
                    >
                      <Flag className="h-3 w-3" /> Report
                    </button>
                  </div>
                </div>

                <div className="mt-3 text-sm leading-relaxed text-[#202B3C] dark:text-slate-100">
                  <MathText text={q.question_text} />
                </div>

                <QuestionDataVisual data={q.diagram_table_data} />

                {q.options.length > 0 ? (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {q.options.map((opt, idx) => (
                      <div
                        key={`${q.test_question_id}-${opt.option_key}-${idx}`}
                        className="flex items-start gap-2 rounded-xl border border-slate-200/80 bg-[#F5F7FB] px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900/60"
                      >
                        <span className="font-bold text-[#101B33] dark:text-blue-300">({opt.option_key})</span>
                        <MathText text={opt.option_text} className="text-slate-700 dark:text-slate-200" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-3 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-500 dark:border-slate-700">
                    Numerical / Type-In-The-Answer question (answer entered cleanly during online attempt or checked via Answer Key PDF).
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Defect report modal */}
      {reportingQuestionId !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-[#111C33]">
            <h4 className="text-base font-bold text-[#101B33] dark:text-white">Report Question Defect</h4>
            <p className="mt-1 text-xs text-slate-500">
              Confirmed defects automatically mark the question for review and restore a free replacement slot.
            </p>
            <div className="mt-3 space-y-3">
              <input
                type="text"
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                placeholder="Reason"
              />
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                placeholder="Describe the issue clearly (missing value, ambiguous phrasing, wrong unit)..."
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportingQuestionId(null)}
                className="rounded-xl border border-slate-300 px-3.5 py-1.5 text-xs font-semibold dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReportSubmit}
                className="rounded-xl bg-[#3478F6] px-4 py-1.5 text-xs font-semibold text-white"
              >
                Submit Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
