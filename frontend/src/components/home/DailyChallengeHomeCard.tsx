"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Clock, Flame, Play, ShieldCheck } from "lucide-react";

import { fetchDailyChallenge, formatExamDisplayName } from "@/lib/testStudioApi";
import type { DailyChallengeData } from "@/lib/testStudioTypes";

export function DailyChallengeHomeCard({
  selectedExamCode,
  onTryInlineDemo,
}: {
  selectedExamCode: string;
  onTryInlineDemo: () => void;
}) {
  const [challenge, setChallenge] = useState<DailyChallengeData | null>(null);

  useEffect(() => {
    let active = true;
    fetchDailyChallenge(selectedExamCode)
      .then((data) => {
        if (active) setChallenge(data);
      })
      .catch(() => {
        if (active) setChallenge(null);
      });
    return () => {
      active = false;
    };
  }, [selectedExamCode]);

  const examName = formatExamDisplayName(selectedExamCode, challenge?.examination_label);
  const firstTopic =
    challenge?.questions?.[0]?.chapter_name ||
    challenge?.questions?.[0]?.subject_name ||
    "High-Weightage Syllabus Concepts";
  const count = challenge?.questions?.length || 5;

  return (
    <section
      aria-label="Today's Practice Challenge"
      className="no-print rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-[#293147] dark:bg-[#101526] sm:p-8"
    >
      <div className="grid items-center gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/70 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
              <Flame className="h-3.5 w-3.5 text-amber-500" /> Verified Bank Rotation · Midnight IST
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#16A36A] dark:text-[#22C55E]">
              <ShieldCheck className="h-3.5 w-3.5" /> Zero AI Cost · Zero Signup
            </span>
          </div>

          <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            Today&apos;s Practice Challenge
          </h2>
          <p className="text-sm leading-relaxed text-[#475569] dark:text-[#94A3B8]">
            Attempt today&apos;s curated 5-question verified set for{" "}
            <strong className="text-[#0F172A] dark:text-white">{examName}</strong>. Rotates
            automatically at 00:00 IST with instant server-scored solutions and optional browser streak
            tracking.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5 dark:border-[#293147] dark:bg-[#080B16] lg:col-span-5">
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-[#293147] dark:bg-[#171D30]">
              <div className="text-[10px] font-bold uppercase text-slate-400">Examination</div>
              <div className="mt-0.5 font-bold text-[#0F172A] dark:text-white">{examName}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-[#293147] dark:bg-[#171D30]">
              <div className="text-[10px] font-bold uppercase text-slate-400">Focus Topic</div>
              <div className="mt-0.5 truncate font-bold text-[#4F46E5] dark:text-indigo-300">
                {firstTopic}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-[#293147] dark:bg-[#171D30]">
              <div className="text-[10px] font-bold uppercase text-slate-400">Set Size &amp; Level</div>
              <div className="mt-0.5 flex items-center gap-1 font-bold text-[#0F172A] dark:text-white">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#22C55E]" />
                {count} Qs · Mixed
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-[#293147] dark:bg-[#171D30]">
              <div className="text-[10px] font-bold uppercase text-slate-400">Est. Duration</div>
              <div className="mt-0.5 flex items-center gap-1 font-bold text-[#0F172A] dark:text-white">
                <Clock className="h-3.5 w-3.5 text-[#6366F1]" /> ~8–10 mins
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href={`/daily-practice?exam=${encodeURIComponent(selectedExamCode)}`}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
            >
              <Play className="h-3.5 w-3.5" /> Start Challenge
            </Link>
            <button
              type="button"
              onClick={onTryInlineDemo}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-[#0F172A] hover:border-[#6366F1] dark:border-[#293147] dark:bg-[#171D30] dark:text-white cursor-pointer"
            >
              Quick Modal <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
