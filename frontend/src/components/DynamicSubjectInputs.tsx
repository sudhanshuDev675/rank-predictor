"use client";

import type { CSSProperties } from "react";
import { Award, Flame, Minus, Plus, RotateCcw, Sparkles, TrendingUp, Zap } from "lucide-react";

import {
  getExamGradient,
  getScoreTier,
  getSubjectPalette,
  hexToRgba,
} from "@/lib/themeUtils";
import type { ExamBlueprintConfig } from "@/lib/types";

interface DynamicSubjectInputsProps {
  blueprint: ExamBlueprintConfig;
  scores: Record<string, number>;
  onChangeScore: (subjectId: string, value: number) => void;
  onApplyPreset: (targetMarks: number) => void;
}

export function DynamicSubjectInputs({
  blueprint,
  scores,
  onChangeScore,
  onApplyPreset,
}: DynamicSubjectInputsProps) {
  const rawTotal = blueprint.subjects.reduce(
    (sum, s) => sum + (Number.isFinite(scores[s.id]) ? scores[s.id] : 0),
    0
  );
  const totalMax = blueprint.scoring.total_max_marks;
  const totalMin = blueprint.scoring.min_possible_marks;
  const totalSpan = Math.max(totalMax - totalMin, 1);
  const totalPct = Math.min(100, Math.max(0, ((rawTotal - totalMin) / totalSpan) * 100));

  const accent = blueprint.theme_accent || "#4f46e5";
  const dp = blueprint.distribution_profile;
  const stepSize = Math.abs(blueprint.scoring.incorrect_marks) % 1 !== 0 ? 0.5 : 1;
  const tier = getScoreTier(rawTotal, dp);

  const presets = [
    {
      label: "Median",
      marks: dp.median_marks,
      icon: TrendingUp,
      activeClass: "border-sky-500 bg-sky-50 text-sky-800 shadow-xs",
      dotColor: "#0284c7",
    },
    {
      label: "Top 10%",
      marks: dp.top_10_percent_marks,
      icon: Zap,
      activeClass: "border-indigo-500 bg-indigo-50 text-indigo-800 shadow-xs",
      dotColor: "#4f46e5",
    },
    {
      label: "Top 1%",
      marks: dp.top_1_percent_marks,
      icon: Flame,
      activeClass: "border-emerald-500 bg-emerald-50 text-emerald-800 shadow-xs",
      dotColor: "#059669",
    },
    {
      label: "Top 0.1%",
      marks: dp.top_0_1_percent_marks,
      icon: Award,
      activeClass: "border-amber-500 bg-amber-50 text-amber-800 shadow-xs",
      dotColor: "#d97706",
    },
  ];

  const milestoneTicks = [
    { label: "Median", marks: dp.median_marks },
    { label: "Top 10%", marks: dp.top_10_percent_marks },
    { label: "Top 1%", marks: dp.top_1_percent_marks },
    { label: "0.1%", marks: dp.top_0_1_percent_marks },
  ];

  return (
    <div className="space-y-4">
      {/* Header + Quick Presets */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Your Subject Scores</h3>
          <p className="text-xs text-slate-500">
            Slide, tap <span className="font-semibold text-slate-700">+ / -</span>, or pick a score preset
          </p>
        </div>

        <button
          type="button"
          onClick={() => onApplyPreset(dp.median_marks)}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          title="Reset scores to exam median"
        >
          <RotateCcw className="h-3 w-3" />
          Reset
        </button>
      </div>

      {/* Colorful Preset Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {presets.map((preset) => {
          const Icon = preset.icon;
          const isNear = Math.abs(rawTotal - preset.marks) <= Math.max(1, blueprint.subjects.length);
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() => onApplyPreset(preset.marks)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                isNear
                  ? preset.activeClass
                  : "border-slate-200 bg-white text-slate-700 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-xs"
              }`}
            >
              <Icon className="h-3.5 w-3.5" style={{ color: preset.dotColor }} />
              <span>{preset.label}</span>
              <span className="rounded-full bg-slate-900/5 px-1.5 py-0.5 font-mono text-[11px] tabular-nums">
                {preset.marks}
              </span>
            </button>
          );
        })}
      </div>

      {/* Vibrant Interactive Subject Cards */}
      <div className="grid gap-3.5 sm:grid-cols-2">
        {blueprint.subjects.map((subj, idx) => {
          const palette = getSubjectPalette(idx);
          const val = Number.isFinite(scores[subj.id]) ? scores[subj.id] : 0;
          const span = Math.max(subj.max_marks - subj.min_marks, 1);
          const pct = Math.min(100, Math.max(0, ((val - subj.min_marks) / span) * 100));
          const quickStep = span >= 150 ? 5 : stepSize;

          const sliderStyle = {
            "--slider-color": palette.hex,
            "--slider-ring": hexToRgba(palette.hex, 0.22),
            background: `linear-gradient(to right, ${palette.hex} 0%, ${palette.hex} ${pct}%, #e2e8f0 ${pct}%, #e2e8f0 100%)`,
          } as CSSProperties;

          const clampScore = (raw: number) =>
            Math.min(subj.max_marks, Math.max(subj.min_marks, Number(raw.toFixed(1))));

          return (
            <div
              key={subj.id}
              style={{
                borderColor: hexToRgba(palette.hex, 0.24),
                backgroundColor: hexToRgba(palette.hex, 0.03),
              }}
              className="rounded-2xl border p-4 transition-all focus-within:bg-white focus-within:shadow-sm"
            >
              <div className="mb-3 space-y-2">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: palette.hex }}
                  />
                  <label
                    htmlFor={`subj-${subj.id}`}
                    className="text-sm font-bold leading-snug text-slate-900"
                  >
                    {subj.label}
                  </label>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                    <span
                      className={`rounded-full px-2 py-0.5 font-semibold whitespace-nowrap ${palette.badgeBg} ${palette.badgeText}`}
                    >
                      {pct.toFixed(0)}%
                    </span>
                    <span className="whitespace-nowrap">Wt {Math.round(subj.weight * 100)}%</span>
                  </div>

                  {/* Quick Stepper + Exact Input */}
                  <div className="flex shrink-0 items-center rounded-xl border border-slate-200 bg-white p-0.5 shadow-2xs">
                    <button
                      type="button"
                      aria-label={`Decrease ${subj.label}`}
                      onClick={() => onChangeScore(subj.id, clampScore(val - quickStep))}
                      disabled={val <= subj.min_marks}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      id={`subj-${subj.id}`}
                      type="number"
                      min={subj.min_marks}
                      max={subj.max_marks}
                      step={stepSize}
                      value={val}
                      onChange={(e) => {
                        const parsed = Number(e.target.value);
                        const clamped = Number.isFinite(parsed)
                          ? clampScore(parsed)
                          : subj.min_marks;
                        onChangeScore(subj.id, clamped);
                      }}
                      className="w-14 bg-transparent py-1 text-center font-mono text-sm font-bold text-slate-900 tabular-nums focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label={`Increase ${subj.label}`}
                      onClick={() => onChangeScore(subj.id, clampScore(val + quickStep))}
                      disabled={val >= subj.max_marks}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <input
                type="range"
                aria-label={`${subj.label} slider`}
                min={subj.min_marks}
                max={subj.max_marks}
                step={stepSize}
                value={val}
                onChange={(e) => onChangeScore(subj.id, Number(e.target.value))}
                style={sliderStyle}
                className="rp-slider w-full cursor-pointer"
              />

              <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-slate-500 tabular-nums">
                <span>Min {subj.min_marks}</span>
                <span>Max {subj.max_marks}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Vibrant Total Score & Live Landmark Strip */}
      <div
        style={{ background: getExamGradient(accent) }}
        className="rounded-2xl p-4 text-white shadow-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-white/80">
                Total Score
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${tier.className}`}
              >
                <Sparkles className="h-3 w-3" />
                {tier.label}
              </span>
            </div>
            <div className="mt-0.5 text-xs text-white/80 tabular-nums">
              {((rawTotal / Math.max(totalMax, 1)) * 100).toFixed(1)}% of maximum marks (min {totalMin})
            </div>
          </div>

          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="text-3xl font-extrabold tracking-tight">
              {rawTotal % 1 !== 0 ? rawTotal.toFixed(1) : rawTotal.toFixed(0)}
            </span>
            <span className="text-sm font-medium text-white/80">/ {totalMax}</span>
          </div>
        </div>

        {/* Benchmark Landmark Bar */}
        <div className="mt-3.5">
          <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-white/25">
            <div
              className="h-full rounded-full bg-white shadow-xs transition-all duration-300"
              style={{ width: `${totalPct}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[10px] font-medium text-white/85 tabular-nums">
            {milestoneTicks.map((tick) => (
              <button
                key={tick.label}
                type="button"
                onClick={() => onApplyPreset(tick.marks)}
                className="rounded px-1 py-0.5 transition hover:bg-white/15 cursor-pointer"
                title={`Jump to ${tick.label} (${tick.marks} marks)`}
              >
                {tick.label}: {tick.marks}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
