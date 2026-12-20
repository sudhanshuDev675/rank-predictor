import blueprintsData from "@/data/blueprints.json";
import { formatCandidatesCompact, formatRank } from "./blueprintUtils";
import {
  DEDICATED_EXAM_ROUTES,
  GATE_BRANCH_EXAM_IDS,
  GATE_HUB_SLUG,
  getLegacyExamRedirects,
  type DedicatedExamRouteSpec,
} from "./dedicatedRoutes";
import type {
  ExamBlueprintConfig,
  ExamDetailResponse,
  ExamSummary,
} from "./types";

const STATIC_BLUEPRINTS = blueprintsData as ExamBlueprintConfig[];

export {
  DEDICATED_EXAM_ROUTES,
  GATE_BRANCH_EXAM_IDS,
  GATE_HUB_SLUG,
  getLegacyExamRedirects,
  type DedicatedExamRouteSpec,
};

const ROUTE_BY_EXAM_ID = new Map(DEDICATED_EXAM_ROUTES.map((item) => [item.examId, item]));
const ROUTE_BY_SLUG = new Map(DEDICATED_EXAM_ROUTES.map((item) => [item.slug, item]));

export function examIdToSlug(examId: string): string {
  return examId.trim().toLowerCase().replace(/_/g, "-");
}

export function slugToExamId(slug: string): string {
  return slug.trim().toLowerCase().replace(/-/g, "_");
}

/**
 * Canonical dedicated landing-page path (e.g. /jee-main-rank-predictor) for an exam.
 */
export function getExamPath(examId: string): string {
  const configured = ROUTE_BY_EXAM_ID.get(examId);
  if (configured) {
    return `/${configured.slug}`;
  }
  return `/${examIdToSlug(examId)}-rank-predictor`;
}

export function getAllStaticBlueprints(): ExamBlueprintConfig[] {
  return STATIC_BLUEPRINTS.filter((bp) => bp.is_active !== false);
}

export function getGateBranchBlueprints(): ExamBlueprintConfig[] {
  return GATE_BRANCH_EXAM_IDS.map((id) =>
    STATIC_BLUEPRINTS.find((bp) => bp.exam_id === id && bp.is_active !== false)
  ).filter((bp): bp is ExamBlueprintConfig => Boolean(bp));
}

export function getAllDedicatedPredictorSlugs(): string[] {
  const examSlugs = getAllStaticBlueprints().map((bp) => getExamPath(bp.exam_id).slice(1));
  if (getGateBranchBlueprints().length > 0 && !examSlugs.includes(GATE_HUB_SLUG)) {
    examSlugs.push(GATE_HUB_SLUG);
  }
  return examSlugs;
}

export function getStaticBlueprintBySlug(slug: string): ExamBlueprintConfig | undefined {
  const targetId = slugToExamId(slug);
  return STATIC_BLUEPRINTS.find(
    (bp) => bp.exam_id === targetId || examIdToSlug(bp.exam_id) === slug.toLowerCase()
  );
}

export function blueprintToSummary(bp: ExamBlueprintConfig): ExamSummary {
  return {
    exam_id: bp.exam_id,
    display_name: bp.display_name,
    short_name: bp.short_name,
    conducting_body: bp.conducting_body,
    academic_year: bp.academic_year,
    total_candidates: bp.total_candidates,
    description: bp.description,
    theme_accent: bp.theme_accent,
    is_active: bp.is_active,
    scoring: bp.scoring,
    subject_count: bp.subjects.length,
    shift_count: bp.shifts.length,
    category_count: bp.categories.length,
    model_ready: true,
    trained_at: null,
    metrics: {},
  };
}

export function blueprintToDetail(bp: ExamBlueprintConfig): ExamDetailResponse {
  return {
    blueprint: bp,
    model_ready: true,
    trained_at: null,
    metrics: {},
  };
}

export function getStaticExamSummaries(): ExamSummary[] {
  return getAllStaticBlueprints().map(blueprintToSummary);
}

export interface ExamFaqEntry {
  question: string;
  answer: string;
}

export interface ExamSeoBundle {
  slug: string;
  path: string;
  title: string;
  heading: string;
  description: string;
  keywords: string[];
  faqs: ExamFaqEntry[];
}

export function buildExamSeoBundle(bp: ExamBlueprintConfig): ExamSeoBundle {
  const routeSpec = ROUTE_BY_EXAM_ID.get(bp.exam_id);
  const path = getExamPath(bp.exam_id);
  const slug = path.slice(1);
  const heading = `${routeSpec ? routeSpec.keywordPrefix : `${bp.short_name} Rank Predictor`} ${bp.academic_year}`;
  const outcomeSummary =
    bp.scoring.rank_scale === "PERCENTILE_FIRST"
      ? "percentile and rank"
      : "rank and percentile";
  const subjectNames = bp.subjects.map((s) => s.label).join(", ");
  const poolLabel = formatCandidatesCompact(bp.total_candidates);
  const markingLabel = `+${bp.scoring.correct_marks} / ${bp.scoring.incorrect_marks}`;

  const title = `${heading} - Free Calculator`;
  const description = routeSpec
    ? routeSpec.descriptionTemplate.replace(/\{year\}/g, String(bp.academic_year))
    : `Predict your ${bp.short_name} ${bp.academic_year} ${outcomeSummary} out of ${bp.scoring.total_max_marks} expected marks. Free calculator with cutoff benchmarks.`;

  // Algorithmic keyword variations (e.g. "NEET UG" also adds "NEET rank predictor")
  const tokens = bp.short_name.split(/\s+/).filter(Boolean);
  const baseToken = tokens.length > 1 ? tokens[0] : "";
  const rawKeywords = [
    routeSpec ? routeSpec.keywordPrefix : `${bp.short_name} rank predictor`,
    `${bp.short_name} rank predictor`,
    `${bp.short_name} rank predictor ${bp.academic_year}`,
    `${bp.short_name} percentile predictor`,
    `${bp.short_name} marks vs rank`,
    `${bp.short_name} marks vs percentile`,
    `${bp.short_name} cutoff ${bp.academic_year}`,
    `${bp.short_name} shift normalization calculator`,
    `${bp.conducting_body} ${bp.short_name} predictor`,
    bp.display_name,
    ...bp.subjects.map((s) => `${bp.short_name} ${s.label} marks`),
  ];

  if (baseToken && baseToken.length >= 3 && baseToken.toUpperCase() !== "GATE") {
    rawKeywords.push(
      `${baseToken} rank predictor`,
      `${baseToken} percentile predictor`,
      `${baseToken} rank predictor ${bp.academic_year}`,
      `${baseToken} marks vs rank`
    );
  }

  const dp = bp.distribution_profile;
  const top10Air = Math.max(1, Math.round(bp.total_candidates * 0.1));
  const top1Air = Math.max(1, Math.round(bp.total_candidates * 0.01));
  const firstCat = bp.categories[0];

  const faqs: ExamFaqEntry[] = [
    {
      question: `How does the ${bp.short_name} ${bp.academic_year} Rank Predictor calculate All-India Rank?`,
      answer: `Our engine evaluates your marks across ${subjectNames} (out of ${bp.scoring.total_max_marks} total marks with ${markingLabel} scoring), applies multi-shift normalization across ${bp.shifts.length} paper difficulty variants, and estimates Best-Case, Expected, and Conservative rank bounds calibrated for a ~${poolLabel} projected ${bp.academic_year} candidate pool.`,
    },
    {
      question: `What historical scores correspond to Top 10% or Top 1% in ${bp.short_name}?`,
      answer: `Based on historical prior-cycle benchmarks calibrated for ${bp.short_name} (~${dp.median_marks} marks near the 50th percentile), ~${dp.top_10_percent_marks} marks aligns with the historical Top 10% bracket (~AIR #${formatRank(top10Air)} on the projected pool), ~${dp.top_1_percent_marks} marks with Top 1% (~AIR #${formatRank(top1Air)}), and ~${dp.top_0_1_percent_marks} marks with Top 0.1%. Actual ${bp.academic_year} cutoffs depend on official exam difficulty.`,
    },
    {
      question: `Can I use my ${bp.short_name} response sheet or answer key URL directly?`,
      answer: `Yes. Inside Step 2 of the ${bp.short_name} calculator, switch to "Import Response Sheet" and paste your official response link or upload a saved .html, .csv, .json, or .txt file to automatically apply ${markingLabel} negative marking and section-wise accuracy.`,
    },
    {
      question: `How are ${bp.short_name} category ranks and historical cutoff badges estimated?`,
      answer: `Category ranks scale proportionally across ${bp.categories.length} configured reservation pools${firstCat ? ` (referencing ~${firstCat.cutoff_percentile}%ile as the prior-cycle historical qualifying cutoff for ${firstCat.label})` : ""}. All outputs show statistical estimates and an 80% confidence interval—official ${bp.academic_year} cutoffs are released only by ${bp.conducting_body}.`,
    },
  ];

  return {
    slug,
    path,
    title,
    heading,
    description,
    keywords: Array.from(new Set(rawKeywords)),
    faqs,
  };
}

export function buildGateHubSeoBundle(branches: ExamBlueprintConfig[]): ExamSeoBundle {
  const year = branches[0]?.academic_year ?? 2027;
  const branchLabels = branches.map((b) => b.short_name).join(", ");
  const title = `GATE Rank Predictor ${year} - Free Calculator`;
  const description = `Predict your GATE ${year} All-India Rank and percentile for CS, ECE & EE out of 100 marks. Free multi-branch calculator with qualifying cutoffs.`;

  return {
    slug: GATE_HUB_SLUG,
    path: `/${GATE_HUB_SLUG}`,
    title,
    heading: `GATE Rank Predictor ${year}`,
    description,
    keywords: [
      "GATE rank predictor",
      `GATE rank predictor ${year}`,
      "GATE marks vs rank",
      "GATE score vs rank",
      "GATE CS rank predictor",
      "GATE ECE rank predictor",
      "GATE EE rank predictor",
      "GATE percentile calculator",
      "GATE normalization calculator",
    ],
    faqs: [
      {
        question: `Which GATE papers are supported in the GATE ${year} Rank Predictor?`,
        answer: `GATE ${year} (organized by IIT Madras) supports ${branchLabels} out of 100 marks, covering multi-session shift normalization, response-sheet key parsing, and statistical models grounded in historical GATE 2026 statistics (CS 2.11L, ECE 95.8k, EE 65.8k appeared).`,
      },
      {
        question: "How is GATE rank predicted from raw marks out of 100?",
        answer:
          "Marks out of 100 across General Aptitude (15), Engineering Mathematics (13), and Core Technical questions (72) are shift-normalized against paper difficulty before predicting Optimistic (P10), Expected (P50), and Conservative (P90) All-India Rank bounds.",
      },
      {
        question: "Can I import my GATE response sheet URL or HTML file?",
        answer:
          "Yes. Choose your paper (CS, ECE, or EE) above, open Import Response Sheet in Step 2, and upload your GATE response file or paste the official URL to apply GATE MCQ negative marking automatically.",
      },
      {
        question: "Are the GATE qualifying cutoffs official 2027 thresholds or historical?",
        answer:
          "Qualifying badges compare your percentile against prior-cycle historical GATE benchmarks (for reference, settled GATE 2026 General qualifying marks were CS 30.0, ECE 26.4, and EE 27.7). Official 2027 qualifying marks depend on IIT Madras post-exam statistics.",
      },
    ],
  };
}

export type DedicatedRouteMatch =
  | {
      kind: "exam";
      slug: string;
      blueprint: ExamBlueprintConfig;
      seo: ExamSeoBundle;
    }
  | {
      kind: "gate_hub";
      slug: string;
      branches: ExamBlueprintConfig[];
      seo: ExamSeoBundle;
    };

export function getDedicatedRouteMatch(predictorSlug: string): DedicatedRouteMatch | undefined {
  const normalized = predictorSlug.trim().toLowerCase();
  if (normalized === GATE_HUB_SLUG) {
    const branches = getGateBranchBlueprints();
    if (branches.length === 0) return undefined;
    return {
      kind: "gate_hub",
      slug: GATE_HUB_SLUG,
      branches,
      seo: buildGateHubSeoBundle(branches),
    };
  }

  const routeSpec = ROUTE_BY_SLUG.get(normalized);
  if (routeSpec) {
    const bp = STATIC_BLUEPRINTS.find(
      (item) => item.exam_id === routeSpec.examId && item.is_active !== false
    );
    if (!bp) return undefined;
    return {
      kind: "exam",
      slug: routeSpec.slug,
      blueprint: bp,
      seo: buildExamSeoBundle(bp),
    };
  }

  if (normalized.endsWith("-rank-predictor")) {
    const rawSlug = normalized.slice(0, -"-rank-predictor".length);
    const bp = getStaticBlueprintBySlug(rawSlug);
    if (bp && bp.is_active !== false) {
      return {
        kind: "exam",
        slug: normalized,
        blueprint: bp,
        seo: buildExamSeoBundle(bp),
      };
    }
  }

  return undefined;
}
