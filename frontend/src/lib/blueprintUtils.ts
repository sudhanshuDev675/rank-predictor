import type { ExamBlueprintConfig, SubjectConfig } from "./types";

export function formatRank(rank: number): string {
  return new Intl.NumberFormat("en-IN").format(Math.max(1, Math.round(rank)));
}

export function formatCandidatesCompact(count: number): string {
  if (count >= 100000) {
    return `${(count / 100000).toFixed(2).replace(/\.00$/, "")}L`;
  }
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return String(count);
}

export function allocateSubjectScoresForTarget(
  blueprint: ExamBlueprintConfig,
  targetTotal: number
): Record<string, number> {
  const { total_max_marks, min_possible_marks, correct_marks, incorrect_marks } = blueprint.scoring;
  const clampedTarget = Math.min(total_max_marks, Math.max(min_possible_marks, targetTotal));
  const span = Math.max(total_max_marks - min_possible_marks, 1);
  const progress = Math.min(1, Math.max(0, (clampedTarget - min_possible_marks) / span));

  const integerGranularity =
    Number.isInteger(clampedTarget) &&
    Number.isInteger(correct_marks) &&
    Number.isInteger(incorrect_marks) &&
    blueprint.subjects.every((s) => Number.isInteger(s.min_marks) && Number.isInteger(s.max_marks));

  // Choose discrete step (1 mark for integer-marked exams, 0.25/0.5 for decimal negative schemes)
  const step = integerGranularity ? 1 : Math.abs(incorrect_marks) % 0.5 !== 0 ? 0.25 : 0.5;
  const scale = Math.round(1 / step);
  const targetUnits = Math.round(clampedTarget * scale);

  const rawEntries = blueprint.subjects.map((subj, idx) => {
    const subjSpan = subj.max_marks - subj.min_marks;
    const raw = subj.min_marks + progress * subjSpan;
    const rawUnits = raw * scale;
    const minUnits = Math.ceil(subj.min_marks * scale);
    const maxUnits = Math.floor(subj.max_marks * scale);
    const baseUnits = Math.min(maxUnits, Math.max(minUnits, Math.floor(rawUnits + 1e-9)));
    return {
      id: subj.id,
      idx,
      prio: subj.tie_breaker_priority ?? idx + 1,
      minUnits,
      maxUnits,
      units: baseUnits,
      frac: rawUnits - baseUnits,
    };
  });

  let currentUnits = rawEntries.reduce((acc, item) => acc + item.units, 0);
  let guard = 0;

  // Largest-remainder unit redistribution so subject allocations sum EXACTLY to clampedTarget
  while (currentUnits < targetUnits && guard < 1000) {
    guard += 1;
    const candidates = rawEntries
      .filter((e) => e.units < e.maxUnits)
      .sort((a, b) => b.frac - a.frac || a.prio - b.prio || a.idx - b.idx);
    if (candidates.length === 0) break;
    candidates[0].units += 1;
    candidates[0].frac -= 1;
    currentUnits += 1;
  }

  while (currentUnits > targetUnits && guard < 1000) {
    guard += 1;
    const candidates = rawEntries
      .filter((e) => e.units > e.minUnits)
      .sort((a, b) => a.frac - b.frac || b.prio - a.prio || b.idx - a.idx);
    if (candidates.length === 0) break;
    candidates[0].units -= 1;
    candidates[0].frac += 1;
    currentUnits -= 1;
  }

  const scores: Record<string, number> = {};
  for (const item of rawEntries) {
    scores[item.id] = Number((item.units / scale).toFixed(2));
  }
  return scores;
}

export function adjustSubjectScoresByDelta(
  blueprint: ExamBlueprintConfig,
  currentScores: Record<string, number>,
  deltaMarks: number
): Record<string, number> {
  const stepSize = Math.abs(blueprint.scoring.incorrect_marks) % 1 !== 0 ? 0.5 : 1;
  const next: Record<string, number> = { ...currentScores };
  const totalWeight = blueprint.subjects.reduce((acc, s) => acc + Math.max(s.weight, 0.01), 0);

  for (const subj of blueprint.subjects) {
    const share = Math.max(subj.weight, 0.01) / Math.max(totalWeight, 0.01);
    const current = Number.isFinite(currentScores[subj.id]) ? currentScores[subj.id] : subj.min_marks;
    const rawNext = current + deltaMarks * share;
    const rounded =
      stepSize === 0.5 ? Math.round(rawNext * 2) / 2 : Math.round(rawNext);
    next[subj.id] = Math.min(subj.max_marks, Math.max(subj.min_marks, rounded));
  }
  return next;
}

export function generateSampleResponseSheetCsv(blueprint: ExamBlueprintConfig): string {
  const pos = Math.max(blueprint.scoring.correct_marks, 0.5);
  const options = ["A", "B", "C", "D"];
  const lines = ["question_id,section,chosen,correct"];
  let qNum = 1;

  for (let sIdx = 0; sIdx < blueprint.subjects.length; sIdx += 1) {
    const subj = blueprint.subjects[sIdx];
    const approxQuestions = Math.max(4, Math.min(25, Math.round(subj.max_marks / pos)));
    for (let i = 0; i < approxQuestions; i += 1) {
      const keyOpt = options[(qNum + sIdx) % options.length];
      let chosenOpt = keyOpt;
      // Realistic accuracy mix (~72-80% correct, ~15% wrong, ~10% skipped)
      if ((i + sIdx) % 9 === 7) {
        chosenOpt = "--";
      } else if ((i + sIdx) % 6 === 4) {
        chosenOpt = options[(options.indexOf(keyOpt) + 1) % options.length];
      }
      const safeSection = `"${subj.label.replace(/"/g, '""')}"`;
      lines.push(`Q${qNum},${safeSection},${chosenOpt},${keyOpt}`);
      qNum += 1;
    }
  }
  return lines.join("\n");
}

export function validateBlueprintInvariants(bp: ExamBlueprintConfig): string[] {
  const errors: string[] = [];

  if (!/^[a-z][a-z0-9_]{1,48}$/.test(bp.exam_id)) {
    errors.push("exam_id must be lowercase snake_case (2-49 chars, starting with a letter).");
  }
  if (bp.subjects.length === 0) errors.push("At least one subject is required.");
  if (bp.shifts.length === 0) errors.push("At least one shift is required.");
  if (bp.categories.length === 0) errors.push("At least one category is required.");

  const sumMax = bp.subjects.reduce((acc, s) => acc + Number(s.max_marks || 0), 0);
  if (Math.abs(sumMax - bp.scoring.total_max_marks) > 1e-4) {
    errors.push(
      `Subject max_marks sum (${sumMax}) must equal total_max_marks (${bp.scoring.total_max_marks}).`
    );
  }

  const sumMin = bp.subjects.reduce((acc, s) => acc + Number(s.min_marks || 0), 0);
  if (Math.abs(sumMin - bp.scoring.min_possible_marks) > 1e-4) {
    errors.push(
      `Subject min_marks sum (${sumMin}) must equal min_possible_marks (${bp.scoring.min_possible_marks}).`
    );
  }

  const sumWeight = bp.subjects.reduce((acc, s) => acc + Number(s.weight || 0), 0);
  if (Math.abs(sumWeight - 1) > 0.02) {
    errors.push(`Subject weights sum (${sumWeight.toFixed(3)}) must equal ~1.00 (±0.02).`);
  }

  const sumShifts = bp.shifts.reduce((acc, s) => acc + Number(s.candidate_share || 0), 0);
  if (Math.abs(sumShifts - 1) > 0.02) {
    errors.push(`Shift candidate shares sum (${sumShifts.toFixed(3)}) must equal ~1.00 (±0.02).`);
  }

  const sumCats = bp.categories.reduce((acc, c) => acc + Number(c.population_share || 0), 0);
  if (Math.abs(sumCats - 1) > 0.02) {
    errors.push(`Category population shares sum (${sumCats.toFixed(3)}) must equal ~1.00 (±0.02).`);
  }

  const dp = bp.distribution_profile;
  if (
    !(
      bp.scoring.min_possible_marks <= dp.median_marks &&
      dp.median_marks < dp.top_10_percent_marks &&
      dp.top_10_percent_marks < dp.top_1_percent_marks &&
      dp.top_1_percent_marks < dp.top_0_1_percent_marks &&
      dp.top_0_1_percent_marks <= bp.scoring.total_max_marks
    )
  ) {
    errors.push(
      "Distribution anchors must satisfy min <= median < top 10% < top 1% < top 0.1% <= max."
    );
  }

  const uniqueCheck = (vals: string[], label: string) => {
    const set = new Set(vals);
    if (set.size !== vals.length) errors.push(`Duplicate ${label} IDs detected.`);
  };
  uniqueCheck(
    bp.subjects.map((s) => s.id),
    "subject"
  );
  uniqueCheck(
    bp.shifts.map((s) => s.id),
    "shift"
  );
  uniqueCheck(
    bp.categories.map((c) => c.id),
    "category"
  );

  return errors;
}

export function rebalanceSubjectWeights(subjects: SubjectConfig[]): SubjectConfig[] {
  const totalMax = subjects.reduce((acc, s) => acc + Math.max(0, s.max_marks), 0);
  if (totalMax <= 0 || subjects.length === 0) return subjects;
  let running = 0;
  return subjects.map((subj, idx) => {
    if (idx === subjects.length - 1) {
      return { ...subj, weight: Number(Math.max(0.001, 1 - running).toFixed(4)) };
    }
    const w = Number((subj.max_marks / totalMax).toFixed(4));
    running += w;
    return { ...subj, weight: w };
  });
}

export function createStarterExamBlueprint(): ExamBlueprintConfig {
  return {
    exam_id: "gate_cs",
    display_name: "GATE Computer Science & IT",
    short_name: "GATE CS",
    conducting_body: "IIT",
    academic_year: 2027,
    total_candidates: 150000,
    description:
      "Graduate Aptitude Test in Engineering — Computer Science blueprint with 100-mark multi-session normalization.",
    theme_accent: "#7c3aed",
    is_active: true,
    scoring: {
      total_max_marks: 100,
      min_possible_marks: -33,
      correct_marks: 2,
      incorrect_marks: -0.66,
      rank_scale: "AIR",
    },
    subjects: [
      {
        id: "general_aptitude",
        label: "General Aptitude",
        max_marks: 15,
        min_marks: -5,
        weight: 0.15,
        difficulty_sensitivity: 0.85,
        tie_breaker_priority: 2,
      },
      {
        id: "core_cs",
        label: "Core CS & Engineering Math",
        max_marks: 85,
        min_marks: -28,
        weight: 0.85,
        difficulty_sensitivity: 1.15,
        tie_breaker_priority: 1,
      },
    ],
    shifts: [
      {
        id: "forenoon_moderate",
        label: "Forenoon Session — Moderate (Baseline)",
        difficulty_index: 0.0,
        mean_shift_offset: 0.0,
        std_scale: 1.0,
        candidate_share: 0.5,
      },
      {
        id: "afternoon_tough",
        label: "Afternoon Session — Challenging",
        difficulty_index: 0.55,
        mean_shift_offset: -5.5,
        std_scale: 0.94,
        candidate_share: 0.5,
      },
    ],
    categories: [
      {
        id: "GEN",
        label: "General (UR)",
        population_share: 0.45,
        cutoff_percentile: 83.5,
        rank_ratio_multiplier: 1.0,
      },
      {
        id: "OBC_NCL",
        label: "OBC-NCL / EWS",
        population_share: 0.35,
        cutoff_percentile: 75.0,
        rank_ratio_multiplier: 0.38,
      },
      {
        id: "SC",
        label: "SC / ST / PwD",
        population_share: 0.2,
        cutoff_percentile: 56.0,
        rank_ratio_multiplier: 0.14,
      },
    ],
    distribution_profile: {
      score_curve: "power_tail",
      top_0_1_percent_marks: 81,
      top_1_percent_marks: 65,
      top_10_percent_marks: 43,
      median_marks: 21,
      noise_std_marks: 2.3,
    },
    training_config: {
      synthetic_samples: 25000,
      quantiles: [0.1, 0.5, 0.9],
      random_seed: 42,
      lgbm_params: {
        n_estimators: 220,
        learning_rate: 0.05,
        num_leaves: 31,
        max_depth: 7,
        min_child_samples: 25,
      },
    },
  };
}
