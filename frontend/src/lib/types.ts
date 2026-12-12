export type RankScale = "AIR" | "PERCENTILE_FIRST";
export type ScoreCurve = "power_tail" | "skewed_normal" | "bimodal_competitive";

export interface ScoringConfig {
  total_max_marks: number;
  min_possible_marks: number;
  correct_marks: number;
  incorrect_marks: number;
  rank_scale: RankScale;
}

export interface SubjectConfig {
  id: string;
  label: string;
  max_marks: number;
  min_marks: number;
  weight: number;
  difficulty_sensitivity: number;
  tie_breaker_priority: number;
}

export interface ShiftConfig {
  id: string;
  label: string;
  difficulty_index: number;
  mean_shift_offset: number;
  std_scale: number;
  candidate_share: number;
}

export interface CategoryConfig {
  id: string;
  label: string;
  population_share: number;
  cutoff_percentile: number;
  rank_ratio_multiplier: number;
}

export interface DistributionProfileConfig {
  score_curve: ScoreCurve;
  top_0_1_percent_marks: number;
  top_1_percent_marks: number;
  top_10_percent_marks: number;
  median_marks: number;
  noise_std_marks: number;
}

export interface LGBMParamsConfig {
  n_estimators: number;
  learning_rate: number;
  num_leaves: number;
  max_depth: number;
  min_child_samples: number;
}

export interface TrainingConfig {
  synthetic_samples: number;
  quantiles: number[];
  random_seed: number;
  lgbm_params: LGBMParamsConfig;
}

export interface ExamBlueprintConfig {
  exam_id: string;
  display_name: string;
  short_name: string;
  conducting_body: string;
  academic_year: number;
  total_candidates: number;
  description: string;
  theme_accent: string;
  is_active: boolean;
  scoring: ScoringConfig;
  subjects: SubjectConfig[];
  shifts: ShiftConfig[];
  categories: CategoryConfig[];
  distribution_profile: DistributionProfileConfig;
  training_config: TrainingConfig;
}

export interface ExamSummary {
  exam_id: string;
  display_name: string;
  short_name: string;
  conducting_body: string;
  academic_year: number;
  total_candidates: number;
  description: string;
  theme_accent: string;
  is_active: boolean;
  scoring: ScoringConfig;
  subject_count: number;
  shift_count: number;
  category_count: number;
  model_ready: boolean;
  trained_at: string | null;
  metrics: Record<string, number>;
}

export interface ExamDetailResponse {
  blueprint: ExamBlueprintConfig;
  model_ready: boolean;
  trained_at: string | null;
  metrics: Record<string, number>;
}

export interface PredictRequest {
  subject_scores: Record<string, number>;
  shift_id: string;
  category_id: string;
}

export interface RankInterval {
  optimistic: number;
  expected: number;
  conservative: number;
}

export interface CategoryRankOutput extends RankInterval {
  category_id: string;
  category_label: string;
  cutoff_percentile: number;
  cutoff_status: "Likely Qualified" | "Borderline" | "Below Historical Cutoff";
}

export interface ShiftAnalysis {
  shift_id: string;
  shift_label: string;
  raw_total_marks: number;
  normalized_marks: number;
  normalization_delta: number;
  shift_percentile: number;
  shift_z_score: number;
  shift_difficulty_index: number;
}

export interface SubjectInsight {
  subject_id: string;
  label: string;
  marks: number;
  max_marks: number;
  min_marks: number;
  percentage_of_max: number;
  normalized_strength: number;
  tie_breaker_priority: number;
}

export interface PredictResponse {
  exam_id: string;
  exam_name: string;
  total_candidates: number;
  rank_scale: RankScale;
  air_rank: RankInterval;
  category_rank: CategoryRankOutput;
  predicted_percentile: number;
  shift_analysis: ShiftAnalysis;
  subject_breakdown: SubjectInsight[];
  model_metadata: {
    trained_at: string | null;
    metrics: Record<string, number>;
  };
}

export interface TrainResponse {
  exam_id: string;
  model_ready: boolean;
  artifact_path: string;
  trained_at: string | null;
  metrics: Record<string, number>;
}

export interface ResponseSheetRequest {
  response_url?: string;
  answer_key_url?: string;
  response_text?: string;
  answer_key_text?: string;
  filename?: string;
  shift_id?: string;
  category_id?: string;
}

export interface SectionAccuracy {
  subject_id: string;
  label: string;
  total_questions: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  dropped: number;
  positive_marks: number;
  negative_marks_deducted: number;
  net_marks: number;
  clamped_marks: number;
  accuracy_pct: number;
}

export interface EvaluatedQuestionPreview {
  question_id: string;
  subject_id: string;
  chosen: string;
  correct: string;
  outcome: "correct" | "incorrect" | "unattempted" | "dropped" | "ungraded";
  marks: number;
}

export interface ResponseAnalysisSummary {
  exam_id: string;
  detected_format: string;
  shift_auto_detected: boolean;
  resolved_shift_id: string;
  total_questions: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  dropped: number;
  overall_accuracy_pct: number;
  positive_marks: number;
  negative_marks_deducted: number;
  raw_net_marks: number;
  section_breakdown: SectionAccuracy[];
  question_preview: EvaluatedQuestionPreview[];
}

export interface ResponseSheetPredictionResponse {
  response_analysis: ResponseAnalysisSummary;
  prediction: PredictResponse;
}
