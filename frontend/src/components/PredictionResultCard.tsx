"use client";

import { useState } from "react";
import {
  Activity,
  Award,
  Check,
  CheckCircle2,
  Gauge,
  Loader2,
  Share2,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from "lucide-react";

import { formatCandidatesCompact, formatRank } from "@/lib/blueprintUtils";
import {
  getExamGradient,
  getExamSecondaryAccent,
  getSubjectPalette,
  hexToRgba,
} from "@/lib/themeUtils";
import type { PredictResponse } from "@/lib/types";

interface PredictionResultCardProps {
  result: PredictResponse;
  accentColor: string;
  isUpdating?: boolean;
  subjectIndexMap?: Record<string, number>;
  onSimulateBoost?: (deltaMarks: number) => void;
}

const CUTOFF_CARD_STYLES: Record<
  PredictResponse["category_rank"]["cutoff_status"],
  {
    card: string;
    badge: string;
    iconColor: string;
  }
> = {
  "Likely Qualified": {
    card: "border-emerald-200/90 bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/70",
    badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
    iconColor: "text-emerald-600",
  },
  Borderline: {
    card: "border-amber-200/90 bg-gradient-to-br from-amber-50/90 via-white to-orange-50/70",
    badge: "bg-amber-100 text-amber-800 border-amber-200",
    iconColor: "text-amber-600",
  },
  "Below Historical Cutoff": {
    card: "border-rose-200/90 bg-gradient-to-br from-rose-50/90 via-white to-pink-50/70",
    badge: "bg-rose-100 text-rose-800 border-rose-200",
    iconColor: "text-rose-600",
  },
};

export function PredictionResultCard({
  result,
  accentColor,
  isUpdating = false,
  subjectIndexMap,
  onSimulateBoost,
}: PredictionResultCardProps) {
  const [copied, setCopied] = useState(false);

  const { air_rank, category_rank, shift_analysis, subject_breakdown } = result;
  const deltaSign = shift_analysis.normalization_delta >= 0 ? "+" : "";
  const spread = Math.max(air_rank.conservative - air_rank.optimistic, 1);
  const expectedPos = Math.min(
    94,
    Math.max(6, ((air_rank.expected - air_rank.optimistic) / spread) * 100)
  );

  const secondaryAccent = getExamSecondaryAccent(accentColor);
  const percentilePct = Math.min(100, Math.max(0, result.predicted_percentile));
  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - percentilePct / 100);

  const cutoffDelta = result.predicted_percentile - category_rank.cutoff_percentile;
  const cutoffStyle = CUTOFF_CARD_STYLES[category_rank.cutoff_status];

  const handleCopySummary = async () => {
    const summary = `${result.exam_name} Rank Prediction: Expected Rank #${formatRank(
      air_rank.expected
    )} (Range #${formatRank(air_rank.optimistic)}–#${formatRank(
      air_rank.conservative
    )}), ${result.predicted_percentile.toFixed(2)}%ile · ${category_rank.category_label} #${formatRank(
      category_rank.expected
    )} (${category_rank.cutoff_status})`;
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="animate-fade-slide-up space-y-4">
      {/* Vibrant Gradient Hero Result Banner */}
      <div
        style={{ background: getExamGradient(accentColor) }}
        className="relative overflow-hidden rounded-3xl p-6 text-white shadow-lg"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/10 blur-2xl"
        />

        <div className="relative flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold backdrop-blur-xs">
              <Award className="h-3.5 w-3.5" />
              {result.rank_scale === "PERCENTILE_FIRST"
                ? "Percentile & Rank Estimate"
                : "All-India Rank Estimate"}
            </span>
            {isUpdating ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-medium text-white/95">
                <Loader2 className="h-3 w-3 animate-spin" />
                Updating
              </span>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold text-white transition hover:bg-white/30 cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
            {copied ? "Copied!" : "Copy Result"}
          </button>
        </div>

        <div className="relative mt-5 flex flex-wrap items-center justify-between gap-5">
          <div>
            {result.rank_scale === "PERCENTILE_FIRST" ? (
              <>
                <div className="text-xs font-semibold uppercase tracking-wider text-white/80">
                  Predicted Percentile
                </div>
                <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                  <span className="text-4xl font-extrabold tracking-tight sm:text-5xl">
                    {result.predicted_percentile.toFixed(2)}%
                  </span>
                  <span className="text-sm font-medium text-white/85">ile</span>
                </div>
                <div className="mt-2 inline-flex items-center gap-2 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold backdrop-blur-xs tabular-nums">
                  <span>Expected Rank: #{formatRank(air_rank.expected)}</span>
                  <span className="text-white/60">·</span>
                  <span className="text-white/90">
                    of {formatCandidatesCompact(result.total_candidates)} pool
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="text-xs font-semibold uppercase tracking-wider text-white/80">
                  Expected All-India Rank (P50)
                </div>
                <div className="mt-1 flex items-baseline gap-3 tabular-nums">
                  <span className="text-4xl font-extrabold tracking-tight sm:text-5xl">
                    #{formatRank(air_rank.expected)}
                  </span>
                </div>
                <div className="mt-2 inline-flex items-center gap-2 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold backdrop-blur-xs tabular-nums">
                  <span>Out of {formatCandidatesCompact(result.total_candidates)} candidates</span>
                </div>
              </>
            )}
          </div>

          {/* Circular Percentile Ring Gauge */}
          <div className="flex items-center gap-3 rounded-2xl bg-white/15 px-4 py-3 backdrop-blur-sm">
            <div className="relative flex h-24 w-24 items-center justify-center">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
                <circle
                  cx="48"
                  cy="48"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="8"
                />
                <circle
                  cx="48"
                  cy="48"
                  r={ringRadius}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  className="transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center tabular-nums">
                <span className="text-sm font-extrabold">
                  {result.predicted_percentile.toFixed(1)}%
                </span>
                <span className="text-[10px] font-medium text-white/80">%ile</span>
              </div>
            </div>
            <div className="hidden text-xs sm:block">
              <div className="font-semibold text-white">Standing</div>
              <div className="mt-0.5 text-white/85 tabular-nums">
                Ahead of {result.predicted_percentile.toFixed(2)}%
              </div>
              <div className="text-white/75">of test takers</div>
            </div>
          </div>
        </div>

        {/* 80% Confidence Rank Spectrum */}
        <div className="relative mt-5 rounded-2xl bg-white/95 p-4 text-slate-900 shadow-xs">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-emerald-700">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Best Case: #{formatRank(air_rank.optimistic)}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
              Expected Range (80% CI)
            </span>
            <span className="inline-flex items-center gap-1.5 text-amber-700">
              Safe Case: #{formatRank(air_rank.conservative)}
              <span className="h-2 w-2 rounded-full bg-amber-500" />
            </span>
          </div>

          <div className="relative h-3.5 w-full rounded-full bg-gradient-to-r from-emerald-200 via-sky-200 to-amber-200">
            <div
              className="absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-3 border-white shadow-md transition-all duration-300"
              style={{
                left: `${expectedPos}%`,
                background: `linear-gradient(135deg, ${accentColor}, ${secondaryAccent})`,
              }}
              title={`Expected Rank #${formatRank(air_rank.expected)}`}
            />
          </div>

          <p className="mt-2 text-center text-[11px] text-slate-500 tabular-nums">
            Most candidates with this profile finish between{" "}
            <span className="font-semibold text-slate-800">#{formatRank(air_rank.optimistic)}</span>{" "}
            and{" "}
            <span className="font-semibold text-slate-800">#{formatRank(air_rank.conservative)}</span>.
          </p>
        </div>
      </div>

      {/* Interactive What-If Score Simulator */}
      {onSimulateBoost ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-200/80 bg-gradient-to-r from-indigo-50/90 via-violet-50/70 to-fuchsia-50/80 px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-950">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            <span>Interactive What-If Explorer:</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {[-10, 5, 10, 20].map((delta) => (
              <button
                key={delta}
                type="button"
                onClick={() => onSimulateBoost(delta)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition hover:-translate-y-0.5 cursor-pointer ${
                  delta > 0
                    ? "bg-white text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-600 hover:text-white"
                    : "bg-white/80 text-slate-600 ring-1 ring-slate-200 hover:bg-slate-200"
                }`}
              >
                {delta > 0 ? `+${delta}` : delta} Marks
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Category Rank & Shift Effect Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className={`rounded-2xl border p-5 shadow-2xs ${cutoffStyle.card}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600">
              <TrendingUp className={`h-4 w-4 shrink-0 ${cutoffStyle.iconColor}`} />
              <span>{category_rank.category_label} Rank</span>
            </div>
            <span
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cutoffStyle.badge}`}
            >
              {category_rank.cutoff_status === "Likely Qualified" ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" />
              )}
              {category_rank.cutoff_status}
            </span>
          </div>

          <div className="mt-3 text-3xl font-extrabold text-slate-900 tabular-nums">
            #{formatRank(category_rank.expected)}
          </div>
          <p className="mt-1 text-xs font-medium text-slate-600 tabular-nums">
            Range #{formatRank(category_rank.optimistic)} – #{formatRank(category_rank.conservative)}
          </p>
          <div className="mt-2.5 rounded-xl bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-700 tabular-nums">
            {cutoffDelta >= 0 ? (
              <span className="text-emerald-700">
                +{cutoffDelta.toFixed(2)}% above cutoff ({category_rank.cutoff_percentile}%ile)
              </span>
            ) : (
              <span className="text-rose-700">
                {Math.abs(cutoffDelta).toFixed(2)}% below cutoff ({category_rank.cutoff_percentile}%ile)
              </span>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-sky-200/80 bg-gradient-to-br from-sky-50/80 via-white to-indigo-50/60 p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600">
              <Gauge className="h-4 w-4 shrink-0 text-sky-600" />
              <span>Shift-Adjusted Score</span>
            </div>
            <span
              className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                shift_analysis.normalization_delta > 0.25
                  ? "bg-emerald-100 text-emerald-800"
                  : shift_analysis.normalization_delta < -0.25
                  ? "bg-amber-100 text-amber-800"
                  : "bg-sky-100 text-sky-800"
              }`}
            >
              {deltaSign}
              {shift_analysis.normalization_delta.toFixed(1)} marks
            </span>
          </div>

          <div className="mt-3 flex items-baseline gap-2.5 tabular-nums">
            <span className="text-3xl font-extrabold text-slate-900">
              {shift_analysis.normalized_marks.toFixed(1)}
            </span>
            <span className="text-xs font-medium text-slate-500">
              normalized from {shift_analysis.raw_total_marks} raw
            </span>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-2 text-xs font-medium text-slate-600 tabular-nums">
            <span className="rounded-lg bg-white/90 px-2.5 py-1 ring-1 ring-sky-200/70">
              Shift %ile: {shift_analysis.shift_percentile.toFixed(1)}%
            </span>
            <span className="rounded-lg bg-white/90 px-2.5 py-1 ring-1 ring-sky-200/70">
              Z-score: {shift_analysis.shift_z_score >= 0 ? "+" : ""}
              {shift_analysis.shift_z_score.toFixed(2)}
            </span>
          </div>
        </div>
      </div>

      {/* Colorful Subject Performance Breakdown */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-5 shadow-2xs">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600">
            <Activity className="h-4 w-4" style={{ color: accentColor }} />
            Subject Strength Overview
          </div>
          {result.model_metadata.trained_at ? (
            <span className="text-[11px] font-medium text-slate-400">
              Model updated {new Date(result.model_metadata.trained_at).toLocaleDateString()}
            </span>
          ) : null}
        </div>

        <div className="space-y-3.5">
          {subject_breakdown.map((subj, idx) => {
            const colorIndex = subjectIndexMap?.[subj.subject_id] ?? idx;
            const palette = getSubjectPalette(colorIndex);
            const barWidth = Math.min(100, Math.max(4, subj.normalized_strength));
            const statusLabel =
              subj.percentage_of_max >= 70
                ? "Strong"
                : subj.percentage_of_max >= 45
                ? "Balanced"
                : "Focus Area";

            return (
              <div key={subj.subject_id}>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: palette.hex }}
                    />
                    <span className="font-bold text-slate-800">{subj.label}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${palette.badgeBg} ${palette.badgeText}`}
                    >
                      {statusLabel}
                    </span>
                  </div>
                  <span className="font-mono font-bold text-slate-700 tabular-nums">
                    {subj.marks} / {subj.max_marks} ({subj.percentage_of_max.toFixed(0)}%)
                  </span>
                </div>
                <div
                  className="h-2.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: hexToRgba(palette.hex, 0.14) }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${barWidth}%`,
                      backgroundColor: palette.hex,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
