import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CheckCircle2, ChevronRight, Layers, ShieldCheck, Sparkles } from "lucide-react";

import { AdSlot } from "@/components/AdSlot";
import { ExamIcon } from "@/components/ExamIcon";
import { PredictorWorkbench } from "@/components/PredictorWorkbench";
import { formatCandidatesCompact, formatRank } from "@/lib/blueprintUtils";
import { buildCalibratedCurvePoints } from "@/lib/distributionUtils";
import {
  blueprintToDetail,
  buildExamSeoBundle,
  examIdToSlug,
  getAllStaticBlueprints,
  getStaticBlueprintBySlug,
  getStaticExamSummaries,
} from "@/lib/examCatalog";
import { ADSENSE_SLOT_HOME, SITE_NAME, SITE_URL } from "@/lib/site";

export const dynamicParams = true;

export function generateStaticParams() {
  return getAllStaticBlueprints().map((bp) => ({
    slug: examIdToSlug(bp.exam_id),
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const bp = getStaticBlueprintBySlug(slug);
  if (!bp) {
    return {
      title: "Exam Rank Predictor",
      robots: { index: false, follow: false },
    };
  }

  const seo = buildExamSeoBundle(bp);
  const canonicalPath = `/exams/${seo.slug}`;
  const ogImageUrl = `${canonicalPath}/opengraph-image`;
  const socialTitle = `${seo.title} | ${SITE_NAME}`;

  return {
    title: seo.title,
    description: seo.description,
    keywords: seo.keywords,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: "website",
      locale: "en_IN",
      url: `${SITE_URL}${canonicalPath}`,
      siteName: SITE_NAME,
      title: socialTitle,
      description: seo.description,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: `${bp.short_name} Rank Predictor ${bp.academic_year} — ${SITE_NAME}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description: seo.description,
      images: [ogImageUrl],
    },
  };
}

export default async function ExamLandingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const bp = getStaticBlueprintBySlug(slug);
  if (!bp) {
    notFound();
  }

  const seo = buildExamSeoBundle(bp);
  const allBlueprints = getAllStaticBlueprints();
  const siblingBlueprints = allBlueprints.filter((item) => item.exam_id !== bp.exam_id);
  const { anchors } = buildCalibratedCurvePoints(bp, 12);
  const pageUrl = `${SITE_URL}/exams/${seo.slug}`;

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: `${bp.short_name} Rank Predictor — ${SITE_NAME}`,
      url: pageUrl,
      applicationCategory: "EducationalApplication",
      operatingSystem: "Any",
      description: seo.description,
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "INR",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Home",
          item: `${SITE_URL}/`,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "All Exams",
          item: `${SITE_URL}/exams`,
        },
        {
          "@type": "ListItem",
          position: 3,
          name: `${bp.short_name} Rank Predictor`,
          item: pageUrl,
        },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: seo.faqs.map((faq) => ({
        "@type": "Question",
        name: faq.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: faq.answer,
        },
      })),
    },
  ];

  return (
    <div className="space-y-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Breadcrumb Navigation */}
      <nav
        aria-label="Breadcrumb"
        className="no-print flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#5A677D] dark:text-slate-400"
      >
        <Link href="/" className="hover:text-[#3478F6]">
          Home
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link href="/exams" className="hover:text-[#3478F6]">
          All Exams
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="text-[#101B33] dark:text-white">{bp.short_name} Rank Predictor</span>
      </nav>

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
                {bp.short_name} Rank Predictor {bp.academic_year}
              </h1>
            </div>

            <p className="max-w-3xl text-sm leading-relaxed text-[#5A677D] dark:text-slate-300">
              {bp.description} Enter section-wise marks or upload your official response sheet below
              to estimate Best-Case (P10), Expected (P50), and Conservative (P90) ranks.
            </p>
          </div>

          <Link
            href="/exams"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F5F7FB] px-3.5 py-2 text-xs font-bold text-[#101B33] transition hover:border-[#3478F6] hover:text-[#3478F6] dark:border-slate-700 dark:bg-[#16233F] dark:text-white"
          >
            <Layers className="h-3.5 w-3.5" />
            Switch Exam
          </Link>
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
              Candidate Pool
            </div>
            <div className="mt-0.5 font-display text-xl font-extrabold text-[#101B33] dark:text-white">
              {formatCandidatesCompact(bp.total_candidates)}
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

      {/* SSR Reference Tables for Googlebot & Students */}
      <section className="no-print grid gap-6 lg:grid-cols-12">
        {/* Marks vs Percentile & AIR Reference */}
        <div className="min-w-0 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] lg:col-span-6">
          <h2 className="font-display text-lg font-extrabold text-[#101B33] dark:text-white">
            {bp.short_name} {bp.academic_year} Marks vs Rank Benchmarks
          </h2>
          <p className="mt-1 text-xs text-[#5A677D] dark:text-slate-400">
            Calibrated reference thresholds mapping raw marks to expected All-India Rank ranges across {formatCandidatesCompact(bp.total_candidates)} aspirants.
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

        {/* Section Weights & Category Cutoffs */}
        <div className="min-w-0 space-y-6 lg:col-span-6">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33]">
            <h2 className="font-display text-lg font-extrabold text-[#101B33] dark:text-white">
              {bp.short_name} Section Breakdown &amp; Tie-Breaker Order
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
            <h2 className="font-display text-lg font-extrabold text-[#101B33] dark:text-white">
              {bp.short_name} Category Qualifying Cutoffs
            </h2>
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

      {/* Exam-Specific SEO FAQ Section */}
      <section className="no-print rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-8">
        <h2 className="font-display text-xl font-extrabold text-[#101B33] dark:text-white">
          {bp.short_name} Rank Predictor FAQs
        </h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {seo.faqs.map((faq) => (
            <div
              key={faq.question}
              className="rounded-2xl border border-slate-200 bg-[#F5F7FB]/70 p-4 dark:border-slate-800 dark:bg-[#0B1221]"
            >
              <h3 className="flex items-start gap-2 text-sm font-bold text-[#101B33] dark:text-white">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A36A]" />
                <span>{faq.question}</span>
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#5A677D] dark:text-slate-300">
                {faq.answer}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Cross-Links to Sibling Exam Calculators */}
      <section className="no-print rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold text-[#101B33] dark:text-white">
            Explore Other Exam Rank Predictors
          </h2>
          <Link
            href="/exams"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#3478F6] hover:underline"
          >
            View All {allBlueprints.length} Exams
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {siblingBlueprints.map((item) => (
            <Link
              key={item.exam_id}
              href={`/exams/${examIdToSlug(item.exam_id)}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F5F7FB] px-3.5 py-2 text-xs font-bold text-[#101B33] transition hover:border-[#3478F6] hover:bg-white hover:text-[#3478F6] dark:border-slate-700 dark:bg-[#16233F] dark:text-slate-200"
            >
              <span>{item.short_name}</span>
              <span className="text-[10px] font-medium text-[#5A677D] dark:text-slate-400">
                ({item.scoring.total_max_marks})
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
