"use client";

import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import {
  AlertCircle,
  Award,
  Flame,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  TrendingUp,
  Zap,
} from "lucide-react";

import { TooltipInfo } from "@/components/TooltipInfo";
import { getScoreTier, getSubjectPalette, hexToRgba } from "@/lib/themeUtils";
import type { ExamBlueprintConfig } from "@/lib/types";

interface DynamicSubjectInputsProps {
  blueprint: ExamBlueprintConfig;
  scores: Record<string, number>;
  onChangeScore: (subjectId: string, value: number) => void;
  onApplyPreset: (targetMarks: number) => void;
  onValidationChange?: (hasErrors: boolean) => void;
}

export function DynamicSubjectInputs({
  blueprint,
  scores,
  onChangeScore,
  onApplyPreset,
  onValidationChange,
}: DynamicSubjectInputsProps) {
  // Draft string state lets students type freely (including clearing or typing '-')
  const [draftInputs, setDraftInputs] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | null>>({});

  // Sync draft text whenever exam changes or external actions (presets / response sheet / what-if) change scores
  useEffect(() => {
    const nextDrafts: Record<string, string> = {};
    for (const subj of blueprint.subjects) {
      const val = Number.isFinite(scores[subj.id]) ? scores[subj.id] : subj.min_marks;
      nextDrafts[subj.id] = String(val);
    }
    setDraftInputs(nextDrafts);
    setFieldErrors({});
  }, [blueprint.exam_id, scores, blueprint.subjects]);

  useEffect(() => {
    const hasErr = Object.values(fieldErrors).some((msg) => Boolean(msg));
    onValidationChange?.(hasErr);
  }, [fieldErrors, onValidationChange]);

  const rawTotal = blueprint.subjects.reduce(
    (sum, s) => sum + (Number.isFinite(scores[s.id]) ? scores[s.id] : 0),
    0
  );
  const totalMax = blueprint.scoring.total_max_marks;
  const totalMin = blueprint.scoring.min_possible_marks;
  const totalSpan = Math.max(totalMax - totalMin, 1);
  const totalPct = Math.min(100, Math.max(0, ((rawTotal - totalMin) / totalSpan) * 100));

  const dp = blueprint.distribution_profile;
  const stepSize = Math.abs(blueprint.scoring.incorrect_marks) % 1 !== 0 ? 0.5 : 1;
  const tier = getScoreTier(rawTotal, dp);

  const presets = [
    {
      label: "Median",
      marks: dp.median_marks,
      icon: TrendingUp,
      dotColor: "#3478F6",
    },
    {
      label: "Top 10%",
      marks: dp.top_10_percent_marks,
      icon: Zap,
      dotColor: "#1D4ED8",
    },
    {
      label: "Top 1%",
      marks: dp.top_1_percent_marks,
      icon: Flame,
      dotColor: "#16A36A",
    },
    {
      label: "Top 0.1%",
      marks: dp.top_0_1_percent_marks,
      icon: Award,
      dotColor: "#D97706",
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
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <h3 className="text-sm font-bold text-[#101B33] dark:text-white">
              Section-Wise Expected Marks
            </h3>
            <TooltipInfo
              term="Section Weights & Tie-Breaker Priority"
              explanation="Subject weights reflect each section's share of total marks, while Priority tags (P1, P2...) capture tie-breaking order when two candidates tie on total marks."
            />
          </div>
          <p className="text-xs text-[#5A677D] dark:text-slate-400">
            Drag sliders, tap + / -, type exact scores, or choose a calibrated benchmark preset.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onApplyPreset(dp.median_marks)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#5A677D] transition hover:border-slate-300 hover:text-[#101B33] dark:border-slate-700 dark:bg-[#16233F] dark:text-slate-300 dark:hover:text-white cursor-pointer"
          title="Reset marks to exam median"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </button>
      </div>

      {/* Benchmark Preset Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {presets.map((preset) => {
          const Icon = preset.icon;
          const isNear = Math.abs(rawTotal - preset.marks) <= Math.max(1, blueprint.subjects.length);
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() => onApplyPreset(preset.marks)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                isNear
                  ? "border-[#3478F6] bg-[#3478F6]/10 text-[#101B33] ring-1 ring-[#3478F6]/30 dark:bg-[#3478F6]/20 dark:text-white"
                  : "border-slate-200 bg-[#F5F7FB] text-[#202B3C] hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-[#16233F] dark:text-slate-200 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className="h-3.5 w-3.5" style={{ color: preset.dotColor }} />
              <span>{preset.label}</span>
              <span className="rounded-md bg-white px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#101B33] shadow-2xs dark:bg-[#0B1221] dark:text-slate-200 tabular-nums">
                {preset.marks}
              </span>
            </button>
          );
        })}
      </div>

      {/* Interactive Subject Grid */}
      <div className="grid gap-3.5 sm:grid-cols-2">
        {blueprint.subjects.map((subj, idx) => {
          const palette = getSubjectPalette(idx);
          const val = Number.isFinite(scores[subj.id]) ? scores[subj.id] : 0;
          const draftStr = draftInputs[subj.id] ?? String(val);
          const error = fieldErrors[subj.id];
          const span = Math.max(subj.max_marks - subj.min_marks, 1);
          const pct = Math.min(100, Math.max(0, ((val - subj.min_marks) / span) * 100));
          const quickStep = span >= 150 ? 5 : stepSize;

          const sliderStyle = {
            "--slider-color": palette.hex,
            "--slider-ring": hexToRgba(palette.hex, 0.22),
            background: `linear-gradient(to right, ${palette.hex} 0%, ${palette.hex} ${pct}%, #cbd5e1 ${pct}%, #cbd5e1 100%)`,
          } as CSSProperties;

          const clampScore = (raw: number) =>
            Math.min(subj.max_marks, Math.max(subj.min_marks, Number(raw.toFixed(2))));

          const handleTextChange = (nextRaw: string) => {
            setDraftInputs((prev) => ({ ...prev, [subj.id]: nextRaw }));
            if (nextRaw.trim() === "" || nextRaw.trim() === "-" || nextRaw.trim() === ".") {
              setFieldErrors((prev) => ({
                ...prev,
                [subj.id]: `Enter a value between ${subj.min_marks} and ${subj.max_marks}.`,
              }));
              return;
            }
            const parsed = Number(nextRaw);
            if (!Number.isFinite(parsed)) {
              setFieldErrors((prev) => ({
                ...prev,
                [subj.id]: "Must be a valid number.",
              }));
              return;
            }
            if (parsed < subj.min_marks || parsed > subj.max_marks) {
              setFieldErrors((prev) => ({
                ...prev,
                [subj.id]: `Allowed range: ${subj.min_marks} to ${subj.max_marks} marks.`,
              }));
              return;
            }
            setFieldErrors((prev) => ({ ...prev, [subj.id]: null }));
            onChangeScore(subj.id, Number(parsed.toFixed(2)));
          };

          const handleBlur = () => {
            const parsed = Number(draftStr);
            if (!Number.isFinite(parsed) || draftStr.trim() === "") {
              setDraftInputs((prev) => ({ ...prev, [subj.id]: String(val) }));
              setFieldErrors((prev) => ({ ...prev, [subj.id]: null }));
              return;
            }
            const clamped = clampScore(parsed);
            setDraftInputs((prev) => ({ ...prev, [subj.id]: String(clamped) }));
            setFieldErrors((prev) => ({ ...prev, [subj.id]: null }));
            if (clamped !== val) {
              onChangeScore(subj.id, clamped);
            }
          };

          return (
            <div
              key={subj.id}
              className={`rounded-2xl border p-4 transition-all ${
                error
                  ? "border-rose-300 bg-rose-50/40 dark:border-rose-700 dark:bg-rose-950/20"
                  : "border-slate-200 bg-[#F5F7FB]/70 focus-within:border-[#3478F6] focus-within:bg-white dark:border-slate-700/80 dark:bg-[#16233F]/75 dark:focus-within:border-[#4F8BFF] dark:focus-within:bg-[#16233F]"
              }`}
            >
              <div className="mb-3 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: palette.hex }}
                    />
                    <label
                      htmlFor={`subj-${subj.id}`}
                      className="text-sm font-bold leading-snug text-[#101B33] dark:text-white"
                    >
                      {subj.label}
                    </label>
                  </div>
                  <span className="shrink-0 rounded-md bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#5A677D] ring-1 ring-slate-200 dark:bg-[#0B1221] dark:text-slate-300 dark:ring-slate-700">
                    P{subj.tie_breaker_priority}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#5A677D] dark:text-slate-400">
                    <span
                      className={`rounded-full px-2 py-0.5 font-semibold whitespace-nowrap ${palette.badgeBg} ${palette.badgeText}`}
                    >
                      {pct.toFixed(0)}%
                    </span>
                    <span className="whitespace-nowrap">
                      Weight {Math.round(subj.weight * 100)}%
                    </span>
                  </div>

                  {/* Touch-Friendly Stepper + Validated Number Field */}
                  <div className="flex shrink-0 items-center rounded-xl border border-slate-200 bg-white p-0.5 shadow-2xs dark:border-slate-700 dark:bg-[#0B1221]">
                    <button
                      type="button"
                      aria-label={`Decrease ${subj.label}`}
                      onClick={() => onChangeScore(subj.id, clampScore(val - quickStep))}
                      disabled={val <= subj.min_marks}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5A677D] transition hover:bg-slate-100 hover:text-[#101B33] disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      id={`subj-${subj.id}`}
                      type="number"
                      min={subj.min_marks}
                      max={subj.max_marks}
                      step={stepSize}
                      value={draftStr}
                      placeholder={String(Math.round((subj.min_marks + subj.max_marks) / 2))}
                      aria-invalid={Boolean(error)}
                      onChange={(e) => handleTextChange(e.target.value)}
                      onBlur={handleBlur}
                      className="w-16 bg-transparent py-1 text-center font-mono text-sm font-bold text-[#101B33] tabular-nums focus:outline-none dark:text-white"
                    />
                    <button
                      type="button"
                      aria-label={`Increase ${subj.label}`}
                      onClick={() => onChangeScore(subj.id, clampScore(val + quickStep))}
                      disabled={val >= subj.max_marks}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5A677D] transition hover:bg-slate-100 hover:text-[#101B33] disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <input
                type="range"
                aria-label={`${subj.label} score slider`}
                min={subj.min_marks}
                max={subj.max_marks}
                step={stepSize}
                value={val}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, [subj.id]: null }));
                  onChangeScore(subj.id, next);
                }}
                style={sliderStyle}
                className="rp-slider w-full cursor-pointer"
              />

              <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-[#5A677D] dark:text-slate-400 tabular-nums">
                <span>Min {subj.min_marks}</span>
                <span>Max {subj.max_marks}</span>
              </div>

              {error ? (
                <div className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* Navy Total Score & Landmark Strip */}
      <div className="rounded-2xl bg-[#101B33] p-4 text-white shadow-sm ring-1 ring-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Composite Raw Total
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${tier.className}`}
              >
                <Sparkles className="h-3 w-3" />
                {tier.label}
              </span>
            </div>
            <div className="mt-0.5 text-xs text-slate-300 tabular-nums">
              {((rawTotal / Math.max(totalMax, 1)) * 100).toFixed(1)}% of ceiling (range {totalMin} to{" "}
              {totalMax})
            </div>
          </div>

          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="font-display text-3xl font-extrabold tracking-tight text-white">
              {rawTotal % 1 !== 0 ? rawTotal.toFixed(1) : rawTotal.toFixed(0)}
            </span>
            <span className="text-sm font-medium text-slate-300">/ {totalMax}</span>
          </div>
        </div>

        {/* Benchmark Landmark Bar */}
        <div className="mt-3.5">
          <div className="relative h-2 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#3478F6] to-[#16A36A] transition-all duration-300"
              style={{ width: `${totalPct}%` }}
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[11px] font-medium text-slate-300 tabular-nums">
            {milestoneTicks.map((tick) => (
              <button
                key={tick.label}
                type="button"
                onClick={() => onApplyPreset(tick.marks)}
                className="rounded-md px-1.5 py-0.5 transition hover:bg-white/10 hover:text-white cursor-pointer"
                title={`Set total near ${tick.label} (${tick.marks} marks)`}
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
