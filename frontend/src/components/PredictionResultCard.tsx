"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  Building2,
  Check,
  CheckCircle2,
  Download,
  Gauge,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  Printer,
  Share2,
  ShieldAlert,
  Sliders,
  Sparkles,
  TrendingUp,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { ScoreRankDistributionChart, SubjectBarChart } from "@/components/ResultCharts";
import { TooltipInfo } from "@/components/TooltipInfo";
import { predictExamRank } from "@/lib/api";
import { formatCandidatesCompact, formatRank } from "@/lib/blueprintUtils";
import { computeAllCategoryCutoffs } from "@/lib/distributionUtils";
import {
  buildPredictionShareUrl,
  generateResultSharePngBlob,
} from "@/lib/resultExport";
import { SITE_URL } from "@/lib/site";
import { getTestGeneratorPathForExam } from "@/lib/testGeneratorSeo";
import type { ExamBlueprintConfig, PredictResponse } from "@/lib/types";

interface PredictionResultCardProps {
  result: PredictResponse;
  blueprint: ExamBlueprintConfig;
  currentScores: Record<string, number>;
  isUpdating?: boolean;
  subjectIndexMap?: Record<string, number>;
  onSimulateBoost?: (deltaMarks: number) => void;
  onSelectShift?: (shiftId: string) => void;
}

type ResultTab = "overview" | "whatif" | "cutoffs";

const CUTOFF_BADGE: Record<
  PredictResponse["category_rank"]["cutoff_status"],
  {
    pill: string;
    card: string;
  }
> = {
  "Likely Qualified": {
    pill: "border-emerald-200 bg-emerald-50 text-[#16A36A] dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300",
    card: "border-emerald-200/80 bg-emerald-50/40 dark:border-emerald-900/50 dark:bg-emerald-950/20",
  },
  Borderline: {
    pill: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300",
    card: "border-amber-200/80 bg-amber-50/40 dark:border-amber-900/50 dark:bg-amber-950/20",
  },
  "Below Historical Cutoff": {
    pill: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300",
    card: "border-rose-200/80 bg-rose-50/40 dark:border-rose-900/50 dark:bg-rose-950/20",
  },
};

export function PredictionResultCard({
  result,
  blueprint,
  currentScores,
  isUpdating = false,
  subjectIndexMap,
  onSimulateBoost,
  onSelectShift,
}: PredictionResultCardProps) {
  const [activeTab, setActiveTab] = useState<ResultTab>("overview");
  const [copiedState, setCopiedState] = useState<"none" | "summary" | "link" | "image">("none");
  const [exportingImage, setExportingImage] = useState(false);

  // Cross-shift live matrix state (queries real backend for every shift)
  const [shiftMatrix, setShiftMatrix] = useState<PredictResponse[] | null>(null);
  const [loadingShifts, setLoadingShifts] = useState(false);
  const [whatIfDelta, setWhatIfDelta] = useState(0);

  useEffect(() => {
    setShiftMatrix(null);
    setWhatIfDelta(0);
  }, [result.exam_id, result.shift_analysis.raw_total_marks, result.category_rank.category_id]);

  const { air_rank, category_rank, shift_analysis, subject_breakdown } = result;
  const deltaSign = shift_analysis.normalization_delta >= 0 ? "+" : "";
  const spread = Math.max(air_rank.conservative - air_rank.optimistic, 1);
  const expectedPos = Math.min(
    94,
    Math.max(6, ((air_rank.expected - air_rank.optimistic) / spread) * 100)
  );

  const percentilePct = Math.min(100, Math.max(0, result.predicted_percentile));
  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - percentilePct / 100);

  const cutoffDelta = result.predicted_percentile - category_rank.cutoff_percentile;
  const cutoffStyle = CUTOFF_BADGE[category_rank.cutoff_status];

  const allCategoryComparisons = computeAllCategoryCutoffs(
    blueprint.categories,
    result.total_candidates,
    result.predicted_percentile,
    air_rank.expected
  );

  const handleCopySummary = async () => {
    const summary = `${result.exam_name} Estimate (ExamRankPredictor): Expected Rank #${formatRank(
      air_rank.expected
    )} (Range #${formatRank(air_rank.optimistic)}–#${formatRank(
      air_rank.conservative
    )}), ${result.predicted_percentile.toFixed(2)}%ile · Raw ${
      shift_analysis.raw_total_marks
    }/${blueprint.scoring.total_max_marks} · ${category_rank.category_label} #${formatRank(
      category_rank.expected
    )} (${category_rank.cutoff_status})`;
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedState("summary");
      window.setTimeout(() => setCopiedState("none"), 2000);
    } catch {
      setCopiedState("none");
    }
  };

  const handleCopyShareLink = async () => {
    const origin = typeof window !== "undefined" ? window.location.origin : SITE_URL;
    const shareUrl = buildPredictionShareUrl(
      origin,
      result.exam_id,
      shift_analysis.shift_id,
      category_rank.category_id,
      currentScores
    );
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedState("link");
      window.setTimeout(() => setCopiedState("none"), 2200);
    } catch {
      setCopiedState("none");
    }
  };

  const handleDownloadPngCard = async () => {
    setExportingImage(true);
    try {
      const blob = await generateResultSharePngBlob(
        result,
        blueprint.scoring.total_max_marks
      );
      if (!blob) return;
      const filename = `${result.exam_id}-rank-estimate.png`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setCopiedState("image");
      window.setTimeout(() => setCopiedState("none"), 2000);
    } finally {
      setExportingImage(false);
    }
  };

  const handleCompareAllShifts = async () => {
    setLoadingShifts(true);
    try {
      const allRuns = await Promise.all(
        blueprint.shifts.map((shift) =>
          predictExamRank(result.exam_id, {
            subject_scores: currentScores,
            shift_id: shift.id,
            category_id: category_rank.category_id,
          })
        )
      );
      setShiftMatrix(allRuns);
    } catch {
      setShiftMatrix(null);
    } finally {
      setLoadingShifts(false);
    }
  };

  return (
    <div className="print-result-root animate-fade-slide-up space-y-4">
      {/* Print-Only Header */}
      <div className="print-only-header hidden border-b border-slate-300 pb-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-lg font-extrabold text-[#101B33]">
              ExamRankPredictor — Official Score &amp; Rank Estimate Report
            </div>
            <div className="text-xs text-slate-600">
              https://examrankpredictor.in · Generated {new Date().toLocaleString()}
            </div>
          </div>
          <div className="text-right text-xs font-semibold text-slate-700">
            {result.exam_name}
          </div>
        </div>
      </div>

      {/* Primary Navy Hero Result Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#101B33] p-5 text-white shadow-lg sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-[#3478F6]/20 blur-3xl"
        />

        {/* Top Badge & Action Toolbar */}
        <div className="relative flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#3478F6]/20 px-3 py-1 text-xs font-semibold text-blue-200 ring-1 ring-[#3478F6]/40">
              <Award className="h-3.5 w-3.5 text-[#60A5FA]" />
              {result.rank_scale === "PERCENTILE_FIRST"
                ? "Percentile & Rank Estimate"
                : "All-India Rank Estimate"}
            </span>
            {isUpdating ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium text-white">
                <Loader2 className="h-3 w-3 animate-spin" />
                Updating
              </span>
            ) : null}
          </div>

          {/* Export & Share Bar */}
          <div className="no-print flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-white/20 cursor-pointer"
              title="Print or save this report as PDF"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>PDF</span>
            </button>

            <button
              type="button"
              disabled={exportingImage}
              onClick={() => void handleDownloadPngCard()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-white/20 disabled:opacity-50 cursor-pointer"
              title="Download shareable PNG image card"
            >
              {copiedState === "image" ? (
                <Check className="h-3.5 w-3.5 text-[#16A36A]" />
              ) : exportingImage ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ImageIcon className="h-3.5 w-3.5" />
              )}
              <span>{copiedState === "image" ? "Saved PNG" : "Card"}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-white/20 cursor-pointer"
              title="Copy direct permalink to this prediction"
            >
              {copiedState === "link" ? (
                <Check className="h-3.5 w-3.5 text-[#16A36A]" />
              ) : (
                <Link2 className="h-3.5 w-3.5" />
              )}
              <span>{copiedState === "link" ? "Link Copied" : "Link"}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopySummary()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#3478F6] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#2563EB] cursor-pointer"
            >
              {copiedState === "summary" ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Share2 className="h-3.5 w-3.5" />
              )}
              <span>{copiedState === "summary" ? "Copied" : "Copy"}</span>
            </button>
          </div>
        </div>

        {/* Hero KPIs */}
        <div className="relative mt-5 flex flex-wrap items-center justify-between gap-5">
          <div className="space-y-1.5">
            {result.rank_scale === "PERCENTILE_FIRST" ? (
              <>
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  <span>Predicted Percentile</span>
                  <TooltipInfo
                    tone="onDark"
                    term="Percentile vs Rank"
                    explanation="Shows the percentage of test-takers scoring equal to or below your shift-normalized score, alongside the implied All-India Rank."
                  />
                </div>
                <div className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
                  <AnimatedNumber
                    value={result.predicted_percentile}
                    decimals={2}
                    suffix="%ile"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-semibold text-slate-200 tabular-nums">
                  <span className="rounded-lg bg-white/10 px-2.5 py-1">
                    Expected AIR: #<AnimatedNumber value={air_rank.expected} formatter={formatRank} />
                  </span>
                  <span className="rounded-lg bg-white/10 px-2.5 py-1">
                    Marks: {shift_analysis.raw_total_marks} / {blueprint.scoring.total_max_marks}
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  <span>Expected All-India Rank (P50)</span>
                  <TooltipInfo
                    tone="onDark"
                    term="Expected Rank"
                    explanation="Median predicted All-India Rank from our statistical rank estimator after multi-shift score normalization."
                  />
                </div>
                <div className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
                  #<AnimatedNumber value={air_rank.expected} formatter={formatRank} />
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-semibold text-slate-200 tabular-nums">
                  <span className="rounded-lg bg-white/10 px-2.5 py-1">
                    Marks: {shift_analysis.raw_total_marks} / {blueprint.scoring.total_max_marks}
                  </span>
                  <span className="rounded-lg bg-white/10 px-2.5 py-1">
                    {blueprint.academic_year} Est. Pool:{" "}
                    {formatCandidatesCompact(result.total_candidates)}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Percentile SVG Gauge */}
          <div className="flex items-center gap-3.5 rounded-2xl border border-white/10 bg-white/8 px-4 py-3 backdrop-blur-xs">
            <div className="relative flex h-22 w-22 items-center justify-center">
              <svg className="h-22 w-22 -rotate-90" viewBox="0 0 96 96">
                <circle
                  cx="48"
                  cy="48"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="8"
                />
                <circle
                  cx="48"
                  cy="48"
                  r={ringRadius}
                  fill="none"
                  stroke="#3478F6"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center tabular-nums">
                <span className="text-sm font-extrabold text-white">
                  {result.predicted_percentile.toFixed(1)}
                </span>
                <span className="text-[10px] font-medium text-slate-300">%ile</span>
              </div>
            </div>
            <div className="hidden text-xs sm:block">
              <div className="font-bold text-white">Percentile Standing</div>
              <div className="mt-0.5 text-slate-300 tabular-nums">
                Top {(100 - result.predicted_percentile).toFixed(2)}%
              </div>
              <div className="text-slate-400">
                of ~{formatCandidatesCompact(result.total_candidates)} est. pool
              </div>
            </div>
          </div>
        </div>

        {/* Best-Case / Expected / Conservative Quantile Breakdown */}
        <div className="relative mt-5 rounded-2xl border border-slate-200/20 bg-white p-3.5 text-[#101B33] shadow-xs sm:p-4">
          <div className="grid grid-cols-1 gap-2 tabular-nums sm:grid-cols-3 sm:gap-2.5 sm:text-center">
            <div className="flex items-center justify-between rounded-xl bg-emerald-50/80 px-3 py-2 sm:block sm:p-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#16A36A]">
                Best-Case (P10)
              </div>
              <div className="font-display text-base font-extrabold text-[#101B33] sm:mt-0.5 sm:text-lg">
                #<AnimatedNumber value={air_rank.optimistic} formatter={formatRank} />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-[#3478F6]/25 bg-blue-50/80 px-3 py-2 sm:block sm:p-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#3478F6]">
                Expected (P50)
              </div>
              <div className="font-display text-base font-extrabold text-[#101B33] sm:mt-0.5 sm:text-lg">
                #<AnimatedNumber value={air_rank.expected} formatter={formatRank} />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl bg-amber-50/80 px-3 py-2 sm:block sm:p-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700">
                Conservative (P90)
              </div>
              <div className="font-display text-base font-extrabold text-[#101B33] sm:mt-0.5 sm:text-lg">
                #<AnimatedNumber value={air_rank.conservative} formatter={formatRank} />
              </div>
            </div>
          </div>

          <div className="mt-3.5">
            <div className="relative h-2.5 w-full rounded-full bg-gradient-to-r from-[#16A36A]/35 via-[#3478F6]/45 to-amber-400/45">
              <div
                className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#101B33] shadow-md transition-all duration-300"
                style={{ left: `${expectedPos}%` }}
                title={`Expected Rank #${formatRank(air_rank.expected)}`}
              />
            </div>
            <div className="mt-2 flex items-center justify-center gap-1.5 text-center text-[11px] text-[#5A677D]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>
                80% Statistical Confidence Range — estimate based on historical score curves, not an official rank guarantee.
              </span>
            </div>
            {result.model_metadata?.tie_note ? (
              <div className="mt-2 rounded-xl border border-blue-200 bg-blue-50/90 px-3 py-2 text-[11px] font-medium text-[#101B33]">
                {result.model_metadata.tie_note}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Prominent College Predictor Handoff CTA */}
      {result.exam_id === "jee_main" || result.exam_id === "jee_adv" || result.exam_id === "neet_ug" ? (
        (() => {
          const targetRoute =
            result.exam_id === "jee_adv"
              ? "/jee-advanced-college-predictor"
              : result.exam_id === "neet_ug"
              ? "/neet-college-predictor"
              : "/jee-main-college-predictor";
          const rawCat = category_rank.category_id.toUpperCase();
          const mappedCat = rawCat.includes("EWS")
            ? "EWS"
            : rawCat.includes("OBC")
            ? "OBC-NCL"
            : rawCat.includes("SC")
            ? "SC"
            : rawCat.includes("ST")
            ? "ST"
            : "OPEN";
          const params = new URLSearchParams({
            exam: result.exam_id,
            crl: String(air_rank.expected),
            catRank: String(category_rank.expected),
            cat: mappedCat,
            optCrl: String(air_rank.optimistic),
            expCrl: String(air_rank.expected),
            consCrl: String(air_rank.conservative),
            optCat: String(category_rank.optimistic),
            expCat: String(category_rank.expected),
            consCat: String(category_rank.conservative),
            fromRankPredictor: "1",
          });
          return (
            <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#3478F6]/30 bg-gradient-to-r from-[#3478F6]/10 via-white to-emerald-50/70 p-4 shadow-sm dark:border-[#3478F6]/40 dark:from-[#3478F6]/20 dark:via-[#111C33] dark:to-emerald-950/30">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3478F6] text-white shadow-sm">
                  <Building2 className="h-5 w-5" />
                </span>
                <div>
                  <div className="text-sm font-extrabold text-[#101B33] dark:text-white">
                    See Which Colleges You Could Get at Predicted Rank #{formatRank(air_rank.expected)}
                  </div>
                  <p className="mt-0.5 text-xs text-[#5A677D] dark:text-slate-300">
                    Compare Best-Case (#{formatRank(air_rank.optimistic)}), Expected (#{formatRank(air_rank.expected)}), and Conservative (#{formatRank(air_rank.conservative)}) estimates against historical JoSAA, CSAB &amp; MCC cutoffs.
                  </p>
                </div>
              </div>
              <Link
                href={`${targetRoute}?${params.toString()}`}
                className="inline-flex items-center gap-2 rounded-xl bg-[#3478F6] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#2563EB]"
              >
                <span>Find Colleges Based on My Rank</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          );
        })()
      ) : null}

      {/* Contextual Examination-Specific AI Test Generator Promotion */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-200/80 bg-[#F5F7FB] p-4 dark:border-blue-900/40 dark:bg-[#0D1629]">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#101B33] text-white dark:bg-[#3478F6]">
            <Sparkles className="h-5 w-5" />
          </span>
          <div>
            <div className="text-sm font-extrabold text-[#101B33] dark:text-white">
              Boost Your {blueprint.short_name} Score with AI Practice Tests
            </div>
            <p className="mt-0.5 text-xs text-[#5A677D] dark:text-slate-300">
              Try a free 5-question {blueprint.short_name} demo without login, or unlock up to 10 {blueprint.short_name} mock tests daily + A4 PDFs for ₹49/month.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={getTestGeneratorPathForExam(result.exam_id)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101B33] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#3478F6] dark:bg-[#3478F6]"
          >
            Try {blueprint.short_name} Generator
          </Link>
          <Link
            href={`/test-generator/pricing?exam=${encodeURIComponent(result.exam_id)}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#3478F6]/30 bg-white px-3.5 py-2 text-xs font-bold text-[#3478F6] hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-900"
          >
            ₹49/mo · 10 Tests/Day <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Dashboard Interactive Mode Tabs */}
      <div className="no-print grid grid-cols-3 gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-[#111C33]">
        {(
          [
            { id: "overview", full: "Overview & Charts", short: "Overview", icon: Activity },
            { id: "whatif", full: "What-If & Shift Matrix", short: "What-If", icon: Sliders },
            { id: "cutoffs", full: "Category Cutoffs", short: "Cutoffs", icon: Layers },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-bold transition cursor-pointer sm:px-3 ${
                active
                  ? "bg-[#101B33] text-white shadow-xs dark:bg-[#3478F6]"
                  : "text-[#5A677D] hover:bg-[#F5F7FB] hover:text-[#101B33] dark:text-slate-300 dark:hover:bg-[#16233F]"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden truncate sm:inline">{tab.full}</span>
              <span className="truncate sm:hidden">{tab.short}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Overview, Category/Shift Cards, Distribution Curve & Subject Breakdown */}
      {activeTab === "overview" ? (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {/* Selected Category Card */}
            <div
              className={`rounded-2xl border bg-white p-4 dark:bg-[#111C33] ${cutoffStyle.card}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5A677D] dark:text-slate-300">
                  <TrendingUp className="h-4 w-4 text-[#3478F6]" />
                  <span>{category_rank.category_label} Rank</span>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${cutoffStyle.pill}`}
                >
                  {category_rank.cutoff_status === "Likely Qualified" ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <ShieldAlert className="h-3.5 w-3.5" />
                  )}
                  {category_rank.cutoff_status}
                </span>
              </div>

              <div className="mt-2.5 font-display text-3xl font-extrabold text-[#101B33] dark:text-white tabular-nums">
                #<AnimatedNumber value={category_rank.expected} formatter={formatRank} />
              </div>
              <p className="mt-1 text-xs text-[#5A677D] dark:text-slate-400 tabular-nums">
                Interval: #{formatRank(category_rank.optimistic)} – #
                {formatRank(category_rank.conservative)}
              </p>

              <div className="mt-2.5 rounded-xl bg-white/90 px-3 py-1.5 text-xs font-semibold dark:bg-[#0B1221] tabular-nums">
                {cutoffDelta >= 0 ? (
                  <span className="text-[#16A36A]">
                    +{cutoffDelta.toFixed(2)}%ile above reference cutoff ({category_rank.cutoff_percentile}%ile)
                  </span>
                ) : (
                  <span className="text-rose-600 dark:text-rose-400">
                    {Math.abs(cutoffDelta).toFixed(2)}%ile below reference cutoff ({category_rank.cutoff_percentile}%ile)
                  </span>
                )}
              </div>
            </div>

            {/* Shift Normalization Effect Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111C33]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5A677D] dark:text-slate-300">
                  <Gauge className="h-4 w-4 text-[#3478F6]" />
                  <span>Shift-Normalized Score</span>
                  <TooltipInfo
                    term="Equipercentile Normalization"
                    explanation="Maps your percentile standing in the selected session onto the baseline paper difficulty scale."
                  />
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                    shift_analysis.normalization_delta > 0.25
                      ? "bg-emerald-50 text-[#16A36A] dark:bg-emerald-950/60 dark:text-emerald-300"
                      : shift_analysis.normalization_delta < -0.25
                      ? "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                      : "bg-blue-50 text-[#3478F6] dark:bg-blue-950/60 dark:text-blue-300"
                  }`}
                >
                  {deltaSign}
                  {shift_analysis.normalization_delta.toFixed(1)} marks
                </span>
              </div>

              <div className="mt-2.5 flex items-baseline gap-2 tabular-nums">
                <span className="font-display text-3xl font-extrabold text-[#101B33] dark:text-white">
                  <AnimatedNumber value={shift_analysis.normalized_marks} decimals={1} />
                </span>
                <span className="text-xs font-medium text-[#5A677D] dark:text-slate-400">
                  normalized from {shift_analysis.raw_total_marks} raw
                </span>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-2 text-xs font-semibold text-[#202B3C] dark:text-slate-200 tabular-nums">
                <span className="rounded-lg bg-[#F5F7FB] px-2.5 py-1 ring-1 ring-slate-200/80 dark:bg-[#16233F] dark:ring-slate-700">
                  Shift %ile: {shift_analysis.shift_percentile.toFixed(1)}%
                </span>
                <span className="rounded-lg bg-[#F5F7FB] px-2.5 py-1 ring-1 ring-slate-200/80 dark:bg-[#16233F] dark:ring-slate-700">
                  Z-Score: {shift_analysis.shift_z_score >= 0 ? "+" : ""}
                  {shift_analysis.shift_z_score.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          <ScoreRankDistributionChart
            blueprint={blueprint}
            rawMarks={shift_analysis.raw_total_marks}
            normalizedMarks={shift_analysis.normalized_marks}
            predictedPercentile={result.predicted_percentile}
          />

          <SubjectBarChart
            subjects={subject_breakdown}
            subjectIndexMap={subjectIndexMap}
            trainedAt={result.model_metadata.trained_at}
          />
        </div>
      ) : null}

      {/* TAB 2: Interactive What-If Calculator + Real Cross-Shift Comparison */}
      {activeTab === "whatif" ? (
        <div className="space-y-4">
          {onSimulateBoost ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111C33]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-[#101B33] dark:text-white">
                  <Sparkles className="h-4 w-4 text-[#3478F6]" />
                  <span>What-If Score Simulator</span>
                </div>
                <span className="text-xs font-semibold text-[#5A677D] dark:text-slate-400 tabular-nums">
                  Current Total: {shift_analysis.raw_total_marks}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#5A677D] dark:text-slate-400">
                Simulate marginal gains or negative-marking swings directly against the live statistical model:
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                {[-15, -10, -5, 5, 10, 15, 25].map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    onClick={() => onSimulateBoost(delta)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      delta > 0
                        ? "border-[#3478F6]/30 bg-[#3478F6]/8 text-[#3478F6] hover:bg-[#3478F6] hover:text-white dark:border-[#4F8BFF]/40 dark:text-blue-300"
                        : "border-slate-200 bg-[#F5F7FB] text-[#5A677D] hover:bg-slate-200 hover:text-[#101B33] dark:border-slate-700 dark:bg-[#16233F] dark:text-slate-300"
                    }`}
                  >
                    {delta > 0 ? `+${delta}` : delta} Marks
                  </button>
                ))}
              </div>

              <div className="mt-4 rounded-xl bg-[#F5F7FB] p-3.5 dark:bg-[#16233F]">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold">
                  <span className="text-[#202B3C] dark:text-slate-200">
                    Custom Offset Adjuster
                  </span>
                  <span className="font-mono text-[#3478F6] dark:text-[#4F8BFF] tabular-nums">
                    {whatIfDelta >= 0 ? `+${whatIfDelta}` : whatIfDelta} marks
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={-30}
                    max={30}
                    step={5}
                    value={whatIfDelta}
                    onChange={(e) => setWhatIfDelta(Number(e.target.value))}
                    className="rp-slider flex-1 cursor-pointer bg-slate-200 dark:bg-slate-700"
                  />
                  <button
                    type="button"
                    disabled={whatIfDelta === 0}
                    onClick={() => {
                      onSimulateBoost(whatIfDelta);
                      setWhatIfDelta(0);
                    }}
                    className="rounded-xl bg-[#101B33] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#3478F6] disabled:opacity-40 dark:bg-[#3478F6] cursor-pointer"
                  >
                    Apply Offset
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {/* Real Cross-Shift Normalization Sensitivity */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111C33]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-[#101B33] dark:text-white">
                  Hypothetical Paper Difficulty Scenarios
                </h4>
                <p className="text-xs text-[#5A677D] dark:text-slate-400">
                  Simulates how your exact marks ({shift_analysis.raw_total_marks}) calibrate across easy-to-tough difficulty curves (synthetic scenarios, not official board shift dates).
                </p>
              </div>
              <button
                type="button"
                disabled={loadingShifts}
                onClick={() => void handleCompareAllShifts()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#3478F6] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#2563EB] disabled:opacity-50 cursor-pointer"
              >
                {loadingShifts ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Simulating...
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5" />
                    Simulate All Scenarios
                  </>
                )}
              </button>
            </div>

            {shiftMatrix ? (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-[#5A677D] dark:border-slate-800 dark:text-slate-400">
                      <th className="py-2 pr-3">Hypothetical Scenario</th>
                      <th className="py-2 px-3">Normalized</th>
                      <th className="py-2 px-3">%ile</th>
                      <th className="py-2 pl-3 text-right">Expected AIR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {shiftMatrix.map((item) => {
                      const isCurrent = item.shift_analysis.shift_id === shift_analysis.shift_id;
                      return (
                        <tr
                          key={item.shift_analysis.shift_id}
                          onClick={() => onSelectShift?.(item.shift_analysis.shift_id)}
                          className={`transition ${
                            onSelectShift ? "cursor-pointer hover:bg-[#F5F7FB] dark:hover:bg-[#16233F]" : ""
                          } ${isCurrent ? "bg-blue-50/70 dark:bg-blue-950/30" : ""}`}
                        >
                          <td className="py-2.5 pr-3 font-semibold text-[#101B33] dark:text-white">
                            {item.shift_analysis.shift_label}
                            {isCurrent ? (
                              <span className="ml-2 rounded-full bg-[#3478F6] px-2 py-0.5 text-[10px] text-white">
                                Selected
                              </span>
                            ) : null}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-[#202B3C] dark:text-slate-200">
                            {item.shift_analysis.normalized_marks.toFixed(1)} (
                            {item.shift_analysis.normalization_delta >= 0 ? "+" : ""}
                            {item.shift_analysis.normalization_delta.toFixed(1)})
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#3478F6] dark:text-[#4F8BFF]">
                            {item.predicted_percentile.toFixed(2)}%
                          </td>
                          <td className="py-2.5 pl-3 text-right font-display font-extrabold text-[#101B33] dark:text-white">
                            #{formatRank(item.air_rank.expected)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* TAB 3: Full Category & Cutoff Comparison */}
      {activeTab === "cutoffs" ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111C33]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-[#101B33] dark:text-white">
                Category-Wise Historical Cutoff Comparison
              </h4>
              <p className="text-xs text-[#5A677D] dark:text-slate-400">
                Compares your {result.predicted_percentile.toFixed(2)}%ile estimate against historical
                prior-cycle qualifying percentiles in {blueprint.short_name}.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-[#5A677D] dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 px-3">Historical Cutoff</th>
                  <th className="py-2 px-3">Margin</th>
                  <th className="py-2 px-3">Est. Cat Rank</th>
                  <th className="py-2 pl-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {allCategoryComparisons.map((row) => {
                  const isSelected = row.category_id === category_rank.category_id;
                  const badge = CUTOFF_BADGE[row.status].pill;
                  return (
                    <tr
                      key={row.category_id}
                      className={isSelected ? "bg-blue-50/70 dark:bg-blue-950/30" : ""}
                    >
                      <td className="py-2.5 pr-3 font-bold text-[#101B33] dark:text-white">
                        {row.category_label}
                        {isSelected ? (
                          <span className="ml-1.5 text-[10px] font-semibold text-[#3478F6]">
                            (Yours)
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[#5A677D] dark:text-slate-300">
                        {row.cutoff_percentile}%ile
                      </td>
                      <td
                        className={`py-2.5 px-3 font-mono font-bold ${
                          row.percentile_margin >= 0
                            ? "text-[#16A36A]"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {row.percentile_margin >= 0 ? "+" : ""}
                        {row.percentile_margin.toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#101B33] dark:text-white">
                        #{formatRank(row.estimated_category_rank)}
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${badge}`}
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="mt-3 rounded-xl bg-[#F5F7FB] p-3 text-[11px] leading-relaxed text-[#5A677D] dark:bg-[#16233F] dark:text-slate-300">
            <strong>Admission &amp; Validation Scope:</strong> Use your P10–P90 interval with official
            counselling portals (JoSAA, CSAB, MCC, COAP) to review seat cutoffs.
            {typeof result.model_metadata?.metrics?.val_interval_coverage === "number" ? (
              <>
                {" "}Internal 15% stratified synthetic validation split coverage:{" "}
                <strong>{(result.model_metadata.metrics.val_interval_coverage * 100).toFixed(1)}%</strong>
                {typeof result.model_metadata.metrics.val_median_rel_error === "number"
                  ? ` (median relative error ${(result.model_metadata.metrics.val_median_rel_error * 100).toFixed(2)}%)`
                  : ""}
                {" — synthetic calibration check, not official board scorecard data."}
              </>
            ) : null}
          </p>
        </div>
      ) : null}
    </div>
  );
}
