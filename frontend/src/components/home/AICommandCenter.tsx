"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Cpu,
  Layers,
  Loader2,
  Lock,
  Play,
  ShieldCheck,
  Sliders,
  Sparkles,
  Wand2,
} from "lucide-react";

import {
  interpretNaturalLanguageTestRequest,
  SUGGESTED_NL_PROMPTS,
  type BuilderDifficulty,
  type BuilderTestType,
  type InterpretedTestConfig,
} from "@/lib/nlTestParser";
import {
  fetchExamSyllabus,
  formatExamDisplayName,
  trackPrivacyEvent,
  type StudentSessionData,
} from "@/lib/testStudioApi";
import type { ExamSyllabusTree, StudioExamSummary } from "@/lib/testStudioTypes";

const POPULAR_EXAM_SHORTCUTS = [
  { code: "jee_main", label: "JEE Main" },
  { code: "jee_adv", label: "JEE Advanced" },
  { code: "neet_ug", label: "NEET UG" },
  { code: "gate_cs", label: "GATE CS" },
  { code: "cat", label: "CAT" },
  { code: "upsc_prelims", label: "UPSC" },
];

const TEST_MODE_OPTIONS: Array<{ value: BuilderTestType; label: string }> = [
  { value: "chapter_wise", label: "Chapter-wise" },
  { value: "topic_wise", label: "Topic-wise" },
  { value: "subject_wise", label: "Subject-wise" },
  { value: "full_mock", label: "Full-length mock" },
  { value: "custom_practice", label: "Personalized practice" },
];

const DIFFICULTY_OPTIONS: Array<{ value: BuilderDifficulty; label: string }> = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
  { value: "mixed", label: "Mixed" },
];

const WORKFLOW_STAGES = [
  { id: 1, label: "Select Exam" },
  { id: 2, label: "Build Test" },
  { id: 3, label: "Validate Questions" },
  { id: 4, label: "Practice" },
  { id: 5, label: "Analyze" },
];

interface AICommandCenterProps {
  studioExams: StudioExamSummary[];
  selectedExamCode: string;
  onChangeExamCode: (code: string) => void;
  studentSession: StudentSessionData | null;
  onLaunchFreeDemo: (
    examCode: string,
    configSummary: {
      subjectCode: string;
      subjectName: string;
      chapterCode: string;
      chapterName: string;
      difficulty: string;
      testType: string;
      testTypeLabel: string;
    }
  ) => void;
  onExploreRankPredictors: () => void;
  primaryCtaRef?: RefObject<HTMLButtonElement | null>;
}

export function AICommandCenter({
  studioExams,
  selectedExamCode,
  onChangeExamCode,
  studentSession,
  onLaunchFreeDemo,
  onExploreRankPredictors,
  primaryCtaRef,
}: AICommandCenterProps) {
  const [syllabus, setSyllabus] = useState<ExamSyllabusTree | null>(null);
  const [loadingSyllabus, setLoadingSyllabus] = useState(false);

  const [subjectCode, setSubjectCode] = useState<string>("all");
  const [chapterCode, setChapterCode] = useState<string>("all");
  const [testType, setTestType] = useState<BuilderTestType>("chapter_wise");
  const [difficulty, setDifficulty] = useState<BuilderDifficulty>("mixed");

  const [nlInput, setNlInput] = useState<string>("");
  const [interpreted, setInterpreted] = useState<InterpretedTestConfig | null>(null);
  const [workflowStage, setWorkflowStage] = useState<number>(3);

  const [restoredVisitorExam, setRestoredVisitorExam] = useState<string | null>(null);
  const syllabusCacheRef = useRef<Record<string, ExamSyllabusTree>>({});
  const pendingNlPromptRef = useRef<string | null>(null);
  const syllabusReqSeqRef = useRef<number>(0);

  // Restore last chosen exam safely for returning anonymous visitors
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.localStorage.getItem("erp_last_command_exam");
      if (saved && studioExams.some((e) => e.code === saved)) {
        setRestoredVisitorExam(saved);
      }
    } catch {
      // Ignore storage denial
    }
  }, [studioExams]);

  // Fetch live syllabus subjects & chapters whenever selectedExamCode changes without clobbering pending NL prompts
  useEffect(() => {
    if (!selectedExamCode) return;
    const reqSeq = ++syllabusReqSeqRef.current;

    const applyTree = (tree: ExamSyllabusTree) => {
      if (reqSeq !== syllabusReqSeqRef.current) return;
      syllabusCacheRef.current[tree.examination_code] = tree;
      setSyllabus(tree);

      const pendingPrompt = pendingNlPromptRef.current;
      if (pendingPrompt) {
        pendingNlPromptRef.current = null;
        const reparsed = interpretNaturalLanguageTestRequest(
          pendingPrompt,
          studioExams,
          selectedExamCode,
          tree
        );
        setInterpreted(reparsed);
        setTestType(reparsed.testType);
        setDifficulty(reparsed.difficulty);
        setSubjectCode(reparsed.subjectCode);
        setChapterCode(reparsed.chapterCode);
        setLoadingSyllabus(false);
        return;
      }

      if (tree.subjects.length > 0) {
        setSubjectCode(tree.subjects[0].code);
        const firstChapter = tree.subjects[0].chapters[0];
        setChapterCode(firstChapter ? firstChapter.code : "all");
      } else {
        setSubjectCode("all");
        setChapterCode("all");
      }
      setLoadingSyllabus(false);
    };

    const cached = syllabusCacheRef.current[selectedExamCode];
    if (cached) {
      applyTree(cached);
      return;
    }

    setLoadingSyllabus(true);
    fetchExamSyllabus(selectedExamCode)
      .then((tree) => applyTree(tree))
      .catch(() => {
        if (reqSeq !== syllabusReqSeqRef.current) return;
        pendingNlPromptRef.current = null;
        setSyllabus(null);
        setLoadingSyllabus(false);
      });
  }, [selectedExamCode, studioExams]);

  const activeExamObj = useMemo(
    () => studioExams.find((e) => e.code === selectedExamCode) ?? null,
    [studioExams, selectedExamCode]
  );

  const availableSubjects = useMemo(() => syllabus?.subjects || [], [syllabus]);
  const availableChapters = useMemo(() => {
    if (!syllabus) return [];
    if (subjectCode === "all") {
      return syllabus.subjects.flatMap((s) => s.chapters);
    }
    return syllabus.subjects.find((s) => s.code === subjectCode)?.chapters || [];
  }, [syllabus, subjectCode]);

  const resolvedSubjectName = useMemo(() => {
    if (subjectCode === "all") return "All Subjects";
    return (
      availableSubjects.find((s) => s.code === subjectCode)?.name ||
      subjectCode.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
    );
  }, [availableSubjects, subjectCode]);

  const resolvedChapterName = useMemo(() => {
    if (chapterCode === "all") return "Mixed Syllabus Chapters";
    return (
      availableChapters.find((c) => c.code === chapterCode)?.name || "Selected Chapter"
    );
  }, [availableChapters, chapterCode]);

  const isSubscribed = Boolean(studentSession?.authenticated && studentSession?.subscription?.active);
  const subExamCode = studentSession?.subscription?.subscribed_examination?.code || null;
  const subExamName =
    studentSession?.subscription?.subscribed_examination?.short_name ||
    (subExamCode ? formatExamDisplayName(subExamCode) : null);
  const isLegacyAll = Boolean(studentSession?.subscription?.is_legacy_all_exam);
  const isSubscribedToSelected = isSubscribed && (isLegacyAll || subExamCode === selectedExamCode);
  const isExpiredSub = Boolean(
    studentSession?.authenticated &&
      studentSession?.subscription &&
      !studentSession.subscription.active
  );

  const dailyRemaining = studentSession?.daily_usage?.remaining_tests ?? 10;
  const dailyLimit = studentSession?.daily_usage?.daily_limit ?? 10;

  function selectExam(code: string) {
    pendingNlPromptRef.current = null;
    onChangeExamCode(code);
    setWorkflowStage(2);
    void trackPrivacyEvent("exam_selected", code);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("erp_last_command_exam", code);
      } catch {
        // Ignore storage error
      }
    }
  }

  function applyNlPrompt(promptText: string, fromSuggestion = false) {
    setNlInput(promptText);
    const initialGuess = interpretNaturalLanguageTestRequest(
      promptText,
      studioExams,
      selectedExamCode,
      syllabus
    );
    const targetExam = initialGuess.examCode;
    const cachedTree = syllabusCacheRef.current[targetExam] ?? (syllabus?.examination_code === targetExam ? syllabus : null);
    const parsed = cachedTree
      ? interpretNaturalLanguageTestRequest(promptText, studioExams, targetExam, cachedTree)
      : initialGuess;

    setInterpreted(parsed);
    setTestType(parsed.testType);
    setDifficulty(parsed.difficulty);
    setWorkflowStage(3);

    if (fromSuggestion) {
      void trackPrivacyEvent("prompt_suggested", targetExam);
    }

    if (targetExam !== selectedExamCode) {
      if (cachedTree) {
        pendingNlPromptRef.current = promptText;
        onChangeExamCode(targetExam);
      } else {
        pendingNlPromptRef.current = promptText;
        onChangeExamCode(targetExam);
      }
    } else if (cachedTree) {
      pendingNlPromptRef.current = null;
      setSubjectCode(parsed.subjectCode);
      setChapterCode(parsed.chapterCode);
    } else {
      // Syllabus for current exam is still loading; hold prompt until fetch resolves
      pendingNlPromptRef.current = promptText;
    }
  }

  function triggerLaunchDemo(source: "hero_cta" | "studio_cta") {
    setWorkflowStage(4);
    if (source === "hero_cta") {
      void trackPrivacyEvent("hero_cta_clicked", selectedExamCode);
    }
    const modeLabel =
      TEST_MODE_OPTIONS.find((m) => m.value === testType)?.label || "Practice Test";
    onLaunchFreeDemo(selectedExamCode, {
      subjectCode,
      subjectName: resolvedSubjectName,
      chapterCode,
      chapterName: resolvedChapterName,
      difficulty,
      testType,
      testTypeLabel: modeLabel,
    });
  }

  const friendlyExamTitle = formatExamDisplayName(
    selectedExamCode,
    activeExamObj?.short_name
  );

  return (
    <section
      id="command-center"
      aria-label="ExamRank AI Command Center"
      className="no-print relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-[#293147] dark:bg-[#101526] sm:p-7 lg:p-9"
    >
      {/* Subtle non-distracting top accent glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 right-0 h-72 w-72 rounded-full bg-[#6366F1]/8 blur-3xl dark:bg-[#6366F1]/14"
      />

      <div className="relative grid items-start gap-8 lg:grid-cols-12 lg:gap-10">
        {/* LEFT COLUMN (~42% -> 5 of 12 cols): Headline, Personalization, Pricing, Hero CTAs */}
        <div className="space-y-5 lg:col-span-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#6366F1]/25 bg-[#6366F1]/10 px-3 py-1 text-xs font-bold text-[#4F46E5] dark:border-[#6366F1]/40 dark:bg-[#6366F1]/15 dark:text-indigo-200">
              <Sparkles className="h-3.5 w-3.5 text-[#6366F1] dark:text-[#8B5CF6]" />
              Introducing ExamRank AI Studio
            </span>
          </div>

          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-4xl xl:text-[42px] xl:leading-[1.12]">
            Don&apos;t Just Predict Your Rank.{" "}
            <span className="bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] bg-clip-text text-transparent dark:from-[#6366F1] dark:to-[#8B5CF6]">
              Prepare for It.
            </span>
          </h1>

          <p className="text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8] sm:text-base">
            Generate personalized mock tests, master weak chapters and track your progress with
            AI-powered examination preparation — paired with free All-India rank predictors and
            college cutoff estimators.
          </p>

          {/* Legitimate Student Context Personalization */}
          {isSubscribed ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-[#22C55E]/30 dark:bg-[#171D30]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#16A36A] dark:text-[#22C55E]">
                  <CheckCircle2 className="h-4 w-4" />
                  {subExamName || "ExamRank"} AI Pro Active
                </span>
                <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#0F172A] dark:bg-[#080B16] dark:text-[#F8FAFC]">
                  {dailyRemaining}/{dailyLimit} tests left today · IST Reset
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  href={`/test-studio?exam=${encodeURIComponent(subExamCode || selectedExamCode)}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#6366F1] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#4F46E5]"
                >
                  Generate New Test <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/test-studio/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A] dark:border-[#293147] dark:bg-[#101526] dark:text-[#F8FAFC]"
                >
                  View Performance
                </Link>
              </div>
            </div>
          ) : isExpiredSub ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-800/40 dark:bg-[#171D30]">
              <div className="text-xs font-bold text-amber-800 dark:text-amber-300">
                Your previous subscription cycle has ended.
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-[#94A3B8]">
                Historical papers and analytics remain saved. Renew ₹49/month for your chosen exam anytime.
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <Link
                  href={`/test-generator/pricing?exam=${encodeURIComponent(selectedExamCode)}`}
                  className="rounded-xl bg-[#6366F1] px-3.5 py-1.5 text-xs font-bold text-white"
                >
                  Renew Subscription (₹49/mo)
                </Link>
                <Link
                  href="/test-studio/dashboard"
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold text-[#0F172A] dark:border-[#293147] dark:bg-[#101526] dark:text-[#F8FAFC]"
                >
                  View Past Records
                </Link>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 dark:border-[#293147] dark:bg-[#171D30]">
              <div className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] sm:text-sm">
                Your chosen exam. 10 mock tests daily. Just{" "}
                <span className="text-[#4F46E5] dark:text-[#8B5CF6]">₹49/month</span>.
              </div>
              <p className="mt-1 text-xs text-[#475569] dark:text-[#94A3B8]">
                Try a verified 5-question sample right now with zero signup — all Rank &amp; College
                Predictors stay 100% free.
              </p>
            </div>
          )}

          {/* Hero Primary & Secondary CTAs */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              ref={primaryCtaRef}
              type="button"
              onClick={() => triggerLaunchDemo("hero_cta")}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1] cursor-pointer"
            >
              <Play className="h-4 w-4" />
              <span>Generate My Free Test</span>
            </button>

            <button
              type="button"
              onClick={onExploreRankPredictors}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-[#0F172A] transition hover:border-[#6366F1] hover:text-[#4F46E5] dark:border-[#293147] dark:bg-[#171D30] dark:text-[#F8FAFC] dark:hover:border-[#6366F1] cursor-pointer"
            >
              <span>Explore Free Rank Predictors</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#16A36A] dark:text-[#22C55E]" />
              Expert-Verified Question Bank
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-4 w-4 text-[#16A36A] dark:text-[#22C55E]" />
              12 Competitive Exams Supported
            </span>
            {restoredVisitorExam && restoredVisitorExam !== selectedExamCode && !isSubscribed ? (
              <button
                type="button"
                onClick={() => selectExam(restoredVisitorExam)}
                className="font-semibold text-[#4F46E5] underline dark:text-indigo-300 cursor-pointer"
              >
                Resume last exam ({formatExamDisplayName(restoredVisitorExam)})
              </button>
            ) : null}
          </div>
        </div>

        {/* RIGHT COLUMN (~58% -> 7 of 12 cols): Interactive AI Command Center Workspace */}
        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 shadow-sm dark:border-[#293147] dark:bg-[#080B16] sm:p-5">
            {/* AI Studio Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-[#293147]">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6366F1] text-white">
                  <Cpu className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-xs font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                    ExamRank AI Command Center
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                    Interactive Test Builder · Verified Bank + Step-by-Step Keys
                  </div>
                </div>
              </div>
              {activeExamObj?.active_pattern ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#0F172A] dark:border-[#293147] dark:bg-[#171D30] dark:text-[#94A3B8]">
                  <Layers className="h-3 w-3 text-[#6366F1]" />
                  {activeExamObj.active_pattern.total_questions}Q Official Blueprint ·{" "}
                  {activeExamObj.active_pattern.maximum_marks} Marks
                </span>
              ) : null}
            </div>

            {/* Signature Lightweight Animated Workflow Sequence */}
            <div
              aria-label="Test creation workflow stages"
              className="mt-3 grid grid-cols-5 gap-1.5 rounded-xl border border-slate-200/80 bg-white p-2 dark:border-[#293147] dark:bg-[#101526]"
            >
              {WORKFLOW_STAGES.map((st) => {
                const done = workflowStage > st.id;
                const current = workflowStage === st.id;
                return (
                  <div
                    key={st.id}
                    className={`flex flex-col items-center rounded-lg px-1 py-1.5 text-center transition-colors duration-300 motion-reduce:transition-none ${
                      current
                        ? "bg-[#6366F1]/12 text-[#4F46E5] dark:bg-[#6366F1]/20 dark:text-indigo-200"
                        : done
                        ? "text-[#16A36A] dark:text-[#22C55E]"
                        : "text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    <span className="text-[10px] font-bold leading-tight">{st.label}</span>
                  </div>
                );
              })}
            </div>

            {/* Natural Language Test Creation ("Tell AI What You Want to Practice") */}
            <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-[#293147] dark:bg-[#101526]">
              <label
                htmlFor="hero-nl-prompt"
                className="flex items-center gap-1.5 text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]"
              >
                <Wand2 className="h-3.5 w-3.5 text-[#6366F1] dark:text-[#8B5CF6]" />
                Tell AI What You Want to Practice
              </label>

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="hero-nl-prompt"
                  type="text"
                  value={nlInput}
                  onChange={(e) => setNlInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && nlInput.trim()) {
                      e.preventDefault();
                      applyNlPrompt(nlInput);
                    }
                  }}
                  placeholder="Create a hard JEE Main test on Current Electricity..."
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] placeholder:text-slate-400 focus:border-[#6366F1] focus:bg-white focus:outline-none dark:border-[#293147] dark:bg-[#171D30] dark:text-[#F8FAFC] dark:focus:bg-[#171D30]"
                />
                <button
                  type="button"
                  onClick={() => nlInput.trim() && applyNlPrompt(nlInput)}
                  disabled={!nlInput.trim()}
                  className="shrink-0 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#6366F1] disabled:opacity-40 dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] cursor-pointer"
                >
                  Apply Blueprint
                </button>
              </div>

              {/* Clickable Suggested Prompt Chips */}
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {SUGGESTED_NL_PROMPTS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => applyNlPrompt(chip.prompt, true)}
                    className="rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#475569] transition hover:border-[#6366F1] hover:text-[#4F46E5] dark:border-[#293147] dark:bg-[#171D30] dark:text-[#94A3B8] dark:hover:border-[#6366F1] dark:hover:text-indigo-200 cursor-pointer"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {interpreted ? (
                <div className="mt-2 rounded-lg border border-indigo-200/80 bg-indigo-50/70 px-3 py-2 text-[11px] dark:border-[#6366F1]/40 dark:bg-[#6366F1]/10">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    <span className="text-[#4F46E5] dark:text-indigo-300">Interpreted Config:</span>
                    <span>{interpreted.examShortName}</span>
                    <span>· {interpreted.subjectName}</span>
                    {interpreted.chapterCode !== "all" ? <span>· {interpreted.chapterName}</span> : null}
                    <span>· {interpreted.testTypeLabel}</span>
                    <span className="capitalize">· {interpreted.difficulty}</span>
                  </div>
                  {interpreted.clarificationNote ? (
                    <p className="mt-0.5 text-slate-600 dark:text-[#94A3B8]">
                      {interpreted.clarificationNote}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* Popular Examination Shortcuts & Dynamic Registry Dropdown */}
            <div className="mt-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
                  1. Select Examination
                </span>
                <select
                  aria-label="All supported examinations"
                  value={selectedExamCode}
                  onChange={(e) => selectExam(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A] dark:border-[#293147] dark:bg-[#171D30] dark:text-[#F8FAFC]"
                >
                  {studioExams.length > 0 ? (
                    studioExams.map((ex) => (
                      <option key={ex.code} value={ex.code}>
                        {formatExamDisplayName(ex.code, ex.short_name)}
                      </option>
                    ))
                  ) : (
                    <option value={selectedExamCode}>{friendlyExamTitle}</option>
                  )}
                </select>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {POPULAR_EXAM_SHORTCUTS.map((ex) => {
                  const active = selectedExamCode === ex.code;
                  const subLockedHere = isSubscribed && !isLegacyAll && subExamCode !== ex.code;
                  return (
                    <button
                      key={ex.code}
                      type="button"
                      onClick={() => selectExam(ex.code)}
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                        active
                          ? "border-[#6366F1] bg-[#6366F1] text-white shadow-xs"
                          : "border-slate-200 bg-white text-[#0F172A] hover:border-[#6366F1]/50 dark:border-[#293147] dark:bg-[#171D30] dark:text-[#F8FAFC]"
                      }`}
                    >
                      <span>{ex.label}</span>
                      {subLockedHere ? (
                        <Lock className="h-3 w-3 opacity-70" aria-label="Not active subscription exam" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Subject, Chapter, Mode & Difficulty Selectors */}
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="hero-subject-select"
                  className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-[#94A3B8]"
                >
                  2. Subject {loadingSyllabus ? "(syncing...)" : ""}
                </label>
                <select
                  id="hero-subject-select"
                  value={subjectCode}
                  onChange={(e) => {
                    const nextSubj = e.target.value;
                    setSubjectCode(nextSubj);
                    setChapterCode("all");
                    setWorkflowStage(2);
                    void trackPrivacyEvent("subject_selected", selectedExamCode);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#6366F1] focus:outline-none dark:border-[#293147] dark:bg-[#171D30] dark:text-[#F8FAFC]"
                >
                  <option value="all">All Subjects (Mixed Blueprint)</option>
                  {availableSubjects.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="hero-chapter-select"
                  className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-[#94A3B8]"
                >
                  3. Chapter / Unit
                </label>
                <select
                  id="hero-chapter-select"
                  value={chapterCode}
                  onChange={(e) => {
                    setChapterCode(e.target.value);
                    setWorkflowStage(3);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#6366F1] focus:outline-none dark:border-[#293147] dark:bg-[#171D30] dark:text-[#F8FAFC]"
                >
                  <option value="all">All Syllabus Chapters</option>
                  {availableChapters.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="hero-mode-select"
                  className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-[#94A3B8]"
                >
                  4. Test Mode
                </label>
                <select
                  id="hero-mode-select"
                  value={testType}
                  onChange={(e) => {
                    setTestType(e.target.value as BuilderTestType);
                    setWorkflowStage(3);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] focus:border-[#6366F1] focus:outline-none dark:border-[#293147] dark:bg-[#171D30] dark:text-[#F8FAFC]"
                >
                  {TEST_MODE_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-[#94A3B8]">
                  5. Difficulty Level
                </span>
                <div className="grid grid-cols-4 gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-[#293147] dark:bg-[#171D30]">
                  {DIFFICULTY_OPTIONS.map((d) => {
                    const active = difficulty === d.value;
                    return (
                      <button
                        key={d.value}
                        type="button"
                        onClick={() => {
                          setDifficulty(d.value);
                          setWorkflowStage(3);
                        }}
                        className={`rounded-lg py-1.5 text-[11px] font-bold transition cursor-pointer ${
                          active
                            ? "bg-[#6366F1] text-white"
                            : "text-slate-600 hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-white"
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Live Configuration Summary Card */}
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200/80 bg-white p-3.5 dark:border-[#6366F1]/40 dark:bg-[#101526]">
              <div className="space-y-0.5 text-xs">
                <div className="flex items-center gap-1.5 font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                  <Sliders className="h-3.5 w-3.5 text-[#6366F1]" />
                  <span>{activeExamObj?.short_name || friendlyExamTitle} Practice Test</span>
                </div>
                <div className="text-[11px] text-[#475569] dark:text-[#94A3B8]">
                  {resolvedSubjectName}
                  {chapterCode !== "all" ? ` — ${resolvedChapterName}` : ""} ·{" "}
                  <span className="capitalize">{difficulty}</span> Difficulty · 5 Sample Questions ·
                  Detailed Solutions Included
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {loadingSyllabus ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#6366F1]" />
                ) : null}
                <button
                  type="button"
                  onClick={() => triggerLaunchDemo("studio_cta")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Generate Free Sample Test
                </button>
                {isSubscribedToSelected ? (
                  <Link
                    href={`/test-studio?exam=${encodeURIComponent(selectedExamCode)}`}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#6366F1] dark:border-[#293147] dark:bg-[#171D30] dark:text-white"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Full 10/day Builder
                  </Link>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
