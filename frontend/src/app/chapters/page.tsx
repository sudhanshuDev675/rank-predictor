import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpenCheck } from "lucide-react";

import { CHAPTER_PRACTICE_SPECS } from "@/lib/chapterCatalog";
import { buildStaticPageMetadata } from "@/lib/site";

export const metadata: Metadata = buildStaticPageMetadata({
  title: "High-Weightage Chapter Practice Guides — JEE, NEET & GATE",
  description:
    "Focused chapter-wise practice guides, core formulas, sample solved problems, and mock test links for JEE, NEET UG, and GATE preparation.",
  path: "/chapters",
});

export default function ChaptersIndexPage() {
  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#3478F6] dark:bg-blue-950/50 dark:text-blue-300">
          <BookOpenCheck className="h-3.5 w-3.5" /> Syllabus Chapter Practice Library
        </span>
        <h1 className="mt-3 font-display text-2xl font-extrabold text-[#101B33] dark:text-white sm:text-4xl">
          Chapter-Wise Practice Guides for JEE, NEET &amp; GATE
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-[#5A677D] dark:text-slate-300">
          Explore high-weightage concepts, reviewed sample problems with KaTeX solutions, common traps,
          and one-click AI mock test generation for ₹49/month per exam (up to 10 tests daily).
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CHAPTER_PRACTICE_SPECS.map((ch) => (
          <Link
            key={ch.slug}
            href={`/chapters/${ch.slug}`}
            className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-[#3478F6] dark:border-slate-800 dark:bg-[#111C33]"
          >
            <div>
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-[#3478F6]">{ch.examName}</span>
                <span className="rounded bg-[#F5F7FB] px-2 py-0.5 text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                  {ch.subjectName}
                </span>
              </div>
              <h2 className="mt-2 text-base font-extrabold text-[#101B33] group-hover:text-[#3478F6] dark:text-white">
                {ch.chapterName}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5A677D] dark:text-slate-300">
                {ch.description}
              </p>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-bold text-[#3478F6] dark:border-slate-800">
              <span>Study Guide &amp; Sample Q</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
