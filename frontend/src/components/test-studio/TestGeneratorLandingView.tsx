import Link from "next/link";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";

import { PredictorBreadcrumb, PredictorFaqSection } from "@/components/PredictorPageChrome";
import { ReviewedSampleShowcase } from "@/components/test-studio/ReviewedSampleShowcase";
import { TestStudioWorkbench } from "@/components/test-studio/TestStudioWorkbench";
import { TEST_GENERATOR_SEO_SPECS, type TestGeneratorSeoSpec } from "@/lib/testGeneratorSeo";
import { SITE_URL } from "@/lib/site";

export function TestGeneratorLandingView({ spec }: { spec: TestGeneratorSeoSpec }) {
  const pageUrl = `${SITE_URL}/${spec.slug}`;
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: spec.title,
      url: pageUrl,
      applicationCategory: "EducationalApplication",
      operatingSystem: "All",
      offers: {
        "@type": "Offer",
        price: "49",
        priceCurrency: "INR",
      },
      description: spec.description,
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "AI Test Generator", item: `${SITE_URL}/ai-test-paper-generator` },
        { "@type": "ListItem", position: 3, name: spec.h1, item: pageUrl },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: spec.faqs.map((faq) => ({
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
    <main className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <PredictorBreadcrumb currentLabel={spec.h1} />

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-3xl space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#3478F6] dark:bg-blue-950/50 dark:text-blue-300">
              <Sparkles className="h-3.5 w-3.5" /> ExamRank Test Studio · 2027 Preparation
            </span>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#101B33] sm:text-4xl dark:text-white">
              {spec.h1}
            </h1>
            <p className="text-sm leading-relaxed text-[#5A677D] dark:text-slate-300">
              {spec.description}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href={spec.rankPredictorHref}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F5F7FB] px-3.5 py-2 text-xs font-bold text-[#101B33] hover:border-[#3478F6] dark:border-slate-700 dark:bg-[#16233F] dark:text-white"
            >
              {spec.rankPredictorLabel} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            {spec.collegePredictorHref && spec.collegePredictorLabel && (
              <Link
                href={spec.collegePredictorHref}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200"
              >
                {spec.collegePredictorLabel} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>

        <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
          {spec.highlights.map((item) => (
            <li
              key={item}
              className="flex items-start gap-2 rounded-xl bg-[#F5F7FB] p-3 text-xs text-[#202B3C] dark:bg-slate-900/70 dark:text-slate-200"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A36A]" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Interactive Multi-Step Test Paper Builder & Demo Runner (Auto-Preselected Exam) */}
      <TestStudioWorkbench
        initialExamCode={spec.examCode}
        lockInitialExam={spec.slug !== "ai-test-paper-generator"}
      />

      {/* Reviewed Sample Questions & Exam Guide */}
      {spec.educationalGuide ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111C33]">
          <h2 className="text-lg font-extrabold text-[#101B33] dark:text-white">
            Exam Pattern Strategy &amp; Question Quality Workflow
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#5A677D] dark:text-slate-300">
            {spec.educationalGuide}
          </p>
        </section>
      ) : null}

      <ReviewedSampleShowcase
        examName={spec.h1}
        examCode={spec.examCode}
        sampleQuestions={spec.sampleQuestions}
        compact
      />

      {/* Public Exam Test Generator Directory */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111C33]">
        <h2 className="text-base font-bold text-[#101B33] dark:text-white">
          AI Test Paper Generators for All Supported Examinations
        </h2>
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {TEST_GENERATOR_SEO_SPECS.filter((s) => s.slug !== spec.slug).map((s) => (
            <Link
              key={s.slug}
              href={`/${s.slug}`}
              className="rounded-xl border border-slate-200 bg-[#F5F7FB] px-3.5 py-2.5 text-xs font-semibold text-[#101B33] hover:border-[#3478F6] hover:text-[#3478F6] dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200"
            >
              {s.h1}
            </Link>
          ))}
        </div>
      </section>

      <PredictorFaqSection heading={`${spec.h1} — Frequently Asked Questions`} faqs={spec.faqs} />
    </main>
  );
}
