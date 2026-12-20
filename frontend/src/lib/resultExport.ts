import { formatCandidatesCompact, formatRank } from "./blueprintUtils";
import type { PredictResponse } from "./types";

export function buildPredictionShareUrl(
  origin: string,
  examId: string,
  shiftId: string,
  categoryId: string,
  scores: Record<string, number>
): string {
  const url = new URL("/", origin);
  url.searchParams.set("exam", examId);
  if (shiftId) url.searchParams.set("shift", shiftId);
  if (categoryId) url.searchParams.set("cat", categoryId);
  const encodedScores = Object.entries(scores)
    .map(([k, v]) => `${encodeURIComponent(k)}:${Number.isFinite(v) ? v : 0}`)
    .join(",");
  if (encodedScores) {
    url.searchParams.set("scores", encodedScores);
  }
  return url.toString();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function generateResultSharePngBlob(
  result: PredictResponse,
  maxMarks: number
): Promise<Blob | null> {
  if (typeof document === "undefined") return null;

  const width = 1200;
  const height = 675;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Background Navy SaaS canvas
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, "#101B33");
  bgGrad.addColorStop(0.65, "#152546");
  bgGrad.addColorStop(1, "#101B33");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative grid circle glow
  const glow = ctx.createRadialGradient(980, 140, 20, 980, 140, 340);
  glow.addColorStop(0, "rgba(52, 120, 246, 0.28)");
  glow.addColorStop(1, "rgba(52, 120, 246, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Header brand bars
  ctx.fillStyle = "#60A5FA";
  drawRoundedRect(ctx, 56, 52, 10, 20, 3);
  ctx.fill();
  ctx.fillStyle = "#3478F6";
  drawRoundedRect(ctx, 70, 44, 10, 28, 3);
  ctx.fill();
  ctx.fillStyle = "#16A36A";
  drawRoundedRect(ctx, 84, 36, 10, 36, 3);
  ctx.fill();

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 26px Inter, system-ui, sans-serif";
  ctx.fillText("ExamRankPredictor", 108, 66);

  // Verified estimate badge
  ctx.fillStyle = "rgba(22, 163, 106, 0.18)";
  drawRoundedRect(ctx, 824, 40, 320, 38, 19);
  ctx.fill();
  ctx.strokeStyle = "rgba(22, 163, 106, 0.55)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#86EFAC";
  ctx.font = "bold 15px Inter, system-ui, sans-serif";
  ctx.fillText("examrankpredictor.in · Statistical Estimate", 844, 64);

  // Exam title
  ctx.fillStyle = "#94A3B8";
  ctx.font = "600 18px Inter, system-ui, sans-serif";
  ctx.fillText("STATISTICAL RANK & PERCENTILE REPORT", 56, 126);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "800 32px Inter, system-ui, sans-serif";
  const clippedTitle =
    result.exam_name.length > 52 ? `${result.exam_name.slice(0, 50)}…` : result.exam_name;
  ctx.fillText(clippedTitle, 56, 168);

  // Primary Rank Card
  ctx.fillStyle = "#FFFFFF";
  drawRoundedRect(ctx, 56, 200, 1088, 250, 20);
  ctx.fill();

  // Left: Expected AIR / Percentile
  ctx.fillStyle = "#5A677D";
  ctx.font = "bold 16px Inter, system-ui, sans-serif";
  ctx.fillText("EXPECTED ALL-INDIA RANK (P50)", 92, 246);

  ctx.fillStyle = "#101B33";
  ctx.font = "800 66px Inter, system-ui, sans-serif";
  ctx.fillText(`#${formatRank(result.air_rank.expected)}`, 92, 320);

  ctx.fillStyle = "#3478F6";
  ctx.font = "bold 24px Inter, system-ui, sans-serif";
  ctx.fillText(`${result.predicted_percentile.toFixed(2)} Percentile`, 92, 366);

  ctx.fillStyle = "#5A677D";
  ctx.font = "500 17px Inter, system-ui, sans-serif";
  ctx.fillText(
    `Estimated Pool: ${formatCandidatesCompact(result.total_candidates)} candidates`,
    92,
    404
  );

  // Divider
  ctx.fillStyle = "#E2E8F0";
  ctx.fillRect(540, 228, 2, 194);

  // Right metrics grid
  const drawSubStat = (
    label: string,
    val: string,
    sub: string,
    x: number,
    y: number,
    valColor = "#101B33"
  ) => {
    ctx.fillStyle = "#5A677D";
    ctx.font = "bold 14px Inter, system-ui, sans-serif";
    ctx.fillText(label, x, y);
    ctx.fillStyle = valColor;
    ctx.font = "800 30px Inter, system-ui, sans-serif";
    ctx.fillText(val, x, y + 38);
    ctx.fillStyle = "#64748B";
    ctx.font = "500 14px Inter, system-ui, sans-serif";
    ctx.fillText(sub, x, y + 62);
  };

  drawSubStat(
    "BEST-CASE (P10)",
    `#${formatRank(result.air_rank.optimistic)}`,
    "Optimistic bound",
    580,
    252,
    "#16A36A"
  );
  drawSubStat(
    "CONSERVATIVE (P90)",
    `#${formatRank(result.air_rank.conservative)}`,
    "Safe upper bound",
    860,
    252,
    "#D97706"
  );
  drawSubStat(
    "RAW / NORMALIZED SCORE",
    `${result.shift_analysis.raw_total_marks} / ${maxMarks}`,
    `Normalized: ${result.shift_analysis.normalized_marks.toFixed(1)}`,
    580,
    356
  );
  drawSubStat(
    `${result.category_rank.category_label.toUpperCase()} RANK`,
    `#${formatRank(result.category_rank.expected)}`,
    result.category_rank.cutoff_status,
    860,
    356,
    "#3478F6"
  );

  // Subject strip
  ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
  drawRoundedRect(ctx, 56, 476, 1088, 108, 16);
  ctx.fill();

  const subjects = result.subject_breakdown.slice(0, 5);
  const colW = 1040 / Math.max(1, subjects.length);
  subjects.forEach((subj, i) => {
    const sx = 78 + i * colW;
    ctx.fillStyle = "#CBD5E1";
    ctx.font = "600 15px Inter, system-ui, sans-serif";
    const sName = subj.label.length > 18 ? `${subj.label.slice(0, 16)}…` : subj.label;
    ctx.fillText(sName, sx, 512);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 24px Inter, system-ui, sans-serif";
    ctx.fillText(`${subj.marks}/${subj.max_marks}`, sx, 548);
    ctx.fillStyle = "#60A5FA";
    ctx.font = "600 14px Inter, system-ui, sans-serif";
    ctx.fillText(`${subj.percentage_of_max.toFixed(0)}% score`, sx, 570);
  });

  // Footer disclaimer
  ctx.fillStyle = "#94A3B8";
  ctx.font = "500 14px Inter, system-ui, sans-serif";
  ctx.fillText(
    "Statistical 80% confidence interval (P10–P90). Estimate for planning only — verify with official exam body scorecards.",
    56,
    632
  );

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}
