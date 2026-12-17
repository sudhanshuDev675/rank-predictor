import Link from "next/link";
import { ShieldCheck } from "lucide-react";

import { TestStudioWorkbench } from "@/components/test-studio/TestStudioWorkbench";
import { buildStaticPageMetadata } from "@/lib/site";

export const metadata = buildStaticPageMetadata({
  title: "ExamRank Test Studio — AI Test Paper Generator",
  description:
    "Generate verified practice tests, chapter-wise drills, mock exams, answer keys, solutions and A4 PDFs for JEE, NEET, GATE, CAT, CLAT, UPSC & CUET.",
  path: "/test-studio",
});

export default function TestStudioPage() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-[#3478F6] dark:bg-blue-950/50 dark:text-blue-300">
            <ShieldCheck className="h-3.5 w-3.5" /> ExamRank Test Studio · Student Edition
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#101B33] sm:text-3xl dark:text-white">
            AI Test Paper Generator & Printable A4 Studio
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#5A677D] dark:text-slate-300">
            Build validated question papers, switch between Paper Sets A–D, export clean A4 PDFs with KaTeX math, or attempt online mock exams.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/test-studio/dashboard"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#101B33] hover:bg-slate-50 dark:border-slate-700 dark:bg-[#111C33] dark:text-white"
          >
            Student Dashboard
          </Link>
          <Link
            href="/test-generator/pricing"
            className="rounded-xl bg-[#101B33] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-[#3478F6]"
          >
            ExamRank AI Pro — ₹49/mo
          </Link>
        </div>
      </div>

      <TestStudioWorkbench />
    </main>
  );
}
