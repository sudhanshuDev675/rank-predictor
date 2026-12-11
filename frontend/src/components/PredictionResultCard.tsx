"use client";

import { Activity, Award, CheckCircle2, Gauge, ShieldAlert, TrendingUp } from "lucide-react";

import { formatCandidatesCompact, formatRank } from "@/lib/blueprintUtils";
import type { PredictResponse } from "@/lib/types";

interface PredictionResultCardProps {
  result: PredictResponse;
  accentColor: string;
}

const CUTOFF_BADGE_STYLES: Record<
  PredictResponse["category_rank"]["cutoff_status"],
  string
> = {
  "Likely Qualified": "bg-emerald-50 text-emerald-700 border-emerald-200",
  Borderline: "bg-amber-50 text-amber-700 border-amber-200",
  "Below Historical Cutoff": "bg-rose-50 text-rose-700 border-rose-200",
};

export function PredictionResultCard({ result, accentColor }: PredictionResultCardProps) {
  const { air_rank, category_rank, shift_analysis, subject_breakdown } = result;
  const deltaSign = shift_analysis.normalization_delta >= 0 ? "+" : "";
  const spread = Math.max(air_rank.conservative - air_rank.optimistic, 1);
  const expectedPos = Math.min(
    94,
    Math.max(6, ((air_rank.expected - air_rank.optimistic) / spread) * 100)
  );

  return (
    <div className="space-y-5">
      {/* Primary Rank Range Banner */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="h-1.5 w-full" style={{ backgroundColor: accentColor }} />
        <div className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-500">
                <Award className="h-4 w-4" style={{ color: accentColor }} />
                Predicted All-India Rank (P50 Median)
              </div>
              <div className="mt-2 flex items-baseline gap-3 tabular-nums">
                <span className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
                  #{formatRank(air_rank.expected)}
                </span>
                <span className="text-sm text-slate-500">
                  of {formatCandidatesCompact(result.total_candidates)} candidates
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-right tabular-nums">
              <div className="text-xs font-medium text-slate-500">Predicted Percentile</div>
              <div className="mt-0.5 text-2xl font-bold text-slate-900">
                {result.predicted_percentile.toFixed(4)}%
              </div>
            </div>
          </div>

          {/* Quantile Interval Range Bar */}
          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-600">
              <span>Optimistic (P10): #{formatRank(air_rank.optimistic)}</span>
              <span className="text-slate-900">80% Confidence Interval</span>
              <span>Conservative (P90): #{formatRank(air_rank.conservative)}</span>
            </div>
            <div className="relative h-3 w-full rounded-full bg-slate-200">
              <div
                className="absolute inset-y-0 left-0 right-0 rounded-full opacity-25"
                style={{ backgroundColor: accentColor }}
              />
              <div
                className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-sm"
                style={{ left: `${expectedPos}%`, backgroundColor: accentColor }}
                title={`Expected Rank #${formatRank(air_rank.expected)}`}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Category Rank & Shift Normalization */}
      <div className="grid gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <TrendingUp className="h-4 w-4 text-slate-700" />
              {category_rank.category_label} Rank
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                CUTOFF_BADGE_STYLES[category_rank.cutoff_status]
              }`}
            >
              {category_rank.cutoff_status === "Likely Qualified" ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" />
              )}
              {category_rank.cutoff_status}
            </span>
          </div>

          <div className="mt-3 text-3xl font-bold text-slate-900 tabular-nums">
            #{formatRank(category_rank.expected)}
          </div>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Range #{formatRank(category_rank.optimistic)} – #{formatRank(category_rank.conservative)} •
            Cutoff ~{category_rank.cutoff_percentile}%ile
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <Gauge className="h-4 w-4 text-slate-700" />
            Equipercentile Shift Normalization
          </div>
          <div className="mt-3 flex items-baseline gap-3 tabular-nums">
            <span className="text-3xl font-bold text-slate-900">
              {shift_analysis.normalized_marks.toFixed(1)}
            </span>
            <span className="text-xs font-medium text-slate-500">
              normalized marks ({deltaSign}
              {shift_analysis.normalization_delta.toFixed(1)} vs raw {shift_analysis.raw_total_marks})
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-600 tabular-nums">
            <span>Shift %ile: {shift_analysis.shift_percentile.toFixed(2)}%</span>
            <span>•</span>
            <span>Z-score: {shift_analysis.shift_z_score.toFixed(2)}</span>
            <span>•</span>
            <span>Difficulty: {shift_analysis.shift_difficulty_index.toFixed(2)}</span>
          </div>
        </div>
      </div>

      {/* Subject Strength Breakdown */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <Activity className="h-4 w-4 text-slate-700" />
            Subject Strength &amp; Tie-Breaker Profile
          </div>
          {result.model_metadata.trained_at ? (
            <span className="text-[11px] text-slate-400">
              Trained {new Date(result.model_metadata.trained_at).toLocaleDateString()}
            </span>
          ) : null}
        </div>

        <div className="space-y-3">
          {subject_breakdown.map((subj) => (
            <div key={subj.subject_id}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-800">{subj.label}</span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                    Tie Priority {subj.tie_breaker_priority}
                  </span>
                </div>
                <span className="font-mono font-medium text-slate-700 tabular-nums">
                  {subj.marks} / {subj.max_marks} ({subj.percentage_of_max.toFixed(1)}%)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${Math.min(100, Math.max(2, subj.normalized_strength))}%`,
                    backgroundColor: accentColor,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
