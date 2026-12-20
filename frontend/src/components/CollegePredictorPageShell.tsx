import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Building2, CheckCircle2, HelpCircle, Sparkles } from "lucide-react";

import { CollegePredictorWorkbench } from "@/components/CollegePredictorWorkbench";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { getTestGeneratorPathForExam } from "@/lib/testGeneratorSeo";
import type { ExamCollegeCode } from "@/lib/types";

interface FaqItem {
  question: string;
  answer: string;
}

interface CollegePredictorPageShellProps {
  defaultExam: ExamCollegeCode;
  lockExam?: boolean;
  canonicalPath: string;
  badgeText: string;
  h1: string;
  lead: string;
  highlights: string[];
  faqs: FaqItem[];
}

export function CollegePredictorPageShell({
  defaultExam,
  lockExam = false,
  canonicalPath,
  badgeText,
  h1,
  lead,
  highlights,
  faqs,
}: CollegePredictorPageShellProps) {
  const pageUrl = `${SITE_URL}${canonicalPath}`;

  const webAppJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: h1,
    url: pageUrl,
    applicationCategory: "EducationalApplication",
    operatingSystem: "Any",
    isAccessibleForFree: true,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "INR",
    },
    provider: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
    },
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      {
        "@type": "ListItem",
        position: 2,
        name: "College Predictor",
        item: `${SITE_URL}/college-predictor`,
      },
      ...(canonicalPath !== "/college-predictor"
        ? [{ "@type": "ListItem", position: 3, name: h1, item: pageUrl }]
        : []),
    ],
  };

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  return (
    <div className="space-y-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([webAppJsonLd, breadcrumbJsonLd, faqJsonLd]),
        }}
      />

      {/* Hero Header */}
      <header className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-slate-800 dark:bg-[#111C33]">
        <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-2 text-xs text-[#5A677D] dark:text-slate-400">
          <Link href="/" className="hover:text-[#3478F6]">Home</Link>
          <span>/</span>
          <Link href="/college-predictor" className="hover:text-[#3478F6]">College Predictor</Link>
          {canonicalPath !== "/college-predictor" ? (
            <>
              <span>/</span>
              <span className="font-semibold text-[#101B33] dark:text-white">{badgeText}</span>
            </>
          ) : null}
        </nav>

        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#3478F6]/10 px-3 py-1 text-xs font-bold text-[#3478F6] dark:text-[#4F8BFF]">
          <Building2 className="h-3.5 w-3.5" />
          {badgeText}
        </div>

        <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-[#101B33] sm:text-4xl dark:text-white">
          {h1}
        </h1>
        <p className="mt-2.5 max-w-3xl text-sm leading-relaxed text-[#5A677D] sm:text-base dark:text-slate-300">
          {lead}
        </p>

        <div className="mt-4 flex flex-wrap gap-3">
          {highlights.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5F7FB] px-3 py-1.5 text-xs font-semibold text-[#101B33] dark:bg-[#0B1221] dark:text-slate-200"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-[#16A36A]" />
              {item}
            </span>
          ))}
        </div>

        {/* Dedicated Route Links */}
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 text-xs dark:border-slate-800">
          <span className="font-semibold text-[#5A677D] dark:text-slate-400">Quick Switch:</span>
          {[
            { href: "/college-predictor", label: "All Exams Hub" },
            { href: "/jee-main-college-predictor", label: "JEE Main (NIT/IIIT/GFTI)" },
            { href: "/jee-advanced-college-predictor", label: "JEE Advanced (IITs)" },
            { href: "/neet-college-predictor", label: "NEET UG (MBBS/BDS)" },
          ].map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                canonicalPath === link.href
                  ? "bg-[#101B33] text-white dark:bg-[#3478F6]"
                  : "bg-[#F5F7FB] text-[#202B3C] hover:bg-slate-200/70 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              {link.label}
            </Link>
          ))}
        </div>
      </header>

      {/* Interactive Workbench */}
      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111C33]" />
        }
      >
        <CollegePredictorWorkbench defaultExam={defaultExam} lockExam={lockExam} />
      </Suspense>

      {/* Contextual AI Practice CTA for College Aspirants */}
      <section className="no-print rounded-3xl border border-[#6366F1]/30 bg-gradient-to-r from-[#101526] to-[#171D30] p-6 text-white shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-indigo-200">
              <Sparkles className="h-3.5 w-3.5 text-[#8B5CF6]" /> ExamRank AI Studio · ₹49/month per Exam
            </span>
            <h2 className="font-display text-xl font-extrabold sm:text-2xl">
              Prepare for your target college with personalized practice.
            </h2>
            <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
              Generate up to 10 custom mock tests every day targeting weak chapters, solve worked
              numericals, and aim higher before next counselling.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href={getTestGeneratorPathForExam(defaultExam)}
              className="rounded-xl bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] px-4 py-2.5 text-xs font-bold text-white hover:opacity-95"
            >
              Try Free 5-Q Sample
            </Link>
            <Link
              href={`/test-generator/pricing?exam=${encodeURIComponent(defaultExam)}`}
              className="rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20"
            >
              Unlock AI Pro (₹49/mo)
            </Link>
          </div>
        </div>
      </section>

      {/* Related Rank Predictors */}
      <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-3 dark:border-slate-800 dark:bg-[#111C33]">
        <div>
          <h2 className="text-sm font-bold text-[#101B33] dark:text-white">Need a Rank Estimate First?</h2>
          <p className="mt-1 text-xs text-[#5A677D] dark:text-slate-400">
            Don&apos;t have your final scorecard yet? Estimate your expected CRL &amp; Category Rank from raw marks first.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2 sm:justify-end">
          <Link
            href="/jee-main-rank-predictor"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-[#101B33] hover:border-[#3478F6] hover:text-[#3478F6] dark:border-slate-700 dark:text-slate-200"
          >
            JEE Main Rank Predictor <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/jee-advanced-rank-predictor"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-[#101B33] hover:border-[#3478F6] hover:text-[#3478F6] dark:border-slate-700 dark:text-slate-200"
          >
            JEE Advanced Rank Predictor <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/neet-rank-predictor"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-[#101B33] hover:border-[#3478F6] hover:text-[#3478F6] dark:border-slate-700 dark:text-slate-200"
          >
            NEET UG Rank Predictor <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>

      {/* Descriptive SSR Methodology & Quota Rules (Search + User Clarity) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111C33]">
        <h2 className="text-lg font-extrabold text-[#101B33] dark:text-white">
          Counselling Methodology, Quota Rules &amp; Official Data Sources
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-[#5A677D] sm:text-sm dark:text-slate-300">
          Every college recommendation is evaluated deterministically against multi-year official opening and closing ranks published by participating counselling authorities, matching your exact examination, counselling authority, category, PwD status, gender pool, and quota eligibility.
        </p>

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-slate-100 bg-[#F5F7FB] p-4 dark:border-slate-800 dark:bg-[#0B1221]">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#101B33] dark:text-white">
              Rank Type &amp; Quota Matching
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#5A677D] dark:text-slate-300">
              <li>
                <strong>JoSAA Engineering:</strong> OPEN seats compare your CRL Rank; EWS, OBC-NCL, SC, ST, and PwD seats compare your Category Rank. IIT programmes apply All-India (AI) quota strictly without NIT-style Home State quotas.
              </li>
              <li>
                <strong>CSAB Special:</strong> All categories for NITs, IIITs, and GFTIs are evaluated on CRL Rank.
              </li>
              <li>
                <strong>MCC NEET UG:</strong> Evaluates 15% AIQ, 100% Open Seat (AIIMS/BHU/JIPMER), DU/IP Delhi domicile, JIPMER Puducherry UT, AMU, Jamia, ESIC-IP, and Deemed seats independently using NEET All-India Rank.
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-slate-100 bg-[#F5F7FB] p-4 dark:border-slate-800 dark:bg-[#0B1221]">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#16A36A]">
              Admission Likelihood Bands
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#5A677D] dark:text-slate-300">
              <li>
                <strong>Safe (Green):</strong> Your applicable rank is ahead of historical Opening Rank or comfortably inside multi-year Closing Ranks.
              </li>
              <li>
                <strong>Moderate (Amber):</strong> Your rank lies near recent Closing Ranks or within multi-year cutoff fluctuation.
              </li>
              <li>
                <strong>Ambitious (Orange):</strong> Your rank sits slightly beyond recent Closing Ranks but remains a reach option under historical variation. These bands are deterministic rank-ratio heuristics, not calibrated allotment probabilities.
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-slate-100 bg-[#F5F7FB] p-4 dark:border-slate-800 dark:bg-[#0B1221]">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#3478F6]">
              Verified Provenance Policy
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#5A677D] dark:text-slate-300">
              Official records are ingested from JoSAA (josaa.nic.in), CSAB Special (csab.nic.in), MCC DGHS (mcc.nic.in), and NIRF 2025 rankings and UG median placement reports (nirfindia.org). Missing annual fees, placements, or unimported State Medical Quota datasets are explicitly marked <em>Data unavailable</em> rather than estimated.
            </p>
          </div>
        </div>
      </section>

      {/* FAQs */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#111C33]">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#101B33] dark:text-white">
          <HelpCircle className="h-5 w-5 text-[#3478F6]" />
          Frequently Asked Questions
        </h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {faqs.map((faq) => (
            <div
              key={faq.question}
              className="rounded-xl border border-slate-100 bg-[#F5F7FB] p-4 dark:border-slate-800 dark:bg-[#0B1221]"
            >
              <h3 className="text-sm font-bold text-[#101B33] dark:text-white">{faq.question}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5A677D] dark:text-slate-300">
                {faq.answer}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
