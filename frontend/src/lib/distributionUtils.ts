import type {
  CategoryConfig,
  ExamBlueprintConfig,
} from "./types";

export interface CurveSamplePoint {
  marks: number;
  percentile: number;
  estimatedAir: number;
  label?: string;
}

export interface CategoryCutoffComparisonRow {
  category_id: string;
  category_label: string;
  cutoff_percentile: number;
  population_share_pct: number;
  estimated_category_rank: number;
  percentile_margin: number;
  status: "Likely Qualified" | "Borderline" | "Below Historical Cutoff";
}

function fitMonotoneSlopes(x: number[], y: number[]): number[] {
  const n = x.length;
  const h: number[] = [];
  const delta: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    const dx = Math.max(x[i + 1] - x[i], 1e-9);
    h.push(dx);
    delta.push((y[i + 1] - y[i]) / dx);
  }

  const d = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i += 1) {
    if (delta[i - 1] * delta[i] > 0) {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      d[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
    }
  }

  d[0] = ((2 * h[0] + h[1]) * delta[0] - h[0] * delta[1]) / Math.max(h[0] + h[1], 1e-9);
  if (d[0] * delta[0] <= 0) {
    d[0] = 0;
  } else if (Math.abs(d[0]) > 3 * Math.abs(delta[0])) {
    d[0] = 3 * delta[0];
  }

  const last = n - 1;
  d[last] =
    ((2 * h[last - 1] + h[last - 2]) * delta[last - 1] - h[last - 1] * delta[last - 2]) /
    Math.max(h[last - 1] + h[last - 2], 1e-9);
  if (d[last] * delta[last - 1] <= 0) {
    d[last] = 0;
  } else if (Math.abs(d[last]) > 3 * Math.abs(delta[last - 1])) {
    d[last] = 3 * delta[last - 1];
  }

  return d;
}

function evalPchip(x: number[], y: number[], d: number[], xi: number): number {
  const clipped = Math.min(x[x.length - 1], Math.max(x[0], xi));
  let idx = 0;
  for (let i = 0; i < x.length - 1; i += 1) {
    if (clipped >= x[i]) idx = i;
  }
  const h = Math.max(x[idx + 1] - x[idx], 1e-9);
  const t = (clipped - x[idx]) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;
  return h00 * y[idx] + h10 * h * d[idx] + h01 * y[idx + 1] + h11 * h * d[idx + 1];
}

/**
 * Mirrors ml_pipeline/data_generator.py anchor curve interpolation directly
 * from the active exam blueprint's distribution_profile.
 */
export function buildCalibratedCurvePoints(
  blueprint: ExamBlueprintConfig,
  samples = 36
): {
  curve: CurveSamplePoint[];
  anchors: CurveSamplePoint[];
} {
  const dp = blueprint.distribution_profile;
  const minM = blueprint.scoring.min_possible_marks;
  const maxM = blueprint.scoring.total_max_marks;

  let low10 = minM;
  if (dp.median_marks > minM) {
    let rawLow = Math.max(
      minM + 0.05 * (dp.median_marks - minM),
      dp.median_marks - 0.85 * (dp.top_10_percent_marks - dp.median_marks)
    );
    if (dp.score_curve === "bimodal_competitive") {
      rawLow = Math.max(
        minM + 0.05 * (dp.median_marks - minM),
        dp.median_marks - 0.55 * (dp.top_10_percent_marks - dp.median_marks)
      );
    }
    low10 = Math.min(rawLow, dp.median_marks - Math.max(0.25, 0.1 * (dp.median_marks - minM)));
    low10 = Math.max(low10, minM + 0.02 * (dp.median_marks - minM));
  }

  const percentiles = [0.0001, 0.1, 0.5, 0.9, 0.99, 0.999, 0.999995];
  const marks = [
    minM,
    low10,
    dp.median_marks,
    dp.top_10_percent_marks,
    dp.top_1_percent_marks,
    dp.top_0_1_percent_marks,
    maxM,
  ];
  for (let i = 1; i < marks.length; i += 1) {
    if (marks[i] <= marks[i - 1]) {
      marks[i] = marks[i - 1] + 0.25;
    }
  }

  const uGrid = percentiles.map((p) => -Math.log10(1.0 - p));
  const slopes = fitMonotoneSlopes(marks, uGrid);

  const curve: CurveSamplePoint[] = [];
  const totalSpan = Math.max(maxM - minM, 1);
  for (let i = 0; i <= samples; i += 1) {
    const m = minM + (totalSpan * i) / samples;
    const u = evalPchip(marks, uGrid, slopes, m);
    const pct = Math.min(99.999, Math.max(0.01, (1 - Math.pow(10, -u)) * 100));
    const estAir = Math.min(
      blueprint.total_candidates,
      Math.max(1, Math.round(blueprint.total_candidates * (1 - pct / 100)))
    );
    curve.push({
      marks: Number(m.toFixed(1)),
      percentile: Number(pct.toFixed(2)),
      estimatedAir: estAir,
    });
  }

  const anchorDefs: Array<{ marks: number; pct: number; label: string }> = [
    { marks: dp.median_marks, pct: 50, label: "Median (50%ile)" },
    { marks: dp.top_10_percent_marks, pct: 90, label: "Top 10% (90%ile)" },
    { marks: dp.top_1_percent_marks, pct: 99, label: "Top 1% (99%ile)" },
    { marks: dp.top_0_1_percent_marks, pct: 99.9, label: "Top 0.1% (99.9%ile)" },
    { marks: maxM, pct: 99.999, label: "Max Score" },
  ];

  const anchors: CurveSamplePoint[] = anchorDefs.map((item) => ({
    marks: item.marks,
    percentile: item.pct,
    estimatedAir: Math.max(
      1,
      Math.round(blueprint.total_candidates * (1 - item.pct / 100))
    ),
    label: item.label,
  }));

  return { curve, anchors };
}

/**
 * Computes qualifying status & category rank estimates across all configured reservation
 * categories in an exam blueprint, using the same rules as ml_pipeline/predictor.py.
 */
export function computeAllCategoryCutoffs(
  categories: CategoryConfig[],
  totalCandidates: number,
  predictedPercentile: number,
  expectedAir: number
): CategoryCutoffComparisonRow[] {
  return categories.map((cat) => {
    const catMax = Math.max(1, Math.round(totalCandidates * cat.population_share));
    const estRank =
      cat.rank_ratio_multiplier >= 0.999
        ? expectedAir
        : Math.min(
            expectedAir,
            catMax,
            Math.max(1, Math.round(expectedAir * cat.rank_ratio_multiplier))
          );

    const margin = Number((predictedPercentile - cat.cutoff_percentile).toFixed(2));
    let status: CategoryCutoffComparisonRow["status"] = "Below Historical Cutoff";
    if (predictedPercentile >= cat.cutoff_percentile + 1.5) {
      status = "Likely Qualified";
    } else if (predictedPercentile >= cat.cutoff_percentile - 2.0) {
      status = "Borderline";
    }

    return {
      category_id: cat.id,
      category_label: cat.label,
      cutoff_percentile: cat.cutoff_percentile,
      population_share_pct: Number((cat.population_share * 100).toFixed(1)),
      estimated_category_rank: estRank,
      percentile_margin: margin,
      status,
    };
  });
}
