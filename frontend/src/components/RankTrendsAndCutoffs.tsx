"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, ArrowRight, BarChart2, GitCompare, Loader2, RefreshCw, SlidersHorizontal } from "lucide-react";

import { fetchExamDetail } from "@/lib/api";
import { formatCandidatesCompact, formatRank } from "@/lib/blueprintUtils";
import { buildCalibratedCurvePoints } from "@/lib/distributionUtils";
import { getAllStaticBlueprints } from "@/lib/examCatalog";
import type { ExamBlueprintConfig, ExamSummary } from "@/lib/types";

const STATIC_BLUEPRINT_MAP: Record<string, ExamBlueprintConfig> = Object.fromEntries(
  getAllStaticBlueprints().map((bp) => [bp.exam_id, bp])
);

interface RankTrendsAndCutoffsProps {
  exams: ExamSummary[];
  activeBlueprint: ExamBlueprintConfig | null;
  onSimulateBenchmark?: (examId: string, targetMarks: number) => void;
}

export function RankTrendsAndCutoffs({
  exams,
  activeBlueprint,
  onSimulateBenchmark,
}: RankTrendsAndCutoffsProps) {
  const [selectedExamId, setSelectedExamId] = useState<string>(
    activeBlueprint?.exam_id || exams[0]?.exam_id || "jee_main"
  );
  const [blueprintCache, setBlueprintCache] = useState<Record<string, ExamBlueprintConfig>>(() => ({
    ...STATIC_BLUEPRINT_MAP,
    ...(activeBlueprint ? { [activeBlueprint.exam_id]: activeBlueprint } : {}),
  }));
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  // Seed cache whenever workbench updates activeBlueprint
  useEffect(() => {
    if (activeBlueprint) {
      setBlueprintCache((prev) => ({
        ...prev,
        [activeBlueprint.exam_id]: activeBlueprint,
      }));
      setSelectedExamId((prev) => prev || activeBlueprint.exam_id);
      setErrorMsg(null);
    }
  }, [activeBlueprint]);

  // Fallback initial exam if activeBlueprint hasn't arrived yet
  useEffect(() => {
    if (!selectedExamId && exams.length > 0) {
      setSelectedExamId(exams[0].exam_id);
    }
  }, [exams, selectedExamId]);

  const loadSelectedBlueprint = useCallback(
    (examId: string) => {
      if (!examId) return;
      // Already cached (live or static catalog) -> ensure UI never hangs
      if (blueprintCache[examId]) {
        setErrorMsg(null);
        setLoading(false);
        return;
      }
      let cancelled = false;
      setLoading(true);
      setErrorMsg(null);
      fetchExamDetail(examId)
        .then((detail) => {
          if (!cancelled) {
            setBlueprintCache((prev) => ({
              ...prev,
              [examId]: detail.blueprint,
            }));
            setErrorMsg(null);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setErrorMsg(
              err instanceof Error
                ? err.message
                : "Could not load historical marks benchmarks for this examination."
            );
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
      return () => {
        cancelled = true;
      };
    },
    [blueprintCache]
  );

  useEffect(() => {
    return loadSelectedBlueprint(selectedExamId);
  }, [selectedExamId, retryToken, loadSelectedBlueprint]);

  const bp = selectedExamId ? blueprintCache[selectedExamId] ?? null : null;

  return (
    <section
      id="trends"
      aria-label="Rank Trends and Interactive Cutoff Comparison"
      className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs dark:border-[#314056] dark:bg-[#182233] sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5 dark:border-slate-800">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#3478F6]/10 px-3 py-1 text-xs font-bold text-[#3478F6] dark:bg-[#4F8BFF]/15 dark:text-[#4F8BFF]">
            <BarChart2 className="h-3.5 w-3.5" />
            Historical Benchmarks &amp; 2027 Blueprint Explorer
          </span>
          <h2 className="mt-2.5 font-display text-xl font-extrabold tracking-tight text-[#101B33] dark:text-white sm:text-2xl">
            Historical Marks Benchmarks &amp; Category Cutoffs
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-[#5A677D] dark:text-slate-400">
            Inspect prior-cycle reference thresholds, shift normalization spreads, and historical
            qualifying cutoffs calibrated for each exam&apos;s 2027 blueprint.
          </p>
        </div>

        {exams.length > 0 ? (
          <div className="w-full sm:w-64">
            <label
              htmlFor="trends-exam-select"
              className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-[#5A677D] dark:text-slate-400"
            >
              Inspect Exam Blueprint
            </label>
            <select
              id="trends-exam-select"
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-[#F5F7FB] px-3 py-2 text-xs font-bold text-[#101B33] focus:border-[#3478F6] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#16233F] dark:text-white"
            >
              {exams.map((exam) => (
                <option key={exam.exam_id} value={exam.exam_id}>
                  {exam.short_name} ({exam.conducting_body})
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      {loading && !bp ? (
        <div className="flex min-h-[220px] items-center justify-center text-sm font-semibold text-[#5A677D] dark:text-slate-400">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#3478F6]" />
          Loading blueprint distribution &amp; cutoff data...
        </div>
      ) : !bp ? (
        <div className="mt-6 flex min-h-[180px] flex-col items-center justify-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-6 text-center text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertCircle className="h-5 w-5" />
          <div className="font-semibold">
            {errorMsg || "Historical benchmark data is temporarily unavailable for this exam."}
          </div>
          <button
            type="button"
            onClick={() => setRetryToken((t) => t + 1)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101B33] px-4 py-2 text-xs font-bold text-white hover:bg-[#3478F6] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry Loading Benchmarks
          </button>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* Marks vs Rank Tier Benchmarks */}
          <div className="min-w-0 space-y-4 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#101B33] dark:text-white">
                <SlidersHorizontal className="h-4 w-4 text-[#3478F6]" />
                <span>Historical Score vs Percentile Tiers</span>
              </div>
              <span className="rounded-lg bg-[#F5F7FB] px-2.5 py-1 text-[11px] font-semibold text-[#5A677D] dark:bg-[#16233F] dark:text-slate-300 tabular-nums">
                {bp.academic_year} Est. Pool: ~{formatCandidatesCompact(bp.total_candidates)} · Max{" "}
                {bp.scoring.total_max_marks}
              </span>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                <thead className="bg-[#F5F7FB] text-[11px] font-bold uppercase tracking-wider text-[#5A677D] dark:bg-[#16233F] dark:text-slate-300">
                  <tr>
                    <th className="px-3.5 py-2.5">Benchmark</th>
                    <th className="px-3.5 py-2.5">Raw Marks</th>
                    <th className="px-3.5 py-2.5">%ile</th>
                    <th className="px-3.5 py-2.5">Approx. AIR</th>
                    {onSimulateBenchmark ? <th className="px-3.5 py-2.5 text-right">Test</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-[#0B1221]">
                  {buildCalibratedCurvePoints(bp, 12).anchors.map((anchor) => (
                    <tr
                      key={anchor.label}
                      className="transition hover:bg-[#F5F7FB]/80 dark:hover:bg-[#16233F]/60"
                    >
                      <td className="px-3.5 py-2.5 font-semibold text-[#101B33] dark:text-white">
                        {anchor.label}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono font-bold text-[#3478F6] dark:text-[#4F8BFF]">
                        {anchor.marks} / {bp.scoring.total_max_marks}
                      </td>
                      <td className="px-3.5 py-2.5 font-medium text-[#202B3C] dark:text-slate-300">
                        {anchor.percentile}%
                      </td>
                      <td className="px-3.5 py-2.5 font-bold text-[#101B33] dark:text-white">
                        ~#{formatRank(anchor.estimatedAir)}
                      </td>
                      {onSimulateBenchmark ? (
                        <td className="px-3.5 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => onSimulateBenchmark(bp.exam_id, anchor.marks)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#3478F6]/10 px-2.5 py-1 text-[11px] font-bold text-[#3478F6] transition hover:bg-[#3478F6] hover:text-white dark:bg-[#4F8BFF]/15 dark:text-blue-300 cursor-pointer"
                          >
                            Try
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>

            {/* Shift Normalization Reference */}
            <div className="rounded-2xl border border-slate-200 bg-[#F5F7FB]/70 p-4 dark:border-slate-800 dark:bg-[#0B1221]/60">
              <div className="mb-2.5 text-xs font-bold text-[#101B33] dark:text-white">
                Configured Session Shift Normalization Spread
              </div>
              <div className="space-y-2">
                {bp.shifts.map((sh) => (
                  <div
                    key={sh.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-[#111C33] tabular-nums"
                  >
                    <span className="font-semibold text-[#202B3C] dark:text-slate-200">
                      {sh.label}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
                        sh.mean_shift_offset < 0
                          ? "bg-emerald-50 text-[#16A36A] dark:bg-emerald-950/50 dark:text-emerald-300"
                          : sh.mean_shift_offset > 0
                          ? "bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                          : "bg-slate-100 text-[#5A677D] dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      Offset: {sh.mean_shift_offset > 0 ? `+${sh.mean_shift_offset}` : sh.mean_shift_offset} marks
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Interactive Category Cutoff Comparison Bars */}
          <div className="min-w-0 space-y-4 lg:col-span-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#101B33] dark:text-white">
                <GitCompare className="h-4 w-4 text-[#16A36A]" />
                <span>Historical Category Qualifying Cutoffs</span>
              </div>
              <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                Prior-Cycle Reference ({bp.categories.length})
              </span>
            </div>

            <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#F5F7FB]/70 p-4 dark:border-slate-800 dark:bg-[#0B1221]/60">
              {bp.categories.map((cat) => (
                <div
                  key={cat.id}
                  className="rounded-xl border border-slate-200/80 bg-white p-3 dark:border-slate-800 dark:bg-[#111C33]"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-[#101B33] dark:text-white">
                        {cat.label}
                      </span>
                      <span className="ml-2 text-[11px] text-[#5A677D] dark:text-slate-400">
                        Pool Share ~{(cat.population_share * 100).toFixed(0)}%
                      </span>
                    </div>
                    <span className="font-mono font-extrabold text-[#3478F6] dark:text-[#4F8BFF] tabular-nums">
                      {cat.cutoff_percentile}%ile
                    </span>
                  </div>

                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#101B33] to-[#3478F6] dark:from-[#3478F6] dark:to-[#16A36A]"
                      style={{ width: `${Math.min(100, Math.max(4, cat.cutoff_percentile))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <p className="rounded-xl border border-slate-200/80 bg-[#F5F7FB] p-3 text-[11px] leading-relaxed text-[#5A677D] dark:border-slate-800 dark:bg-[#16233F] dark:text-slate-300">
              <strong>Historical vs {bp.academic_year} Projection:</strong> Score benchmarks and
              qualifying percentiles above reflect settled prior-cycle reference data, whereas candidate
              pool estimates and pattern rules in the <strong>{bp.short_name}</strong> blueprint reflect{" "}
              {bp.academic_year} targets.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
