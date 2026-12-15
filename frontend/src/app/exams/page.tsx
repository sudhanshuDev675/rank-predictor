import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ShieldCheck, Sparkles } from "lucide-react";

import { ExamIcon } from "@/components/ExamIcon";
import { formatCandidatesCompact } from "@/lib/blueprintUtils";
import {
  GATE_HUB_SLUG,
  getAllStaticBlueprints,
  getExamPath,
  getGateBranchBlueprints,
} from "@/lib/examCatalog";
import { buildStaticPageMetadata, SITE_NAME, SITE_URL } from "@/lib/site";

const directoryMetadata = buildStaticPageMetadata({
  title: "All Competitive Exam Predictors 2027",
  description:
    "Explore free rank and percentile calculators for JEE Main, JEE Advanced, NEET UG, GATE (CS, ECE, EE), CAT, CLAT, CUET, UPSC Prelims, UGC NET & SSC CGL.",
  path: "/exams",
});

export const metadata: Metadata = {
  ...directoryMetadata,
  title: {
    absolute: `All Competitive Exam Predictors 2027 - ${SITE_NAME}`,
  },
};

export default function AllExamsDirectoryPage() {
  const blueprints = getAllStaticBlueprints();
  const gateBranches = getGateBranchBlueprints();

  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${SITE_NAME} Supported Competitive Exam Calculators`,
    itemListElement: [
      ...(gateBranches.length > 0
        ? [
            {
              "@type": "ListItem",
              position: 1,
              name: "GATE Rank Predictor (CS, ECE, EE)",
              url: `${SITE_URL}/${GATE_HUB_SLUG}`,
            },
          ]
        : []),
      ...blueprints.map((bp, idx) => ({
        "@type": "ListItem",
        position: (gateBranches.length > 0 ? 2 : 1) + idx,
        name: `${bp.short_name} Rank Predictor`,
        url: `${SITE_URL}${getExamPath(bp.exam_id)}`,
      })),
    ],
  };

  return (
    <div className="space-y-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJsonLd) }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#101B33] shadow-2xs transition hover:border-[#3478F6] hover:text-[#3478F6] dark:border-slate-700 dark:bg-[#111C33] dark:text-slate-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Home
        </Link>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-[#16A36A] dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          Free · No Registration Required
        </span>
      </div>

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#3478F6]/10 px-3 py-1 text-xs font-bold text-[#3478F6] dark:bg-[#4F8BFF]/15 dark:text-[#4F8BFF]">
          <Sparkles className="h-3.5 w-3.5" />
          {blueprints.length} Dedicated Exam Calculators
        </span>
        <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-[#101B33] dark:text-white sm:text-3xl">
          All Competitive Exam Rank &amp; Percentile Predictors
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#5A677D] dark:text-slate-300">
          Open any dedicated exam page below to calculate expected All-India Rank (P10 / P50 / P90),
          shift-normalized scores, category cutoffs, and marks-vs-rank benchmarks tailored to that
          examination.
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {gateBranches.length > 0 ? (
            <Link
              href={`/${GATE_HUB_SLUG}`}
              className="group flex flex-col justify-between rounded-2xl border border-[#3478F6]/35 bg-[#3478F6]/5 p-5 transition hover:-translate-y-0.5 hover:border-[#3478F6] hover:bg-white hover:shadow-sm dark:border-[#4F8BFF]/40 dark:bg-[#16233F]/70 dark:hover:border-[#4F8BFF]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#3478F6] text-white">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#3478F6] ring-1 ring-[#3478F6]/25 dark:bg-[#111C33] dark:text-[#4F8BFF]">
                    Multi-Branch Hub
                  </span>
                </div>

                <h2 className="mt-3.5 font-display text-base font-extrabold text-[#101B33] group-hover:text-[#3478F6] dark:text-white">
                  GATE Rank Predictor ({gateBranches[0]?.academic_year ?? 2027})
                </h2>
                <p className="mt-1 text-xs font-medium text-[#5A677D] dark:text-slate-400">
                  Graduate Aptitude Test in Engineering · CS, ECE &amp; EE
                </p>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#5A677D] dark:text-slate-300">
                  Unified GATE calculator with live switching between Computer Science, Electronics,
                  and Electrical papers plus side-by-side cutoff benchmarks.
                </p>
              </div>

              <div className="mt-4 space-y-3 border-t border-slate-200/70 pt-3 dark:border-slate-800">
                <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold text-[#202B3C] dark:text-slate-300 tabular-nums">
                  <span className="rounded-md bg-white px-2 py-0.5 ring-1 ring-slate-200/80 dark:bg-[#16233F] dark:ring-slate-700">
                    CS · ECE · EE
                  </span>
                  <span className="rounded-md bg-white px-2 py-0.5 ring-1 ring-slate-200/80 dark:bg-[#16233F] dark:ring-slate-700">
                    Max 100
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs font-bold text-[#3478F6] dark:text-[#4F8BFF]">
                  <span>Open GATE Rank Predictor</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </div>
              </div>
            </Link>
          ) : null}

          {blueprints.map((bp) => {
            const targetPath = getExamPath(bp.exam_id);
            return (
              <Link
                key={bp.exam_id}
                href={targetPath}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-[#F5F7FB]/70 p-5 transition hover:-translate-y-0.5 hover:border-[#3478F6] hover:bg-white hover:shadow-sm dark:border-slate-800 dark:bg-[#0B1221] dark:hover:border-[#4F8BFF]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#101B33] text-white transition group-hover:bg-[#3478F6] dark:bg-[#16233F]">
                      <ExamIcon
                        shortName={bp.short_name}
                        conductingBody={bp.conducting_body}
                        description={bp.description}
                        className="h-4 w-4"
                      />
                    </span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#5A677D] ring-1 ring-slate-200 dark:bg-[#16233F] dark:text-slate-300 dark:ring-slate-700">
                      {bp.conducting_body}
                    </span>
                  </div>

                  <h2 className="mt-3.5 font-display text-base font-extrabold text-[#101B33] group-hover:text-[#3478F6] dark:text-white">
                    {bp.short_name} Rank Predictor ({bp.academic_year})
                  </h2>
                  <p className="mt-1 text-xs font-medium text-[#5A677D] dark:text-slate-400">
                    {bp.display_name}
                  </p>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#5A677D] dark:text-slate-300">
                    {bp.description}
                  </p>
                </div>

                <div className="mt-4 space-y-3 pt-3 border-t border-slate-200/70 dark:border-slate-800">
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold text-[#202B3C] dark:text-slate-300 tabular-nums">
                    <span className="rounded-md bg-white px-2 py-0.5 ring-1 ring-slate-200/80 dark:bg-[#16233F] dark:ring-slate-700">
                      Max {bp.scoring.total_max_marks}
                    </span>
                    <span className="rounded-md bg-white px-2 py-0.5 ring-1 ring-slate-200/80 dark:bg-[#16233F] dark:ring-slate-700">
                      +{bp.scoring.correct_marks} / {bp.scoring.incorrect_marks}
                    </span>
                    <span className="rounded-md bg-white px-2 py-0.5 ring-1 ring-slate-200/80 dark:bg-[#16233F] dark:ring-slate-700">
                      ~{formatCandidatesCompact(bp.total_candidates)} Pool
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs font-bold text-[#3478F6] dark:text-[#4F8BFF]">
                    <span>Open {bp.short_name} Calculator</span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
