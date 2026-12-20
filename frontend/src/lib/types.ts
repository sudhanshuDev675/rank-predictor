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
    boundary_applied?: string;
    tie_breaker_priority_order?: string[];
    tie_note?: string | null;
    is_hypothetical_shift_scenario?: boolean;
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

export type ExamCollegeCode = "jee_main" | "jee_adv" | "neet_ug";
export type LikelihoodLabel = "Safe" | "Moderate" | "Ambitious" | "Unlikely" | "Insufficient Data";
export type CollegeSortBy = "likelihood" | "closing_rank" | "fees" | "nirf";

export interface CollegeCompareItem {
  institution_id: number;
  programme_id?: number | null;
}

export interface CollegePredictRequest {
  examination_code: ExamCollegeCode;
  crl_rank?: number | null;
  category_rank?: number | null;
  category: string;
  is_pwd?: boolean;
  gender?: "Gender-Neutral" | "Female-only";
  home_state?: string | null;
  authority?: string | null;
  quota?: string | null;
  preferred_branches?: string[] | null;
  preferred_institute?: string | null;
  college_types?: string[] | null;
  preferred_states?: string[] | null;
  counselling_year?: number | null;
  round_number?: number | null;
  max_fee_inr?: number | null;
  max_nirf_rank?: number | null;
  include_unlikely?: boolean;
  include_open_seats?: boolean;
  sort_by?: CollegeSortBy;
  page?: number;
  page_size?: number;
}

export interface HistoricalYearCutoff {
  year: number;
  opening_rank: number;
  closing_rank: number;
  authority_code?: string | null;
  round_number?: number | null;
  round_label?: string | null;
}

export interface CollegePredictionItem {
  ocr_id: number;
  institution_id: number;
  institute_code: string;
  college_name: string;
  college_type: string;
  city: string;
  state: string;
  state_code: string | null;
  programme_id: number;
  course_or_branch: string;
  branch_group: string;
  degree: string;
  user_applicable_rank: number;
  applicable_rank_label: string;
  rank_type: string;
  opening_rank: number;
  closing_rank: number;
  allotted_count: number | null;
  previous_year_cutoffs: HistoricalYearCutoff[];
  counselling_authority: string;
  counselling_authority_name: string;
  quota: string;
  quota_label: string;
  category: string;
  seat_pool: string;
  counselling_round: number;
  counselling_round_label: string;
  counselling_year: number;
  likelihood: LikelihoodLabel;
  explanation: string;
  annual_tuition_fee_inr: number | null;
  nirf_rank: number | null;
  nirf_year: number | null;
  nirf_category: string | null;
  median_salary_inr: number | null;
  placement_year: string | null;
  official_website: string | null;
  source_url: string;
  last_updated_at: string;
}

export interface CollegePredictResponse {
  examination_code: string;
  examination_name: string;
  counselling_year: number;
  total_matches: number;
  page: number;
  page_size: number;
  counts_by_likelihood: Record<string, number>;
  notices: string[];
  disclaimer: string;
  results: CollegePredictionItem[];
}

export interface CollegeFilterOptions {
  years: number[];
  authorities: { code: string; name: string; official_url: string }[];
  rounds: { authority_code: string; year: number; round_number: number; round_label: string; is_final_round: number }[];
  college_types: string[];
  states: { state: string; state_code: string | null }[];
  branches: string[];
  quotas: { code: string; label: string }[];
  categories: { code: string; base_category: string; is_pwd: number; label: string }[];
}

export interface CollegeSearchItem {
  id: number;
  canonical_code: string;
  name: string;
  college_type: string;
  city: string | null;
  state: string | null;
  state_code: string | null;
  official_website: string | null;
  nirf_rank: number | null;
  nirf_year: number | null;
  nirf_category: string | null;
  annual_tuition_fee_inr: number | null;
  median_salary_inr: number | null;
  programme_count: number;
}

export interface CollegeDetailResponse {
  institution: {
    id: number;
    canonical_code: string;
    name: string;
    short_name: string | null;
    college_type: string;
    city: string | null;
    state: string | null;
    state_code: string | null;
    official_website: string | null;
    nirf_rank: number | null;
    nirf_year: number | null;
    nirf_category: string | null;
    updated_at: string;
  };
  fees: {
    id: number;
    programme_group: string;
    academic_year: number;
    annual_tuition_fee_inr: number | null;
    total_annual_fee_inr: number | null;
    fee_notes: string | null;
    source_url: string;
    last_updated_at: string;
  }[];
  rankings: {
    id: number;
    framework: string;
    category: string;
    year: number;
    rank_value: number;
    score: number | null;
    source_url: string;
  }[];
  placements: {
    id: number;
    programme_level: string;
    academic_year: string;
    graduated_count: number | null;
    placed_count: number | null;
    median_salary_inr: number;
    source_url: string;
  }[];
  programmes: {
    id: number;
    code: string;
    name: string;
    branch_group: string;
    degree: string | null;
    duration_years: number | null;
  }[];
}

export interface CollegeCutoffRecord {
  examination_code: string;
  authority_code: string;
  counselling_year: number;
  round_number: number;
  round_label: string;
  programme_id: number;
  programme_name: string;
  branch_group: string;
  quota_code: string;
  category_code: string;
  seat_pool_code: string;
  rank_type: string;
  opening_rank: number;
  closing_rank: number;
  allotted_count: number | null;
  source_url: string;
  last_updated_at: string;
}

export interface DatasetVersionSummary {
  id: number;
  version_tag: string;
  examination_code: string;
  authority_code: string;
  counselling_year: number;
  round_number: number | null;
  status: string;
  record_count: number;
  source_name: string;
  source_url: string;
  publication_date: string | null;
  last_updated_at: string;
  published_at: string | null;
  notes: string | null;
  import_log_id?: number | null;
  filename?: string | null;
  file_format?: string | null;
  total_rows?: number | null;
  inserted_rows?: number | null;
  duplicate_rows?: number | null;
  invalid_rows?: number | null;
  import_status?: string | null;
  verified_at?: string | null;
}

export interface DatasetImportResponse {
  import_log_id: number | null;
  version_id: number | null;
  version_tag: string | null;
  status: string;
  file_format: string;
  total_rows: number;
  inserted_rows: number;
  duplicate_rows: number;
  invalid_rows: number;
  errors: string[];
  preview: Record<string, unknown>[];
}

export interface ChoiceListEntry {
  key: string;
  institution_id: number;
  programme_id: number;
  college_name: string;
  college_type: string;
  city: string;
  state: string;
  course_or_branch: string;
  branch_group: string;
  authority: string;
  quota: string;
  category: string;
  seat_pool: string;
  counselling_year: number;
  counselling_round: number;
  opening_rank: number;
  closing_rank: number;
  likelihood: LikelihoodLabel;
  annual_tuition_fee_inr: number | null;
  nirf_rank: number | null;
  source_url: string;
}
