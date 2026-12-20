import Link from "next/link";
import { ArrowRight, Layers, ShieldCheck, Sparkles } from "lucide-react";

import { AdSlot } from "@/components/AdSlot";
import { ExamIcon } from "@/components/ExamIcon";
import {
  buildPredictorJsonLd,
  PredictorBreadcrumb,
  PredictorCrossLinks,
  PredictorFaqSection,
} from "@/components/PredictorPageChrome";
import { PredictorWorkbench } from "@/components/PredictorWorkbench";
import { formatCandidatesCompact } from "@/lib/blueprintUtils";
import {
  blueprintToDetail,
  blueprintToSummary,
  getExamPath,
  type ExamSeoBundle,
} from "@/lib/examCatalog";
import { ADSENSE_SLOT_HOME, SITE_URL } from "@/lib/site";
import type { ExamBlueprintConfig } from "@/lib/types";

export function GateHubLandingView({
  branches,
  seo,
  allBlueprints,
}: {
  branches: ExamBlueprintConfig[];
  seo: ExamSeoBundle;
  allBlueprints: ExamBlueprintConfig[];
}) {
  const defaultBranch = branches[0];
  const branchSummaries = branches.map(blueprintToSummary);
  const totalGatePool = branches.reduce((acc, item) => acc + item.total_candidates, 0);
  const pageUrl = `${SITE_URL}${seo.path}`;

  const jsonLd = buildPredictorJsonLd({
    appName: "GATE Rank Predictor",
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

      {/* GATE Hub Hero */}
      <section className="no-print rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#3478F6]/10 px-3 py-1 text-xs font-bold text-[#3478F6] dark:bg-[#4F8BFF]/15 dark:text-[#4F8BFF]">
                <Sparkles className="h-3.5 w-3.5" />
                {defaultBranch.conducting_body} · {defaultBranch.academic_year} Cycle
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-[#16A36A] dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                Free · No Signup or Phone Number Required
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#101B33] text-white dark:bg-[#3478F6]">
                <ExamIcon
                  shortName={defaultBranch.short_name}
                  conductingBody={defaultBranch.conducting_body}
                  description={defaultBranch.description}
                  className="h-5 w-5"
                />
              </span>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#101B33] dark:text-white sm:text-3xl lg:text-4xl">
                GATE Rank Predictor {defaultBranch.academic_year} — CS, ECE &amp; EE
              </h1>
            </div>

            <p className="max-w-3xl text-sm leading-relaxed text-[#5A677D] dark:text-slate-300">
              Switch between Computer Science (CS), Electronics &amp; Communication (ECE), and
              Electrical Engineering (EE) below to estimate P10/P50/P90 All-India Rank, percentile,
              and category qualifying cutoffs out of 100 marks.
            </p>
          </div>

          <Link
            href="/exams"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F5F7FB] px-3.5 py-2 text-xs font-bold text-[#101B33] transition hover:border-[#3478F6] hover:text-[#3478F6] dark:border-slate-700 dark:bg-[#16233F] dark:text-white"
          >
            <Layers className="h-3.5 w-3.5" />
            All Exams
          </Link>
        </div>

        {/* Dedicated Branch Cards */}
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {branches.map((branch) => (
            <Link
              key={branch.exam_id}
              href={getExamPath(branch.exam_id)}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-[#F5F7FB] p-4 transition hover:border-[#3478F6] hover:bg-white dark:border-slate-800 dark:bg-[#0B1221] dark:hover:border-[#4F8BFF]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-base font-extrabold text-[#101B33] group-hover:text-[#3478F6] dark:text-white">
                    {branch.short_name}
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#5A677D] ring-1 ring-slate-200 dark:bg-[#16233F] dark:text-slate-300 dark:ring-slate-700 tabular-nums">
                    ~{formatCandidatesCompact(branch.total_candidates)} Est.
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#5A677D] dark:text-slate-400">
                  {branch.display_name}
                </p>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs font-bold text-[#3478F6] dark:text-[#4F8BFF]">
                <span>Open {branch.short_name} Guide</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Multi-Branch Interactive GATE Calculator */}
      <PredictorWorkbench
        initialExams={branchSummaries}
        initialDetail={blueprintToDetail(defaultBranch)}
        examOptions={branchSummaries}
        hideGuideAndFaq
      />

      <AdSlot slot={ADSENSE_SLOT_HOME} format="horizontal" />

      {/* Contextual GATE CS / ECE / EE AI Test Generator Promotion */}
      <section className="no-print rounded-3xl border border-[#6366F1]/30 bg-gradient-to-r from-[#101526] to-[#171D30] p-6 text-white shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-indigo-200">
              <Sparkles className="h-3.5 w-3.5 text-[#8B5CF6]" /> GATE CS · ECE · EE Mock Generators · ₹49/month per Branch
            </span>
            <h2 className="font-display text-xl font-extrabold sm:text-2xl">
              Generate topic-wise and full-length GATE practice tests.
            </h2>
            <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
              Generate topic-wise Engineering Math, Aptitude, Algorithms, Operating Systems, Signals &amp; Systems, or Electrical Machines papers with NAT tolerance scoring and A4 PDFs.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/gate-cs-test-paper-generator" className="rounded-xl bg-[#3478F6] px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-500">
              GATE CS Generator
            </Link>
            <Link href="/gate-ece-test-paper-generator" className="rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20">
              GATE ECE Generator
            </Link>
            <Link href="/gate-ee-test-paper-generator" className="rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20">
              GATE EE Generator
            </Link>
          </div>
        </div>
      </section>

      {/* Cross-Branch Benchmarks Comparison */}
      <section className="no-print rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="mb-1.5 inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
              Historical Reference (Settled GATE 2026 Baseline)
            </div>
            <h2 className="font-display text-lg font-extrabold text-[#101B33] dark:text-white">
              Historical GATE Marks vs Percentile Benchmarks (CS, ECE, EE)
            </h2>
            <p className="mt-1 text-xs text-[#5A677D] dark:text-slate-400">
              Historical distribution anchors derived from GATE 2026 settled data (CS 2.11L, ECE
              95.8k, EE 65.8k appeared) alongside projected {defaultBranch.academic_year} pools (~
              {formatCandidatesCompact(totalGatePool)} combined out of 100 marks).
            </p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="bg-[#F5F7FB] text-[11px] font-bold uppercase tracking-wider text-[#5A677D] dark:bg-[#16233F] dark:text-slate-300">
              <tr>
                <th className="px-4 py-3">Paper</th>
                <th className="px-4 py-3">{defaultBranch.academic_year} Est. Pool</th>
                <th className="px-4 py-3">Hist. Median</th>
                <th className="px-4 py-3">Hist. Top 10%</th>
                <th className="px-4 py-3">Hist. Top 1%</th>
                <th className="px-4 py-3">Hist. Top 0.1%</th>
                <th className="px-4 py-3 text-right">Calculator</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-[#0B1221]">
              {branches.map((branch) => {
                const dp = branch.distribution_profile;
                return (
                  <tr key={branch.exam_id}>
                    <td className="px-4 py-3 font-bold text-[#101B33] dark:text-white">
                      {branch.short_name}
                    </td>
                    <td className="px-4 py-3 text-[#5A677D] dark:text-slate-300">
                      ~{formatCandidatesCompact(branch.total_candidates)}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-[#101B33] dark:text-white">
                      {dp.median_marks} / 100
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-[#3478F6] dark:text-[#4F8BFF]">
                      {dp.top_10_percent_marks}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-[#16A36A]">
                      {dp.top_1_percent_marks}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-[#101B33] dark:text-white">
                      {dp.top_0_1_percent_marks}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={getExamPath(branch.exam_id)}
                        className="font-bold text-[#3478F6] hover:underline dark:text-[#4F8BFF]"
                      >
                        Open →
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <PredictorFaqSection heading="GATE Rank Predictor FAQs" faqs={seo.faqs} />

      <PredictorCrossLinks
        allBlueprints={allBlueprints}
        excludeExamIds={branches.map((b) => b.exam_id)}
        includeGateHub={false}
      />
    </div>
  );
}
