import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookMarked,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  Monitor,
  Sliders,
  Sparkles,
  Target,
} from "lucide-react";

export function ProductBentoShowcase({
  selectedExamCode,
  onTryFreeDemo,
}: {
  selectedExamCode: string;
  onTryFreeDemo: () => void;
}) {
  return (
    <section
      aria-label="ExamRank AI Platform Capabilities"
      className="no-print space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#6366F1]/25 bg-[#6366F1]/10 px-3 py-1 text-xs font-bold text-[#4F46E5] dark:border-[#6366F1]/40 dark:bg-[#6366F1]/15 dark:text-indigo-200">
            <Layers className="h-3.5 w-3.5" /> Integrated Preparation Workspace
          </span>
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] sm:text-3xl">
            Your Entire Preparation, Connected.
          </h2>
          <p className="text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8]">
            Every step inside ExamRank AI Studio works together — assemble validated question sets,
            attempt online CBT mocks or print A4 PDFs, isolate weak chapters, and revise mistakes with
            spaced repetition.
          </p>
        </div>

        <Link
          href={`/test-studio?exam=${encodeURIComponent(selectedExamCode)}`}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-[#0F172A] transition hover:border-[#6366F1] hover:text-[#4F46E5] dark:border-[#293147] dark:bg-[#101526] dark:text-[#F8FAFC]"
        >
          Open Full Studio <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Asymmetric Editorial Bento Grid */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Large Primary Tile: AI Test Generator */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-[#6366F1]/40 dark:border-[#293147] dark:bg-[#101526] lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="max-w-lg space-y-1.5">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#4F46E5] dark:text-indigo-300">
                <Sparkles className="h-3.5 w-3.5" /> Core Engine
              </span>
              <h3 className="font-display text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC] sm:text-xl">
                AI Test Generator &amp; Blueprint Assembler
              </h3>
              <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
                Build chapter-wise, topic-wise, subject-wise, or full-length tests using our
                verified question bank first before generating fresh batch questions checked for
                step-by-step mathematical accuracy.
              </p>
            </div>
            <button
              type="button"
              onClick={onTryFreeDemo}
              className="rounded-xl bg-[#6366F1] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#4F46E5] cursor-pointer"
            >
              Try Free 5-Q Sample
            </button>
          </div>

          {/* Authentic Mini Builder Blueprint Preview */}
            <div className="mt-5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 dark:border-[#293147] dark:bg-[#080B16]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 dark:text-[#94A3B8]">
              <span className="inline-flex items-center gap-1.5 text-[#0F172A] dark:text-[#F8FAFC]">
                <Sliders className="h-3.5 w-3.5 text-[#6366F1]" /> Illustrative Assembly Preview
              </span>
              <span>Bank-First Selection · Exact Question Count</span>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-[#293147] dark:bg-[#171D30]">
                <div className="text-[10px] font-bold uppercase text-slate-400">Syllabus Filter</div>
                <div className="mt-0.5 font-bold text-[#0F172A] dark:text-white">
                  Electrostatics &amp; Circuits
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-[#293147] dark:bg-[#171D30]">
                <div className="text-[10px] font-bold uppercase text-slate-400">Difficulty Mix</div>
                <div className="mt-0.5 font-bold text-[#0F172A] dark:text-white">
                  30% Easy · 50% Med · 20% Hard
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-[#293147] dark:bg-[#171D30]">
                <div className="text-[10px] font-bold uppercase text-slate-400">Output Format</div>
                <div className="mt-0.5 font-bold text-[#16A36A] dark:text-[#22C55E]">
                  Online CBT + A4 Sets A–D
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Secondary Tile: Performance Analytics */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-[#6366F1]/40 dark:border-[#293147] dark:bg-[#101526] lg:col-span-5">
          <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#16A36A] dark:text-[#22C55E]">
                <BarChart3 className="h-3.5 w-3.5" /> Instant Score Breakdown
              </span>
            <h3 className="font-display text-lg font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Performance Analytics
            </h3>
            <p className="text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
              Inspect subject accuracy, negative marking losses, partial credit, attempt rate, and
              time-per-question after submitting every mock.
            </p>
          </div>

          <div className="mt-4 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 dark:border-[#293147] dark:bg-[#080B16]">
            <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <span>Sample Layout Preview</span>
              <span>Tracked per Attempt</span>
            </div>
            <div className="space-y-2 text-[11px]">
              {[
                { label: "Physics Mechanics", pct: 82, bar: "bg-[#6366F1]" },
                { label: "Organic Chemistry", pct: 68, bar: "bg-[#8B5CF6]" },
                { label: "Integral Calculus", pct: 54, bar: "bg-[#22C55E]" },
              ].map((row) => (
                <div key={row.label}>
                  <div className="flex justify-between font-semibold text-[#0F172A] dark:text-slate-200">
                    <span>{row.label}</span>
                    <span className="font-mono text-slate-500 dark:text-[#94A3B8]">Example bar</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#171D30]">
                    <div className={`h-full rounded-full ${row.bar}`} style={{ width: `${row.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Tile 3: Weak Chapter Practice */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-[#6366F1]/40 dark:border-[#293147] dark:bg-[#101526] lg:col-span-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#6366F1]/12 text-[#4F46E5] dark:text-indigo-300">
            <Target className="h-4 w-4" />
          </div>
          <h3 className="mt-3 font-display text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Weak Chapter Practice
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
            Chapter mastery models highlight low-accuracy units from your real submitted attempts and
            let you generate targeted remedial drills in one click.
          </p>
          <Link
            href="/test-studio/dashboard"
            className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#4F46E5] hover:underline dark:text-indigo-300"
          >
            Open Student Dashboard <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Tile 4: AI Mistake Notebook */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-[#6366F1]/40 dark:border-[#293147] dark:bg-[#101526] lg:col-span-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#8B5CF6]/12 text-[#7C3AED] dark:text-violet-300">
            <BookMarked className="h-4 w-4" />
          </div>
          <h3 className="mt-3 font-display text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            AI Mistake Notebook
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
            Incorrectly solved questions auto-sync to your notebook with personal notes, SM-2 spaced
            repetition scheduling, and instant reattempt papers.
          </p>
          <Link
            href="/test-studio/dashboard"
            className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#4F46E5] hover:underline dark:text-indigo-300"
          >
            Explore Mistake Notebook <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Tile 5: Professional PDF Papers */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-[#6366F1]/40 dark:border-[#293147] dark:bg-[#101526] lg:col-span-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#16A36A] dark:bg-[#22C55E]/15 dark:text-[#22C55E]">
            <FileText className="h-4 w-4" />
          </div>
          <h3 className="mt-3 font-display text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
            Professional A4 PDF Papers
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#475569] dark:text-[#94A3B8]">
            Export clean A4 Question Papers (spoiler-free), Answer Keys, and Detailed Solutions in
            single or two-column layouts with English &amp; Hindi Unicode support.
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
            <span className="rounded-md bg-slate-100 px-2 py-0.5 dark:bg-[#171D30]">Sets A–D</span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 dark:bg-[#171D30]">2-Col Print</span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 dark:bg-[#171D30]">Signed URLs</span>
          </div>
        </div>

        {/* Full-Width Secondary Strip: Online Mock Examination Interface */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5 dark:border-[#293147] dark:bg-[#171D30] lg:col-span-12">
          <div className="max-w-2xl space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4F46E5] dark:text-indigo-300">
              <Monitor className="h-4 w-4" /> Online Mock CBT Runner
            </div>
            <h3 className="font-display text-base font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              Practice in an Exam-Day Environment — Timer, Question Palette &amp; Refresh Recovery
            </h3>
            <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
              Countdown timer with auto-submission, numerical input keypad, mark-for-review states,
              section tabs, and server-side answer key protection until submission.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[#0F172A] dark:border-[#293147] dark:bg-[#101526] dark:text-white">
              <Clock className="h-3.5 w-3.5 text-[#6366F1]" /> Countdown Sync
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[#0F172A] dark:border-[#293147] dark:bg-[#101526] dark:text-white">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#22C55E]" /> Autosave Enabled
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
