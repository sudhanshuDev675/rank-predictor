"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Lock,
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
import { DAILY_MOCK_TEST_LIMIT } from "@/lib/site";
import {
  fetchExamSyllabus,
  formatExamDisplayName,
  trackPrivacyEvent,
  type StudentSessionData,
} from "@/lib/testStudioApi";
import type { ExamSyllabusTree, StudioExamSummary } from "@/lib/testStudioTypes";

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
  onExploreRankPredictors?: () => void;
  primaryCtaRef?: RefObject<HTMLButtonElement | null>;
}

export function AICommandCenter({
  studioExams,
  selectedExamCode,
  onChangeExamCode,
  studentSession,
  onLaunchFreeDemo,
  primaryCtaRef,
}: AICommandCenterProps) {
  const [syllabus, setSyllabus] = useState<ExamSyllabusTree | null>(null);
  const [loadingSyllabus, setLoadingSyllabus] = useState(false);

  const [subjectCode, setSubjectCode] = useState<string>("all");
  const [chapterCode, setChapterCode] = useState<string>("all");
  const [testType, setTestType] = useState<BuilderTestType>("chapter_wise");
  const [difficulty, setDifficulty] = useState<BuilderDifficulty>("mixed");

  const [aiPromptOpen, setAiPromptOpen] = useState<boolean>(false);
  const [nlInput, setNlInput] = useState<string>("");
  const [interpreted, setInterpreted] = useState<InterpretedTestConfig | null>(null);

  const syllabusCacheRef = useRef<Record<string, ExamSyllabusTree>>({});
  const pendingNlPromptRef = useRef<string | null>(null);
  const syllabusReqSeqRef = useRef<number>(0);

  // Restore last chosen exam safely for returning anonymous visitors
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.localStorage.getItem("erp_last_command_exam");
      if (saved && saved !== selectedExamCode && studioExams.some((e) => e.code === saved)) {
        // Keep current user-driven selection untouched if already changed; optional hint handled cleanly
      }
    } catch {
      // Ignore storage denial
    }
  }, [studioExams, selectedExamCode]);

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
        const matchedSubject = tree.subjects.find((s) => s.code === subjectCode);
        if (matchedSubject) {
          const matchedChapter =
            chapterCode === "all" || matchedSubject.chapters.some((c) => c.code === chapterCode);
          if (!matchedChapter) {
            setChapterCode(matchedSubject.chapters[0]?.code ?? "all");
          }
        } else {
          setSubjectCode(tree.subjects[0].code);
          const firstChapter = tree.subjects[0].chapters[0];
          setChapterCode(firstChapter ? firstChapter.code : "all");
        }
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    if (testType === "full_mock" || subjectCode === "all") return "All Subjects";
    return (
      availableSubjects.find((s) => s.code === subjectCode)?.name ||
      subjectCode.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
    );
  }, [availableSubjects, subjectCode, testType]);

  const resolvedChapterName = useMemo(() => {
    if (testType === "full_mock" || chapterCode === "all") return "Mixed Syllabus Chapters";
    return (
      availableChapters.find((c) => c.code === chapterCode)?.name || "Selected Chapter"
    );
  }, [availableChapters, chapterCode, testType]);

  const isSubscribed = Boolean(studentSession?.authenticated && studentSession?.subscription?.active);
  const subExamCode = studentSession?.subscription?.subscribed_examination?.code || null;
  const subExamName =
    studentSession?.subscription?.subscribed_examination?.short_name ||
    (subExamCode ? formatExamDisplayName(subExamCode) : null);
  const isLegacyAll = Boolean(studentSession?.subscription?.is_legacy_all_exam);
  const subLockedOnCurrent = isSubscribed && !isLegacyAll && subExamCode !== selectedExamCode;

  const dailyRemaining = studentSession?.daily_usage?.remaining_tests ?? DAILY_MOCK_TEST_LIMIT;
  const dailyLimit = studentSession?.daily_usage?.daily_limit ?? DAILY_MOCK_TEST_LIMIT;
  const examCount = studioExams.length > 0 ? studioExams.length : 12;

  function selectExam(code: string) {
    pendingNlPromptRef.current = null;
    onChangeExamCode(code);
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
    const cachedTree =
      syllabusCacheRef.current[targetExam] ??
      (syllabus?.examination_code === targetExam ? syllabus : null);
    const parsed = cachedTree
      ? interpretNaturalLanguageTestRequest(promptText, studioExams, targetExam, cachedTree)
      : initialGuess;

    setInterpreted(parsed);
    setTestType(parsed.testType);
    setDifficulty(parsed.difficulty);

    if (fromSuggestion) {
      void trackPrivacyEvent("prompt_suggested", targetExam);
    }

    if (targetExam !== selectedExamCode) {
      pendingNlPromptRef.current = promptText;
      onChangeExamCode(targetExam);
    } else if (cachedTree) {
      pendingNlPromptRef.current = null;
      setSubjectCode(parsed.subjectCode);
      setChapterCode(parsed.chapterCode);
    } else {
      pendingNlPromptRef.current = promptText;
    }
  }

  function triggerLaunchDemo(source: "hero_cta" | "studio_cta") {
    if (source === "hero_cta") {
      void trackPrivacyEvent("hero_cta_clicked", selectedExamCode);
    }
    const modeLabel =
      TEST_MODE_OPTIONS.find((m) => m.value === testType)?.label || "Practice Test";
    const isFullMock = testType === "full_mock";
    onLaunchFreeDemo(selectedExamCode, {
      subjectCode: isFullMock ? "all" : subjectCode,
      subjectName: resolvedSubjectName,
      chapterCode: isFullMock ? "all" : chapterCode,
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
  const fullStudioHref = `/test-studio?exam=${encodeURIComponent(selectedExamCode)}`;

  return (
    <section
      id="command-center"
      aria-label="AI Test Studio"
      className="no-print mx-auto w-full max-w-[960px] pt-1 sm:pt-3"
    >
      {/* Centered Functional AI Test Studio Header */}
      <div className="text-center">
        <h1 className="font-display text-[28px] font-extrabold tracking-tight text-[#111827] dark:text-[#F8FAFC] sm:text-[38px] lg:text-[42px]">
          AI Test Studio
        </h1>
        <p className="mt-2 text-sm text-[#64748B] dark:text-[#A7B2C8] sm:text-base">
          Create a test for any of {examCount} competitive exams.
        </p>

        {isSubscribed ? (
          <div className="mt-3 inline-flex flex-wrap items-center justify-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/90 px-3.5 py-1 text-xs font-semibold text-[#16A36A] dark:border-emerald-900/60 dark:bg-[#182233] dark:text-[#22C55E]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>
              {subExamName || "ExamRank"} Pro Active · {dailyRemaining}/{dailyLimit} tests left today
            </span>
            <Link
              href="/test-studio/dashboard"
              className="font-bold text-[#6366F1] underline dark:text-[#A5B4FC]"
            >
              Dashboard
            </Link>
          </div>
        ) : null}
      </div>

      {/* Centered Study Paper Generator Card */}
      <div className="mt-6 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_6px_24px_rgba(17,24,39,0.05)] dark:border-[#314056] dark:bg-[#182233] dark:shadow-none sm:p-7">
        {/* ROW 1: Select Exam & Test Mode */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="hero-exam-select"
              className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#111827] dark:text-[#F8FAFC]"
            >
              <span>Select Exam</span>
              {subLockedOnCurrent ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B] dark:text-[#A7B2C8]">
                  <Lock className="h-3 w-3" /> Not active subscription exam
                </span>
              ) : null}
            </label>
            <select
              id="hero-exam-select"
              aria-label="Select Exam"
              value={selectedExamCode}
              onChange={(e) => selectExam(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-base font-medium text-[#111827] transition focus:border-[#6366F1] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]/25 dark:border-[#314056] dark:bg-[#111827] dark:text-[#F8FAFC] sm:text-sm"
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

          <div>
            <label
              htmlFor="hero-mode-select"
              className="mb-1.5 block text-xs font-semibold text-[#111827] dark:text-[#F8FAFC]"
            >
              Test Mode
            </label>
            <select
              id="hero-mode-select"
              value={testType}
              onChange={(e) => setTestType(e.target.value as BuilderTestType)}
              className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-base font-medium text-[#111827] transition focus:border-[#6366F1] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]/25 dark:border-[#314056] dark:bg-[#111827] dark:text-[#F8FAFC] sm:text-sm"
            >
              {TEST_MODE_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* ROW 2: Subject & Chapter / Unit (hidden cleanly on full_mock without resetting state) */}
        {testType === "full_mock" ? (
          <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F4F6FA] px-4 py-3 text-xs font-medium text-[#64748B] dark:border-[#314056] dark:bg-[#111827] dark:text-[#A7B2C8]">
            Full-length mock mode covers the complete official subject blueprint for{" "}
            <strong className="text-[#111827] dark:text-[#F8FAFC]">
              {activeExamObj?.short_name || friendlyExamTitle}
            </strong>
            .
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="hero-subject-select"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#111827] dark:text-[#F8FAFC]"
              >
                <span>Subject</span>
                {loadingSyllabus ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6366F1]" />
                ) : null}
              </label>
              <select
                id="hero-subject-select"
                value={subjectCode}
                onChange={(e) => {
                  const nextSubj = e.target.value;
                  setSubjectCode(nextSubj);
                  setChapterCode("all");
                  void trackPrivacyEvent("subject_selected", selectedExamCode);
                }}
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-base font-medium text-[#111827] transition focus:border-[#6366F1] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]/25 dark:border-[#314056] dark:bg-[#111827] dark:text-[#F8FAFC] sm:text-sm"
              >
                <option value="all">All Subjects</option>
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
                className="mb-1.5 block text-xs font-semibold text-[#111827] dark:text-[#F8FAFC]"
              >
                Chapter / Unit
              </label>
              <select
                id="hero-chapter-select"
                value={chapterCode}
                onChange={(e) => setChapterCode(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-base font-medium text-[#111827] transition focus:border-[#6366F1] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]/25 dark:border-[#314056] dark:bg-[#111827] dark:text-[#F8FAFC] sm:text-sm"
              >
                <option value="all">All Syllabus Chapters</option>
                {availableChapters.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* ROW 3: Difficulty */}
        <div className="mt-4">
          <span className="mb-1.5 block text-xs font-semibold text-[#111827] dark:text-[#F8FAFC]">
            Difficulty
          </span>
          <div
            role="group"
            aria-label="Difficulty"
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          >
            {DIFFICULTY_OPTIONS.map((d) => {
              const active = difficulty === d.value;
              return (
                <button
                  key={d.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDifficulty(d.value)}
                  className={`min-h-[44px] rounded-xl border px-3 py-2 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1] cursor-pointer ${
                    active
                      ? "border-[#6366F1] bg-[#6366F1] text-white shadow-xs"
                      : "border-[#E2E8F0] bg-white text-[#111827] hover:border-[#6366F1]/60 hover:bg-[#F4F6FA] dark:border-[#314056] dark:bg-[#111827] dark:text-[#F8FAFC] dark:hover:border-[#6366F1]/70"
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* ROW 4: Collapsible Natural Language AI Prompt (collapsed initially) */}
        <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F4F6FA]/70 dark:border-[#314056] dark:bg-[#111827]/70">
          <button
            type="button"
            aria-expanded={aiPromptOpen}
            aria-controls="ai-nl-prompt-panel"
            onClick={() => setAiPromptOpen((prev) => !prev)}
            className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm font-semibold text-[#111827] transition hover:text-[#6366F1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1] dark:text-[#F8FAFC] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Wand2 className="h-4 w-4 shrink-0 text-[#6366F1]" />
              <span>Describe your test with AI (optional)</span>
            </span>
            <span className="flex items-center gap-2">
              {interpreted && !aiPromptOpen ? (
                <span className="hidden rounded-full bg-[#F0EDFF] px-2 py-0.5 text-[11px] font-semibold text-[#6366F1] dark:bg-[#1E223B] dark:text-[#A5B4FC] sm:inline-block">
                  {interpreted.examShortName} · {interpreted.difficulty}
                </span>
              ) : null}
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-[#64748B] transition-transform duration-200 dark:text-[#A7B2C8] ${
                  aiPromptOpen ? "rotate-180" : ""
                }`}
              />
            </span>
          </button>

          {aiPromptOpen ? (
            <div
              id="ai-nl-prompt-panel"
              className="space-y-3 border-t border-[#E2E8F0] p-3.5 dark:border-[#314056]"
            >
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="hero-nl-prompt"
                  type="text"
                  aria-label="Describe your test with AI"
                  value={nlInput}
                  onChange={(e) => setNlInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && nlInput.trim()) {
                      e.preventDefault();
                      applyNlPrompt(nlInput);
                    }
                  }}
                  placeholder="Create a hard JEE Main test on Current Electricity..."
                  className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-base font-medium text-[#111827] placeholder:text-[#64748B] focus:border-[#6366F1] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]/25 dark:border-[#314056] dark:bg-[#182233] dark:text-[#F8FAFC] dark:placeholder:text-[#A7B2C8] sm:text-sm"
                />
                <button
                  type="button"
                  onClick={() => nlInput.trim() && applyNlPrompt(nlInput)}
                  disabled={!nlInput.trim()}
                  className="min-h-[44px] shrink-0 rounded-xl bg-[#111827] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#6366F1] disabled:opacity-40 dark:bg-[#6366F1] dark:hover:bg-[#5558E6] cursor-pointer"
                >
                  Apply Blueprint
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {SUGGESTED_NL_PROMPTS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => applyNlPrompt(chip.prompt, true)}
                    className="min-h-[36px] rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#64748B] transition hover:border-[#6366F1] hover:text-[#6366F1] dark:border-[#314056] dark:bg-[#182233] dark:text-[#A7B2C8] dark:hover:border-[#6366F1] dark:hover:text-[#A5B4FC] cursor-pointer"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              {interpreted ? (
                <div className="rounded-lg border border-[#DDD6FE] bg-[#F0EDFF] px-3 py-2 text-xs dark:border-[#314056] dark:bg-[#1E223B]">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-[#111827] dark:text-[#F8FAFC]">
                    <span className="text-[#6366F1] dark:text-[#A5B4FC]">Applied:</span>
                    <span>{interpreted.examShortName}</span>
                    <span>· {interpreted.subjectName}</span>
                    {interpreted.chapterCode !== "all" ? <span>· {interpreted.chapterName}</span> : null}
                    <span>· {interpreted.testTypeLabel}</span>
                    <span className="capitalize">· {interpreted.difficulty}</span>
                  </div>
                  {interpreted.clarificationNote ? (
                    <p className="mt-0.5 text-[#64748B] dark:text-[#A7B2C8]">
                      {interpreted.clarificationNote}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* ROW 5: Primary Generate CTA & Supporting Label */}
        <div className="mt-5 text-center">
          <button
            ref={primaryCtaRef}
            type="button"
            onClick={() => triggerLaunchDemo("hero_cta")}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] px-5 py-3 text-base font-bold text-white shadow-xs transition hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1] cursor-pointer"
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>Generate Free Sample Test</span>
          </button>
          <p className="mt-2 text-xs font-medium text-[#64748B] dark:text-[#A7B2C8]">
            5 questions · No signup
          </p>
        </div>

        {/* ROW 6: Subtle Lavender Pricing Strip */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DDD6FE] bg-[#F0EDFF] px-4 py-3 text-xs dark:border-[#314056] dark:bg-[#1E223B] sm:text-sm">
          <span className="font-semibold text-[#111827] dark:text-[#F8FAFC]">
            ₹49/month per exam · Up to {DAILY_MOCK_TEST_LIMIT} tests daily
          </span>
          <Link
            href={fullStudioHref}
            className="inline-flex min-h-[44px] items-center gap-1 font-bold text-[#6366F1] transition hover:underline dark:text-[#A5B4FC]"
          >
            <span>Open full studio</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
