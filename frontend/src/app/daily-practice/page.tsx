import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Flame } from "lucide-react";

import { DailyChallengeClient } from "@/components/test-studio/DailyChallengeClient";
import { buildStaticPageMetadata } from "@/lib/site";

export const metadata: Metadata = buildStaticPageMetadata({
  title: "Daily Practice Challenge — Free Verified Question Bank Sets",
  description:
    "Solve today's 5 verified exam questions rotating daily at midnight IST. Track your study streak locally without signing up, with instant solutions.",
  path: "/daily-practice",
});

export default function DailyPracticePage() {
  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#111C33] sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
              <Flame className="h-3.5 w-3.5" /> Verified Bank Challenge · Midnight IST Rotation
            </span>
            <h1 className="font-display text-2xl font-extrabold text-[#101B33] dark:text-white sm:text-3xl">
              Daily Practice Challenge
            </h1>
            <p className="max-w-2xl text-sm text-[#5A677D] dark:text-slate-300">
              Keep your problem-solving sharp every day with curated, validated questions drawn strictly
              from our verified question bank — free to attempt with instant server-scored solutions.
            </p>
          </div>
          <Link
            href="/ai-test-paper-generator"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101B33] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#3478F6] dark:bg-[#3478F6]"
          >
            Open Full Test Studio <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      <DailyChallengeClient />
    </main>
  );
}
