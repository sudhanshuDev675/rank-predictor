import blueprintsData from "@/data/blueprints.json";
import { formatCandidatesCompact, formatRank } from "./blueprintUtils";
import type {
  ExamBlueprintConfig,
  ExamDetailResponse,
  ExamSummary,
} from "./types";

const STATIC_BLUEPRINTS = blueprintsData as ExamBlueprintConfig[];

export function examIdToSlug(examId: string): string {
  return examId.trim().toLowerCase().replace(/_/g, "-");
}

export function slugToExamId(slug: string): string {
  return slug.trim().toLowerCase().replace(/-/g, "_");
}

export function getAllStaticBlueprints(): ExamBlueprintConfig[] {
  return STATIC_BLUEPRINTS.filter((bp) => bp.is_active !== false);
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
  title: string;
  description: string;
  keywords: string[];
  faqs: ExamFaqEntry[];
}

export function buildExamSeoBundle(bp: ExamBlueprintConfig): ExamSeoBundle {
  const slug = examIdToSlug(bp.exam_id);
  const scalePhrase =
    bp.scoring.rank_scale === "PERCENTILE_FIRST"
      ? "Percentile & All-India Rank"
      : "All-India Rank & Percentile";
  const subjectNames = bp.subjects.map((s) => s.label).join(", ");
  const poolLabel = formatCandidatesCompact(bp.total_candidates);
  const markingLabel = `+${bp.scoring.correct_marks} / ${bp.scoring.incorrect_marks}`;

  const title = `${bp.short_name} Rank Predictor ${bp.academic_year} — Marks vs ${scalePhrase}`;
  const description = `Free ${bp.short_name} Rank Predictor ${bp.academic_year} (${bp.display_name}) with zero signup. Estimate P10/P50/P90 All-India & Category ranks, shift-normalized scores (${markingLabel} marking, ${bp.scoring.total_max_marks} max marks), and cutoff qualification across ${subjectNames}.`;

  // Algorithmic keyword variations (e.g. "NEET UG" also adds "NEET rank predictor")
  const tokens = bp.short_name.split(/\s+/).filter(Boolean);
  const baseToken = tokens.length > 1 ? tokens[0] : "";
  const rawKeywords = [
    `${bp.short_name} rank predictor`,
    `${bp.short_name} rank predictor ${bp.academic_year}`,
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
      answer: `Our engine evaluates your marks across ${subjectNames} (out of ${bp.scoring.total_max_marks} total marks with ${markingLabel} scoring), applies equipercentile normalization across ${bp.shifts.length} paper difficulty variants, and uses three LightGBM quantile regressors (P10, P50, P90) calibrated for a ~${poolLabel} candidate pool.`,
    },
    {
      question: `What score is considered Top 10% or Top 1% in ${bp.short_name}?`,
      answer: `Based on the ${bp.short_name} (${bp.academic_year}) distribution profile, ~${dp.median_marks} marks corresponds to the median (50th percentile), ~${dp.top_10_percent_marks} marks aligns with the Top 10% bracket (~AIR #${formatRank(top10Air)}), ~${dp.top_1_percent_marks} marks aligns with the Top 1% bracket (~AIR #${formatRank(top1Air)}), and ~${dp.top_0_1_percent_marks} marks enters the Top 0.1% tier.`,
    },
    {
      question: `Can I use my ${bp.short_name} response sheet or answer key URL directly?`,
      answer: `Yes. Inside Step 2 of the ${bp.short_name} calculator, switch to "Import Response Sheet" and paste your official response link or upload a saved .html, .csv, .json, or .txt file to automatically apply ${markingLabel} negative marking and section-wise accuracy.`,
    },
    {
      question: `How are ${bp.short_name} category ranks and cutoff badges estimated?`,
      answer: `Category ranks scale proportionally across ${bp.categories.length} configured reservation pools${firstCat ? ` (including ${firstCat.label} at a ~${firstCat.cutoff_percentile}%ile reference qualifying cutoff)` : ""}. All results show statistical estimates and an 80% confidence interval—always verify counseling decisions with ${bp.conducting_body} official scorecards.`,
    },
  ];

  return {
    slug,
    title,
    description,
    keywords: Array.from(new Set(rawKeywords)),
    faqs,
  };
}
