"use client";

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
  const accent = blueprint.theme_accent || "#2563eb";
  const dp = blueprint.distribution_profile;
  const stepSize = Math.abs(blueprint.scoring.incorrect_marks) % 1 !== 0 ? 0.5 : 1;

  const presets = [
    { label: "Median", marks: dp.median_marks },
    { label: "Top 10%", marks: dp.top_10_percent_marks },
    { label: "Top 1%", marks: dp.top_1_percent_marks },
    { label: "Top 0.1%", marks: dp.top_0_1_percent_marks },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Subject Marks Breakdown</h2>
          <p className="text-xs text-slate-500">
            Inputs generated dynamically from{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
              configs/{blueprint.exam_id}.json
            </code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-slate-500">Presets:</span>
          {presets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onApplyPreset(preset.marks)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
            >
              {preset.label} ({preset.marks})
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {blueprint.subjects.map((subj) => {
          const val = Number.isFinite(scores[subj.id]) ? scores[subj.id] : 0;
          const pct = Math.min(
            100,
            Math.max(0, ((val - subj.min_marks) / Math.max(subj.max_marks - subj.min_marks, 1)) * 100)
          );

          return (
            <div
              key={subj.id}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition-colors focus-within:border-slate-400 focus-within:bg-white"
            >
              <div className="mb-2.5 flex items-start justify-between gap-2">
                <div>
                  <label
                    htmlFor={`subj-${subj.id}`}
                    className="block text-sm font-semibold text-slate-900"
                  >
                    {subj.label}
                  </label>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                    <span>Range {subj.min_marks} to {subj.max_marks}</span>
                    <span>•</span>
                    <span>Weight {Math.round(subj.weight * 100)}%</span>
                    <span>•</span>
                    <span>Tie P{subj.tie_breaker_priority}</span>
                  </div>
                </div>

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
                      ? Math.min(subj.max_marks, Math.max(subj.min_marks, parsed))
                      : subj.min_marks;
                    onChangeScore(subj.id, clamped);
                  }}
                  className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                />
              </div>

              <input
                type="range"
                aria-label={`${subj.label} slider`}
                min={subj.min_marks}
                max={subj.max_marks}
                step={stepSize}
                value={val}
                onChange={(e) => onChangeScore(subj.id, Number(e.target.value))}
                style={{ accentColor: accent }}
                className="h-2 w-full cursor-pointer rounded-lg bg-slate-200"
              />

              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                <span>{subj.min_marks}</span>
                <span className="font-medium text-slate-700">{pct.toFixed(0)}% of span</span>
                <span>{subj.max_marks}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-900 px-4 py-3 text-white">
        <div className="text-xs text-slate-300">
          Raw Total Score (Range {totalMin} to {totalMax})
        </div>
        <div className="flex items-baseline gap-1.5 tabular-nums">
          <span className="text-2xl font-bold tracking-tight">
            {rawTotal % 1 !== 0 ? rawTotal.toFixed(1) : rawTotal.toFixed(0)}
          </span>
          <span className="text-sm text-slate-400">/ {totalMax}</span>
        </div>
      </div>
    </div>
  );
}
