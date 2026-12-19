import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, BookOpenCheck, CheckCircle2, ShieldAlert, Sparkles } from "lucide-react";

import { MathText } from "@/components/test-studio/MathText";
import { CHAPTER_PRACTICE_SPECS, getChapterPracticeBySlug } from "@/lib/chapterCatalog";
import { buildStaticPageMetadata, SITE_URL } from "@/lib/site";

export const dynamicParams = false;

export function generateStaticParams() {
  return CHAPTER_PRACTICE_SPECS.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const spec = getChapterPracticeBySlug(slug);
  if (!spec) {
    return { title: "Chapter Practice Guide", robots: { index: false, follow: false } };
  }
  return buildStaticPageMetadata({
    title: spec.title,
    description: spec.description,
    path: `/chapters/${spec.slug}`,
  });
}

export default async function ChapterPracticeDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const spec = getChapterPracticeBySlug(slug);
  if (!spec) notFound();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Chapters", item: `${SITE_URL}/chapters` },
      { "@type": "ListItem", position: 3, name: spec.chapterName, item: `${SITE_URL}/chapters/${spec.slug}` },
    ],
  };

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-8">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <Link href="/chapters" className="text-[#3478F6] hover:underline">
            Chapters
          </Link>
          <span className="text-slate-400">/</span>
          <span className="text-[#5A677D] dark:text-slate-300">
            {spec.examName} · {spec.subjectName}
          </span>
        </div>

        <h1 className="mt-3 font-display text-2xl font-extrabold text-[#101B33] dark:text-white sm:text-4xl">
          {spec.chapterName}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#5A677D] dark:text-slate-300">
          {spec.description} <strong>Exam Relevance:</strong> {spec.weightageNote}
        </p>

        <div className="mt-5 flex flex-wrap gap-2.5">
          <Link
            href={`/test-studio?exam=${encodeURIComponent(spec.examCode)}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#3478F6] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#2563EB]"
          >
            <Sparkles className="h-3.5 w-3.5" /> Practice {spec.chapterName} Tests (₹49/mo · 10/Day)
          </Link>
          <Link
            href={spec.predictorHref}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F5F7FB] px-4 py-2.5 text-xs font-bold text-[#101B33] hover:border-[#3478F6] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            Open Free {spec.examName} Rank Predictor <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href={spec.generatorHref}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-[#101B33] hover:border-[#3478F6] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            {spec.examName} AI Test Studio
          </Link>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111C33]">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#101B33] dark:text-white">
            <BookOpenCheck className="h-4 w-4 text-[#16A36A]" /> Core Syllabus Focus Areas
          </h2>
          <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-[#202B3C] dark:text-slate-200">
            {spec.keyConcepts.map((concept) => (
              <li key={concept} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A36A]" />
                <span>
                  <MathText text={concept} />
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111C33]">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#101B33] dark:text-white">
            <ShieldAlert className="h-4 w-4 text-amber-600" /> Frequent Student Mistakes to Watch
          </h2>
          <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-[#202B3C] dark:text-slate-200">
            {spec.commonPitfalls.map((pitfall) => (
              <li key={pitfall} className="rounded-xl bg-amber-50/70 p-3 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
                <MathText text={pitfall} />
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Reviewed Chapter Sample Question */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111C33]">
        <div className="text-xs font-bold uppercase tracking-wider text-[#3478F6]">
          Reviewed Chapter Sample Problem
        </div>
        <div className="mt-2 text-sm leading-relaxed text-[#101B33] dark:text-slate-100">
          <MathText text={spec.sampleQuestion.questionText} />
        </div>
        {spec.sampleQuestion.options ? (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {spec.sampleQuestion.options.map((opt) => (
              <div
                key={opt.key}
                className="rounded-xl border border-slate-200 bg-[#F5F7FB] px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <strong className="mr-1.5 text-[#3478F6]">({opt.key})</strong>
                <MathText text={opt.text} />
              </div>
            ))}
          </div>
        ) : null}
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-100">
          <div className="font-bold text-[#16A36A] dark:text-emerald-300">
            Verified Answer: {spec.sampleQuestion.answerLabel}
          </div>
          <div className="mt-1 leading-relaxed">
            <MathText text={spec.sampleQuestion.solutionText} />
          </div>
        </div>
      </section>
    </main>
  );
}
