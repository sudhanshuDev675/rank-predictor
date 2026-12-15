import Link from "next/link";
import { ArrowRight, CheckCircle2, ChevronRight } from "lucide-react";

import { GATE_HUB_SLUG, getExamPath, type ExamFaqEntry } from "@/lib/examCatalog";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import type { ExamBlueprintConfig } from "@/lib/types";

export function buildPredictorJsonLd({
  appName,
  pageUrl,
  description,
  breadcrumbLabel,
  faqs,
}: {
  appName: string;
  pageUrl: string;
  description: string;
  breadcrumbLabel: string;
  faqs: ExamFaqEntry[];
}) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: `${appName} — ${SITE_NAME}`,
      url: pageUrl,
      applicationCategory: "EducationalApplication",
      operatingSystem: "Any",
      description,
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
          name: breadcrumbLabel,
          item: pageUrl,
        },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqs.map((faq) => ({
        "@type": "Question",
        name: faq.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: faq.answer,
        },
      })),
    },
  ];
}

export function PredictorBreadcrumb({ currentLabel }: { currentLabel: string }) {
  return (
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
      <span className="text-[#101B33] dark:text-white">{currentLabel}</span>
    </nav>
  );
}

export function PredictorFaqSection({
  heading,
  faqs,
}: {
  heading: string;
  faqs: ExamFaqEntry[];
}) {
  return (
    <section className="no-print rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-8">
      <h2 className="font-display text-xl font-extrabold text-[#101B33] dark:text-white">
        {heading}
      </h2>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {faqs.map((faq) => (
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
  );
}

export function PredictorCrossLinks({
  allBlueprints,
  excludeExamIds = [],
  includeGateHub = true,
}: {
  allBlueprints: ExamBlueprintConfig[];
  excludeExamIds?: string[];
  includeGateHub?: boolean;
}) {
  const excluded = new Set(excludeExamIds);
  const siblingBlueprints = allBlueprints.filter((item) => !excluded.has(item.exam_id));

  return (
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
        {includeGateHub ? (
          <Link
            href={`/${GATE_HUB_SLUG}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#3478F6]/30 bg-[#3478F6]/8 px-3.5 py-2 text-xs font-bold text-[#101B33] transition hover:border-[#3478F6] hover:bg-white hover:text-[#3478F6] dark:border-[#4F8BFF]/40 dark:bg-[#16233F] dark:text-slate-100"
          >
            <span>GATE All Branches</span>
            <span className="text-[10px] font-medium text-[#5A677D] dark:text-slate-400">
              (CS / ECE / EE)
            </span>
          </Link>
        ) : null}

        {siblingBlueprints.map((item) => (
          <Link
            key={item.exam_id}
            href={getExamPath(item.exam_id)}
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
  );
}
