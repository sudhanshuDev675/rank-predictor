"use client";

import { useMemo, useState } from "react";

import { TooltipInfo } from "@/components/TooltipInfo";
import { formatRank } from "@/lib/blueprintUtils";
import { buildCalibratedCurvePoints } from "@/lib/distributionUtils";
import { getSubjectPalette, hexToRgba } from "@/lib/themeUtils";
import type { ExamBlueprintConfig, SubjectInsight } from "@/lib/types";

interface ScoreRankDistributionChartProps {
  blueprint: ExamBlueprintConfig;
  rawMarks: number;
  normalizedMarks: number;
  predictedPercentile: number;
}

export function ScoreRankDistributionChart({
  blueprint,
  rawMarks,
  normalizedMarks,
  predictedPercentile,
}: ScoreRankDistributionChartProps) {
  const { curve, anchors } = useMemo(
    () => buildCalibratedCurvePoints(blueprint, 40),
    [blueprint]
  );

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 620;
  const height = 220;
  const padL = 44;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const minM = blueprint.scoring.min_possible_marks;
  const maxM = blueprint.scoring.total_max_marks;
  const spanM = Math.max(maxM - minM, 1);

  const xForMarks = (m: number) =>
    padL + (Math.min(1, Math.max(0, (m - minM) / spanM)) * plotW);
  const yForPct = (p: number) =>
    padT + (1 - Math.min(100, Math.max(0, p)) / 100) * plotH;

  const linePath = curve
    .map((pt, idx) => `${idx === 0 ? "M" : "L"}${xForMarks(pt.marks).toFixed(1)},${yForPct(pt.percentile).toFixed(1)}`)
    .join(" ");

  const areaPath = `${linePath} L${xForMarks(curve[curve.length - 1].marks).toFixed(1)},${(
    padT + plotH
  ).toFixed(1)} L${xForMarks(curve[0].marks).toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

  const rawX = xForMarks(rawMarks);
  const normX = xForMarks(normalizedMarks);
  const userY = yForPct(predictedPercentile);

  const inspectedAnchor = hoveredIdx !== null ? anchors[hoveredIdx] : null;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111C33]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#5A677D] dark:text-slate-300">
            Calibrated Score-to-Percentile Distribution Curve
          </h4>
          <TooltipInfo
            term="Score Distribution Curve"
            explanation="Plots the blueprint's calibrated Median, Top 10%, Top 1%, and Top 0.1% anchors. Comparing Raw Score vs Shift-Normalized Score shows how paper difficulty shifted your placement."
          />
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1.5 text-[#5A677D] dark:text-slate-300">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-amber-500 bg-white dark:bg-[#111C33]" />
            Raw ({rawMarks})
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#3478F6] dark:text-[#4F8BFF]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#3478F6]" />
            Normalized ({normalizedMarks.toFixed(1)})
          </span>
        </div>
      </div>

      {/* Hover readout chip */}
      <div className="mb-2 min-h-[26px] rounded-xl bg-[#F5F7FB] px-3 py-1.5 text-[11px] font-medium text-[#202B3C] dark:bg-[#16233F] dark:text-slate-200 tabular-nums">
        {inspectedAnchor ? (
          <span>
            <strong className="text-[#3478F6] dark:text-[#4F8BFF]">
              {inspectedAnchor.label}:
            </strong>{" "}
            {inspectedAnchor.marks} marks → ~{inspectedAnchor.percentile}%ile (~AIR #
            {formatRank(inspectedAnchor.estimatedAir)})
          </span>
        ) : (
          <span>
            Hover or tap any benchmark dot along the curve to inspect target marks and estimated AIR thresholds.
          </span>
        )}
      </div>

      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label="Exam score to percentile distribution curve"
        >
          <defs>
            <linearGradient id="erpCurveFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3478F6" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#3478F6" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal Y gridlines */}
          {[0, 25, 50, 75, 100].map((tick) => {
            const y = yForPct(tick);
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-800"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-[#5A677D] text-[10px] font-medium dark:fill-slate-400"
                >
                  {tick}%
                </text>
              </g>
            );
          })}

          {/* Area & Line Curve */}
          <path d={areaPath} fill="url(#erpCurveFill)" />
          <path
            d={linePath}
            fill="none"
            stroke="#3478F6"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Shift Adjustment Connector between Raw & Normalized */}
          {Math.abs(rawMarks - normalizedMarks) >= 0.4 ? (
            <line
              x1={rawX}
              y1={userY}
              x2={normX}
              y2={userY}
              stroke="#16A36A"
              strokeWidth="2"
              strokeDasharray="3 2"
            />
          ) : null}

          {/* Blueprint Anchor Dots */}
          {anchors.map((a, idx) => {
            const cx = xForMarks(a.marks);
            const cy = yForPct(a.percentile);
            const isHovered = hoveredIdx === idx;
            return (
              <g
                key={a.label}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setHoveredIdx((prev) => (prev === idx ? null : idx))}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 6 : 4.2}
                  fill="#ffffff"
                  stroke="#101B33"
                  strokeWidth="2"
                />
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-[#5A677D] text-[9.5px] font-semibold dark:fill-slate-400"
                >
                  {a.marks}
                </text>
              </g>
            );
          })}

          {/* Raw Score Vertical Guide */}
          <line
            x1={rawX}
            y1={padT}
            x2={rawX}
            y2={padT + plotH}
            stroke="#d97706"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
          <circle
            cx={rawX}
            cy={userY}
            r="5"
            fill="#ffffff"
            stroke="#d97706"
            strokeWidth="2.5"
          />

          {/* Normalized User Standing Marker */}
          <circle
            cx={normX}
            cy={userY}
            r="7"
            fill="#16A36A"
            stroke="#ffffff"
            strokeWidth="2.5"
          />
        </svg>
      </div>
    </div>
  );
}

interface SubjectBarChartProps {
  subjects: SubjectInsight[];
  subjectIndexMap?: Record<string, number>;
  trainedAt?: string | null;
}

export function SubjectBarChart({
  subjects,
  subjectIndexMap,
  trainedAt,
}: SubjectBarChartProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111C33]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#5A677D] dark:text-slate-300">
            Subject-Wise Performance Breakdown
          </h4>
          <TooltipInfo
            term="Subject Normalized Strength"
            explanation="Compares your raw score inside each section against the maximum possible score and shows tie-breaker precedence (P1 highest)."
          />
        </div>
        {trainedAt ? (
          <span className="text-[11px] font-medium text-[#5A677D] dark:text-slate-400">
            Model synced {new Date(trainedAt).toLocaleDateString()}
          </span>
        ) : null}
      </div>

      <div className="space-y-3.5">
        {subjects.map((subj, idx) => {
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
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: palette.hex }}
                  />
                  <span className="font-bold text-[#101B33] dark:text-white">{subj.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${palette.badgeBg} ${palette.badgeText}`}
                  >
                    {statusLabel}
                  </span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#5A677D] dark:bg-slate-800 dark:text-slate-400">
                    Tie P{subj.tie_breaker_priority}
                  </span>
                </div>
                <span className="font-mono font-bold text-[#101B33] dark:text-slate-200 tabular-nums">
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
  );
}
