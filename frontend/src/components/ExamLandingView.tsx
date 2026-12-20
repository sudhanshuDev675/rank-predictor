import Link from "next/link";
import { Layers, ShieldCheck, Sparkles } from "lucide-react";

import { AdSlot } from "@/components/AdSlot";
import { ExamIcon } from "@/components/ExamIcon";
import {
  buildPredictorJsonLd,
  PredictorBreadcrumb,
  PredictorCrossLinks,
  PredictorFaqSection,
} from "@/components/PredictorPageChrome";
import { PredictorWorkbench } from "@/components/PredictorWorkbench";
import { formatCandidatesCompact, formatRank } from "@/lib/blueprintUtils";
import { buildCalibratedCurvePoints } from "@/lib/distributionUtils";
import {
  blueprintToDetail,
  GATE_HUB_SLUG,
  getStaticExamSummaries,
  type ExamSeoBundle,
} from "@/lib/examCatalog";
import { ADSENSE_SLOT_HOME, SITE_URL } from "@/lib/site";
import { getTestGeneratorPathForExam } from "@/lib/testGeneratorSeo";
import type { ExamBlueprintConfig } from "@/lib/types";

export function ExamLandingView({
  blueprint: bp,
  seo,
  allBlueprints,
}: {
  blueprint: ExamBlueprintConfig;
  seo: ExamSeoBundle;
  allBlueprints: ExamBlueprintConfig[];
}) {
  const { anchors } = buildCalibratedCurvePoints(bp, 12);
  const pageUrl = `${SITE_URL}${seo.path}`;
  const isGateBranch = bp.exam_id.startsWith("gate_");

  const jsonLd = buildPredictorJsonLd({
    appName: `${bp.short_name} Rank Predictor`,
    pageUrl,
    description: seo.description,
    breadcrumbLabel: seo.heading,
    faqs: seo.faqs,
  });

  return (
    <div className="space-y-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <PredictorBreadcrumb currentLabel={seo.heading} />

      {/* SEO Exam Hero Banner */}
      <section className="no-print rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#3478F6]/10 px-3 py-1 text-xs font-bold text-[#3478F6] dark:bg-[#4F8BFF]/15 dark:text-[#4F8BFF]">
                <Sparkles className="h-3.5 w-3.5" />
                {bp.conducting_body} · {bp.academic_year} Cycle
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-[#16A36A] dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                Free · No Signup or Phone Number Required
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#101B33] text-white dark:bg-[#3478F6]">
                <ExamIcon
                  shortName={bp.short_name}
                  conductingBody={bp.conducting_body}
                  description={bp.description}
                  className="h-5 w-5"
                />
              </span>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#101B33] dark:text-white sm:text-3xl lg:text-4xl">
                {seo.heading}
              </h1>
            </div>

            <p className="max-w-3xl text-sm leading-relaxed text-[#5A677D] dark:text-slate-300">
              {bp.description} Enter section-wise marks or upload your official response sheet below
              to estimate Best-Case (P10), Expected (P50), and Conservative (P90) ranks.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isGateBranch ? (
              <Link
                href={`/${GATE_HUB_SLUG}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#3478F6]/30 bg-[#3478F6]/8 px-3.5 py-2 text-xs font-bold text-[#3478F6] transition hover:bg-[#3478F6] hover:text-white dark:border-[#4F8BFF]/40 dark:text-blue-300"
              >
                All GATE Branches
              </Link>
            ) : null}
            <Link
              href={getTestGeneratorPathForExam(bp.exam_id)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#101B33] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#3478F6] dark:bg-[#3478F6]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {bp.short_name} AI Test Generator
            </Link>
            <Link
              href="/exams"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F5F7FB] px-3.5 py-2 text-xs font-bold text-[#101B33] transition hover:border-[#3478F6] hover:text-[#3478F6] dark:border-slate-700 dark:bg-[#16233F] dark:text-white"
            >
              <Layers className="h-3.5 w-3.5" />
              Switch Exam
            </Link>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-[#F5F7FB] p-3.5 dark:border-slate-800 dark:bg-[#0B1221] tabular-nums">
            <div className="text-[11px] font-semibold uppercase text-[#5A677D] dark:text-slate-400">
              Maximum Marks
            </div>
            <div className="mt-0.5 font-display text-xl font-extrabold text-[#101B33] dark:text-white">
              {bp.scoring.total_max_marks}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-[#F5F7FB] p-3.5 dark:border-slate-800 dark:bg-[#0B1221] tabular-nums">
            <div className="text-[11px] font-semibold uppercase text-[#5A677D] dark:text-slate-400">
              Marking Scheme
            </div>
            <div className="mt-0.5 font-display text-xl font-extrabold text-[#101B33] dark:text-white">
              +{bp.scoring.correct_marks} / {bp.scoring.incorrect_marks}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-[#F5F7FB] p-3.5 dark:border-slate-800 dark:bg-[#0B1221] tabular-nums">
            <div className="text-[11px] font-semibold uppercase text-[#5A677D] dark:text-slate-400">
              {bp.academic_year} Est. Pool
            </div>
            <div className="mt-0.5 font-display text-xl font-extrabold text-[#101B33] dark:text-white">
              ~{formatCandidatesCompact(bp.total_candidates)}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-[#F5F7FB] p-3.5 dark:border-slate-800 dark:bg-[#0B1221] tabular-nums">
            <div className="text-[11px] font-semibold uppercase text-[#5A677D] dark:text-slate-400">
              Sections &amp; Shifts
            </div>
            <div className="mt-0.5 font-display text-xl font-extrabold text-[#101B33] dark:text-white">
              {bp.subjects.length} Sec · {bp.shifts.length} Shifts
            </div>
          </div>
        </div>
      </section>

      {/* Live Exam-Locked Calculator & Dashboard */}
      <PredictorWorkbench
        initialExams={getStaticExamSummaries()}
        initialDetail={blueprintToDetail(bp)}
        lockedExamId={bp.exam_id}
        hideGuideAndFaq
      />

      <AdSlot slot={ADSENSE_SLOT_HOME} format="horizontal" />

      {/* Contextual Exam-Specific AI Practice Promotion */}
      <section className="no-print rounded-3xl border border-[#6366F1]/30 bg-gradient-to-r from-[#101526] to-[#171D30] p-6 text-white shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-indigo-200">
              <Sparkles className="h-3.5 w-3.5 text-[#8B5CF6]" /> {bp.short_name} AI Practice Studio · ₹49/month
            </span>
            <h2 className="font-display text-xl font-extrabold sm:text-2xl">
              {bp.exam_id === "jee_main"
                ? "Preparing for JEE Main? Generate personalized practice tests."
                : bp.exam_id === "neet_ug"
                ? "Practice Physics, Chemistry and Biology with personalized AI tests."
                : bp.exam_id.startsWith("gate_")
                ? "Generate topic-wise and full-length GATE practice tests."
                : `Generate Up to 10 ${bp.short_name} Mock Tests Daily`}
            </h2>
            <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
              Turn your target {bp.short_name} score into focused practice: generate chapter-wise
              drills, subject tests, and A4 PDF papers with step-by-step solutions for ₹49/month,
              or try a free 5-question sample first without signup.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href={getTestGeneratorPathForExam(bp.exam_id)}
              className="rounded-xl bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] px-4 py-2.5 text-xs font-bold text-white hover:opacity-95"
            >
              Open {bp.short_name} AI Generator
            </Link>
            <Link
              href={`/test-generator/pricing?exam=${encodeURIComponent(bp.exam_id)}`}
              className="rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20"
            >
              Subscribe {bp.short_name} — ₹49/mo
            </Link>
            <Link
              href="/chapters"
              className="rounded-xl border border-white/20 px-3.5 py-2.5 text-xs font-semibold text-indigo-100 hover:bg-white/10"
            >
              Chapter Guides
            </Link>
          </div>
        </div>
      </section>

      {/* SSR Reference Tables for Googlebot & Students */}
      <section className="no-print grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] lg:col-span-6">
          <div className="mb-1.5 inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
            Historical Reference Data (Prior Cycle)
          </div>
          <h2 className="font-display text-lg font-extrabold text-[#101B33] dark:text-white">
            Historical {bp.short_name} Marks vs Rank Benchmarks
          </h2>
          <p className="mt-1 text-xs text-[#5A677D] dark:text-slate-400">
            Prior-cycle score-to-rank reference thresholds scaled to the projected{" "}
            {bp.academic_year} pool (~{formatCandidatesCompact(bp.total_candidates)} aspirants).
            Official {bp.academic_year} ranks depend on actual paper difficulty and turnout.
          </p>

          <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="bg-[#F5F7FB] text-[11px] font-bold uppercase tracking-wider text-[#5A677D] dark:bg-[#16233F] dark:text-slate-300">
                <tr>
                  <th className="px-3.5 py-2.5">Tier</th>
                  <th className="px-3.5 py-2.5">Marks</th>
                  <th className="px-3.5 py-2.5">Percentile</th>
                  <th className="px-3.5 py-2.5 text-right">Approx. AIR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-[#0B1221]">
                {anchors.map((row) => (
                  <tr key={row.label}>
                    <td className="px-3.5 py-2.5 font-semibold text-[#101B33] dark:text-white">
                      {row.label}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono font-bold text-[#3478F6] dark:text-[#4F8BFF]">
                      {row.marks} / {bp.scoring.total_max_marks}
                    </td>
                    <td className="px-3.5 py-2.5 text-[#202B3C] dark:text-slate-300">
                      {row.percentile}%
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-bold text-[#101B33] dark:text-white">
                      ~#{formatRank(row.estimatedAir)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="min-w-0 space-y-6 lg:col-span-6">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33]">
            <h2 className="font-display text-lg font-extrabold text-[#101B33] dark:text-white">
              {bp.short_name} {bp.academic_year} Pattern &amp; Tie-Breaker Order
            </h2>
            <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="bg-[#F5F7FB] text-[11px] font-bold uppercase tracking-wider text-[#5A677D] dark:bg-[#16233F] dark:text-slate-300">
                  <tr>
                    <th className="px-3.5 py-2.5">Section</th>
                    <th className="px-3.5 py-2.5">Range</th>
                    <th className="px-3.5 py-2.5">Weight</th>
                    <th className="px-3.5 py-2.5 text-right">Priority</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-[#0B1221]">
                  {bp.subjects.map((subj) => (
                    <tr key={subj.id}>
                      <td className="px-3.5 py-2.5 font-semibold text-[#101B33] dark:text-white">
                        {subj.label}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[#5A677D] dark:text-slate-300">
                        {subj.min_marks} to {subj.max_marks}
                      </td>
                      <td className="px-3.5 py-2.5 text-[#3478F6] dark:text-[#4F8BFF]">
                        {Math.round(subj.weight * 100)}%
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono font-bold text-[#101B33] dark:text-white">
                        P{subj.tie_breaker_priority}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33]">
            <div className="mb-1 inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
              Historical Reference Cutoffs
            </div>
            <h2 className="font-display text-lg font-extrabold text-[#101B33] dark:text-white">
              {bp.short_name} Prior-Cycle Qualifying Cutoffs
            </h2>
            <p className="mt-1 text-[11px] text-[#5A677D] dark:text-slate-400">
              Historical category percentile benchmarks for guidance only; official{" "}
              {bp.academic_year} cutoffs are published post-exam by {bp.conducting_body}.
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {bp.categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F5F7FB] px-3 py-2 text-xs dark:border-slate-800 dark:bg-[#0B1221] tabular-nums"
                >
                  <span className="font-bold text-[#101B33] dark:text-white">{cat.label}</span>
                  <span className="font-mono font-bold text-[#16A36A]">
                    ~{cat.cutoff_percentile}%ile
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <PredictorFaqSection heading={`${bp.short_name} Rank Predictor FAQs`} faqs={seo.faqs} />

      <PredictorCrossLinks
        allBlueprints={allBlueprints}
        excludeExamIds={[bp.exam_id]}
        includeGateHub={!isGateBranch}
      />
    </div>
  );
}
