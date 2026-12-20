"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, Lock, Play, Search, Sparkles } from "lucide-react";

import { ExamIcon } from "@/components/ExamIcon";
import { getExamPath } from "@/lib/examCatalog";
import { getTestGeneratorPathForExam } from "@/lib/testGeneratorSeo";
import { DAILY_MOCK_TEST_LIMIT } from "@/lib/site";
import { formatExamDisplayName, type StudentSessionData } from "@/lib/testStudioApi";
import type { StudioExamSummary } from "@/lib/testStudioTypes";

type StreamFilter = "ALL" | "ENGINEERING" | "MEDICAL" | "PG_LAW_MGMT" | "CIVIL_GOV";

function getExamStream(code: string): StreamFilter {
  if (["jee_main", "jee_adv", "gate_cs", "gate_ece", "gate_ee"].includes(code)) {
    return "ENGINEERING";
  }
  if (code === "neet_ug") return "MEDICAL";
  if (["cat", "clat_ug", "cuet_ug"].includes(code)) return "PG_LAW_MGMT";
  return "CIVIL_GOV";
}

export function ExamDiscoveryGrid({
  studioExams,
  selectedExamCode,
  studentSession,
  onSelectExamInStudio,
  onTryFreeExamDemo,
}: {
  studioExams: StudioExamSummary[];
  selectedExamCode: string;
  studentSession: StudentSessionData | null;
  onSelectExamInStudio: (code: string) => void;
  onTryFreeExamDemo: (code: string) => void;
}) {
  const [stream, setStream] = useState<StreamFilter>("ALL");
  const [query, setQuery] = useState("");

  const isSubscribed = Boolean(studentSession?.authenticated && studentSession?.subscription?.active);
  const subExamCode = studentSession?.subscription?.subscribed_examination?.code || null;
  const isLegacyAll = Boolean(studentSession?.subscription?.is_legacy_all_exam);
  const remainingToday = studentSession?.daily_usage?.remaining_tests ?? DAILY_MOCK_TEST_LIMIT;
  const dailyLimit = studentSession?.daily_usage?.daily_limit ?? DAILY_MOCK_TEST_LIMIT;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return studioExams.filter((ex) => {
      if (stream !== "ALL" && getExamStream(ex.code) !== stream) return false;
      if (!q) return true;
      return (
        ex.short_name.toLowerCase().includes(q) ||
        ex.name.toLowerCase().includes(q) ||
        ex.description.toLowerCase().includes(q) ||
        ex.conducting_body.toLowerCase().includes(q)
      );
    });
  }, [studioExams, stream, query]);

  return (
    <section
      id="exams"
      aria-label="ExamRank Supported Examinations"
      className="no-print space-y-6 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs dark:border-[#314056] dark:bg-[#182233] sm:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#6366F1]/25 bg-[#6366F1]/10 px-3 py-1 text-xs font-bold text-[#4F46E5] dark:border-[#6366F1]/40 dark:bg-[#6366F1]/15 dark:text-indigo-200">
            <Sparkles className="h-3.5 w-3.5" /> 12 Supported Examinations · ₹49/mo per Exam
          </span>
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-3xl">
            One Goal. Your Chosen Exam.
          </h2>
          <p className="text-sm text-[#475569] dark:text-[#94A3B8]">
            Select any exam below to load its subjects into the AI Command Center or launch its
            free 5-question demonstration. Subscriptions apply exclusively to one selected exam ({DAILY_MOCK_TEST_LIMIT}{" "}
            tests/day).
          </p>
        </div>

        <Link
          href="/exams"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-[#0F172A] transition hover:border-[#6366F1] hover:text-[#4F46E5] dark:border-[#293147] dark:bg-[#171D30] dark:text-[#F8FAFC]"
        >
          Browse All Exam Guides <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Filters + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "ALL", label: `All (${studioExams.length})` },
              { id: "ENGINEERING", label: "Engineering & GATE" },
              { id: "MEDICAL", label: "Medical (NEET)" },
              { id: "PG_LAW_MGMT", label: "CAT · CLAT · CUET" },
              { id: "CIVIL_GOV", label: "UPSC · UGC NET · SSC" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStream(tab.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                stream === tab.id
                  ? "bg-[#6366F1] text-white"
                  : "bg-slate-100 text-[#475569] hover:bg-slate-200/70 dark:bg-[#171D30] dark:text-[#94A3B8]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter JEE, NEET, GATE, CAT..."
            className="w-full rounded-xl border border-slate-200 bg-[#F8FAFC] py-2 pl-9 pr-3 text-xs font-medium text-[#0F172A] placeholder:text-slate-400 focus:border-[#6366F1] focus:bg-white focus:outline-none dark:border-[#293147] dark:bg-[#080B16] dark:text-[#F8FAFC]"
          />
        </div>
      </div>

      {/* Dynamic Cards Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filtered.map((ex) => {
          const isStudioSelected = ex.code === selectedExamCode;
          const isSubHere = isSubscribed && (isLegacyAll || subExamCode === ex.code);
          const isLockedOther = isSubscribed && !isLegacyAll && subExamCode !== ex.code;
          const subjectsList = (ex.subjects || []).slice(0, 3);

          return (
            <div
              key={ex.code}
              className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                isSubHere
                  ? "border-emerald-300 bg-emerald-50/40 ring-1 ring-emerald-500/30 dark:border-[#22C55E]/50 dark:bg-[#171D30]"
                  : isStudioSelected
                  ? "border-[#6366F1] bg-[#6366F1]/5 ring-1 ring-[#6366F1]/30 dark:border-[#6366F1] dark:bg-[#171D30]"
                  : "border-slate-200 bg-[#F8FAFC] hover:border-slate-300 hover:bg-white dark:border-[#293147] dark:bg-[#080B16] dark:hover:border-[#6366F1]/40"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                        isSubHere
                          ? "bg-[#22C55E] text-white"
                          : isStudioSelected
                          ? "bg-[#6366F1] text-white"
                          : "bg-white text-[#0F172A] ring-1 ring-slate-200 dark:bg-[#171D30] dark:text-[#F8FAFC] dark:ring-[#293147]"
                      }`}
                    >
                      <ExamIcon
                        shortName={ex.short_name}
                        conductingBody={ex.conducting_body}
                        description={ex.description}
                        className="h-4 w-4"
                      />
                    </span>
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#94A3B8]">
                        {ex.conducting_body}
                      </div>
                      <h3 className="font-display text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
                        <Link href={getTestGeneratorPathForExam(ex.code)} className="hover:underline">
                          {formatExamDisplayName(ex.code, ex.short_name)}
                        </Link>
                      </h3>
                    </div>
                  </div>

                  {isSubHere ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#22C55E]/15 px-2 py-0.5 text-[10px] font-bold text-[#16A36A] dark:text-[#22C55E]">
                      <CheckCircle2 className="h-3 w-3" /> Active ({remainingToday}/{dailyLimit})
                    </span>
                  ) : isLockedOther ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-[#171D30] dark:text-[#94A3B8]">
                      <Lock className="h-3 w-3" /> Locked
                    </span>
                  ) : null}
                </div>

                <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                  {ex.description}
                </p>

                {/* Available Subjects */}
                {subjectsList.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-1">
                    {subjectsList.map((subj) => (
                      <span
                        key={subj.id}
                        className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:border-[#293147] dark:bg-[#101526] dark:text-slate-300"
                      >
                        {subj.name.split("(")[0].trim()}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="mt-4 space-y-2.5 border-t border-slate-200/80 pt-3 dark:border-[#293147]">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-[#4F46E5] dark:text-indigo-300">₹49/month per exam</span>
                  <span className="text-slate-500 dark:text-[#94A3B8]">Up to {DAILY_MOCK_TEST_LIMIT} tests daily</span>
                </div>

                {isLockedOther ? (
                  <div className="space-y-1.5">
                    <div className="text-[10px] leading-snug text-slate-500 dark:text-[#94A3B8]">
                      Active subscription: {formatExamDisplayName(subExamCode)}. Schedule exam change
                      for next billing period.
                    </div>
                    <div className="flex gap-1.5">
                      <Link
                        href="/test-studio/dashboard"
                        className="flex-1 rounded-xl border border-slate-300 bg-white py-1.5 text-center text-[11px] font-bold text-[#0F172A] dark:border-[#293147] dark:bg-[#171D30] dark:text-white"
                      >
                        Schedule Switch
                      </Link>
                      <Link
                        href={getExamPath(ex.code)}
                        className="rounded-xl bg-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-[#475569] dark:bg-[#101526] dark:text-slate-300"
                      >
                        Free Predictor
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onTryFreeExamDemo(ex.code)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] px-3 py-2 text-xs font-bold text-white shadow-2xs transition hover:opacity-95 cursor-pointer"
                    >
                      <Play className="h-3 w-3" /> Try Free Test
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectExamInStudio(ex.code)}
                      className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-bold text-[#0F172A] transition hover:border-[#6366F1] hover:text-[#4F46E5] dark:border-[#293147] dark:bg-[#171D30] dark:text-white cursor-pointer"
                    >
                      Configure
                    </button>
                    <Link
                      href={getExamPath(ex.code)}
                      title={`${ex.short_name} Free Rank Predictor`}
                      className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-bold text-[#475569] hover:border-[#6366F1] dark:border-[#293147] dark:bg-[#171D30] dark:text-slate-300"
                    >
                      Rank
                    </Link>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
