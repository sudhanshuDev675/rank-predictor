export interface StudioExamPattern {
  id: number;
  examination_code: string;
  exam_year: number;
  config_version: string;
  verification_status: "verified" | "unverified" | "disabled";
  duration_minutes: number;
  total_questions: number;
  maximum_marks: number;
  negative_marking_summary: string;
  partial_marking_enabled: boolean;
  sectional_timing_enabled: boolean;
  optional_questions_enabled: boolean;
  supported_languages: string[];
  sections: Array<{
    name: string;
    subject_code: string;
    compulsory_questions: number;
    optional_questions?: number;
    question_types: string[];
    marks_per_question: number;
    negative_marks: number;
  }>;
  instructions: string[];
  official_source_urls: string[];
}

export interface StudioExamSummary {
  id?: number;
  code: string;
  name: string;
  short_name: string;
  conducting_body: string;
  description: string;
  is_active: boolean;
  daily_test_limit?: number;
  official_pattern_ready: boolean;
  subjects?: Array<{
    id?: number;
    code: string;
    name: string;
    chapter_count?: number;
  }>;
  active_pattern?: StudioExamPattern | null;
  latest_verified_pattern?: StudioExamPattern | null;
  latest_unverified_pattern?: StudioExamPattern | null;
}

export interface SyllabusTopic {
  id: number;
  code: string;
  name: string;
  learning_objectives?: string | null;
}

export interface SyllabusChapter {
  id: number;
  code: string;
  name: string;
  syllabus_weight: number;
  class_level?: string | null;
  is_official: boolean;
  topics: SyllabusTopic[];
}

export interface SyllabusSubject {
  id: number;
  code: string;
  name: string;
  chapters: SyllabusChapter[];
}

export interface ExamSyllabusTree {
  examination_code: string;
  examination_name: string;
  subjects: SyllabusSubject[];
}

export interface PaperOption {
  option_key: string;
  option_text: string;
  is_position_sensitive: boolean;
}

export interface QuestionGroupStimulus {
  id: number;
  group_type: string;
  title: string;
  stimulus_text: string;
  stimulus_data?: Record<string, unknown> | null;
}

export interface PaperQuestion {
  id: number;
  public_uid: string;
  test_question_id: number;
  question_number: number;
  section_name: string;
  examination_code: string;
  subject_code: string;
  subject_name: string;
  chapter_code: string;
  chapter_name: string;
  topic_name?: string | null;
  question_type: string;
  language: string;
  question_text: string;
  diagram_table_data?: {
    headers?: string[];
    rows?: Array<Array<string | number>>;
    caption?: string;
    svg?: string;
  } | null;
  options: PaperOption[];
  group?: QuestionGroupStimulus | null;
  max_marks: number;
  negative_marks: number;
  expected_time_seconds: number;
  ai_estimated_difficulty: string;
  validation_status: string;
}

export interface SubscribedExamRef {
  id: number;
  code: string;
  name: string;
  short_name: string;
  daily_test_limit?: number;
}

export interface PendingExamRef {
  id: number;
  code: string;
  name: string;
  short_name: string;
}

export interface DailyUsageStatus {
  ist_date: string;
  daily_limit: number;
  completed_tests: number;
  reserved_tests: number;
  remaining_tests: number;
  resets_at_ist: string;
  reset_label: string;
  legacy_all_exam_mode?: boolean;
}

export interface ExamSubscriptionCard {
  examination_code: string;
  name: string;
  short_name: string;
  conducting_body: string;
  description: string;
  subjects: Array<{ code: string; name: string }>;
  test_types: string[];
  amount_inr: number;
  currency: string;
  billing_cycle: string;
  daily_test_limit: number;
  cta_label: string;
}

export interface AssembledTestPaper {
  id: number;
  public_uid: string;
  title: string;
  examination_code: string;
  examination_name: string;
  mode: "official_pattern" | "custom_practice";
  test_type: string;
  is_demo: boolean;
  is_official_pattern_eligible: boolean;
  mode_notice: string;
  total_questions: number;
  maximum_marks: number;
  duration_minutes: number;
  language: string;
  status: string;
  paper_set?: string;
  shortage_report?: {
    total_requested?: number;
    total_available?: number;
    requested?: number;
    available?: number;
    strict_filter_enforced?: boolean;
    message?: string;
    shortages?: Array<{
      section: string;
      subject_code: string;
      difficulty: string;
      requested: number;
      available: number;
      shortage: number;
    }>;
  } | null;
  created_at?: string | null;
  daily_usage?: DailyUsageStatus | null;
  questions: PaperQuestion[];
}

export interface TestPaperSummary {
  id: number;
  public_uid: string;
  title: string;
  examination_code: string;
  examination_name: string;
  mode: string;
  test_type: string;
  is_demo: boolean;
  total_questions: number;
  maximum_marks: number;
  duration_minutes: number;
  language: string;
  status: string;
  created_at?: string | null;
}

export interface AssembleTestPayload {
  examination_code: string;
  exam_year?: number;
  title: string;
  test_type: string;
  mode: "official_pattern" | "custom_practice";
  subject_codes: string[];
  chapter_codes: string[];
  topic_codes: string[];
  question_count: number;
  question_types: string[];
  difficulty: "easy" | "medium" | "hard" | "mixed" | "custom";
  difficulty_distribution?: {
    easy_pct: number;
    medium_pct: number;
    hard_pct: number;
  };
  duration_minutes: number;
  marks_per_question: number;
  negative_marks: number;
  language: string;
  is_demo?: boolean;
  avoid_repeats?: boolean;
  allow_ai_fallback?: boolean;
  allow_partial?: boolean;
  shuffle_seed?: number;
  idempotency_key?: string;
}

export interface PDFJobResponse {
  job_id: string;
  status: "pending" | "completed" | "failed";
  error?: string | null;
  signed_url: string;
  expires_at: number;
  doc_type?: string;
  paper_set?: string;
  layout?: string;
}

export interface SavedAttemptAnswer {
  submitted_answer: { keys?: string[]; value?: string } | null;
  is_marked_for_review: boolean;
  time_spent_seconds: number;
}

export interface EvaluatedQuestionReview extends PaperQuestion {
  submitted_answer?: { keys?: string[]; value?: string } | null;
  is_correct?: boolean | null;
  marks_awarded: number;
  negative_deducted: number;
  partial_awarded: number;
  time_spent_seconds: number;
  correct_answer?: { keys?: string[]; value?: string } | null;
  detailed_solution?: string | null;
}

export interface SubjectBreakdownRow {
  subject_code: string;
  subject_name: string;
  score: number;
  max_marks: number;
  correct: number;
  incorrect: number;
  unattempted: number;
}

export interface PredictedRankBridgeEstimate {
  is_indicative_practice_estimate: boolean;
  exam_code: string;
  practice_score_used: number;
  expected_percentile: number;
  expected_rank: number;
  best_case_rank: number;
  conservative_rank: number;
  disclaimer: string;
}

export interface AttemptStateData {
  attempt_id: number;
  status: "in_progress" | "submitted";
  started_at?: string;
  expires_at?: string;
  remaining_seconds?: number;
  saved_answers?: Record<number, SavedAttemptAnswer>;
  paper?: AssembledTestPaper;
  paper_uid?: string;
  paper_title?: string;
  examination_code?: string;
  examination_name?: string;
  submitted_at?: string | null;
  time_spent_seconds?: number;
  total_score?: number;
  maximum_marks?: number;
  accuracy_pct?: number;
  attempt_rate_pct?: number;
  correct_count?: number;
  incorrect_count?: number;
  unattempted_count?: number;
  partial_marks?: number;
  negative_marking?: number;
  subject_breakdown?: SubjectBreakdownRow[];
  recommendations?: string[];
  predicted_rank_estimate?: PredictedRankBridgeEstimate | null;
  questions?: EvaluatedQuestionReview[];
}

export interface MistakeNotebookItem {
  id: number;
  question_id: number;
  mistake_category?: string | null;
  student_corrected_tag?: string | null;
  notes?: string | null;
  mistake_count: number;
  mastered: boolean;
  interval_days: number;
  ease_factor: number;
  next_review_at?: string | null;
  question?: PaperQuestion & {
    correct_answer?: { keys?: string[]; value?: string };
    detailed_solution?: string;
  };
}

export interface BookmarkItem {
  id: number;
  question_id: number;
  notes?: string | null;
  created_at?: string | null;
  question?: PaperQuestion;
}

export interface StudentDashboardData {
  headline?: string;
  profile: {
    display_name?: string | null;
    preferred_exam_code?: string | null;
    target_rank?: number | null;
    target_college_id?: number | null;
    preferred_language?: string;
  };
  overview: {
    total_tests_attempted: number;
    total_questions_solved: number;
    average_accuracy_pct?: number | null;
    average_score_pct?: number | null;
    strongest_subject?: string | null;
    weakest_subject?: string | null;
    mistakes_due_count: number;
    total_mistakes_count: number;
    bookmarks_count: number;
    current_streak_days?: number;
    longest_streak_days?: number;
    practiced_today_ist?: boolean;
    last_practice_ist_date?: string | null;
  };
  recent_attempts: Array<{
    attempt_id: number;
    paper_uid: string;
    paper_title: string;
    examination_code: string;
    total_score: number;
    maximum_marks: number;
    accuracy_pct: number;
  }>;
  my_papers: TestPaperSummary[];
  chapter_mastery: Array<{
    chapter_id: number;
    chapter_code: string;
    chapter_name: string;
    accuracy_pct: number;
    attempts_count: number;
    mastery_level: string;
  }>;
  recommended_next_test?: {
    examination_code: string;
    chapter_code: string;
    chapter_name: string;
    reason: string;
  } | null;
  subscription: {
    active: boolean;
    plan_name: string;
    amount_inr: number;
    status: string;
    is_legacy_all_exam?: boolean;
    legacy_migration_notice?: string | null;
    subscribed_examination?: SubscribedExamRef | null;
    pending_examination?: PendingExamRef | null;
    exam_switch_requested_at?: string | null;
    cancel_at_period_end?: boolean;
    current_period_end?: string | null;
    next_billing_at?: string | null;
  };
  daily_usage?: DailyUsageStatus | null;
  usage_allowance?: {
    fresh_ai_questions_remaining: number;
    fresh_ai_questions_limit: number;
    regenerations_remaining: number;
    bank_practice_remaining: number;
    period_end: string;
  } | null;
}

export interface AdminTestStudioOverviewData {
  business_metrics: {
    data_origin?: string;
    total_registered_students?: number;
    active_paid_subscribers?: number;
    monthly_recurring_revenue_inr?: number;
    captured_revenue_30d_inr?: number;
    ai_spend_today_inr?: number;
    ai_spend_30d_inr?: number;
    ai_cost_per_subscriber_inr?: number | null;
    question_bank_reuse_rate_pct?: number | null;
    estimated_contribution_margin_inr?: number;
    today_ist_date?: string;
    total_tests_generated_today_ist?: number;
    payment_failures_30d?: number;
    scheduled_switches_count?: number;
    subscriptions_cancelled?: number;
  };
  exam_metrics?: Array<{
    examination_code: string;
    examination_name: string;
    short_name: string;
    is_active: boolean;
    daily_test_limit: number;
    active_subscribers: number;
    monthly_revenue_inr: number;
    tests_generated_today_ist: number;
    total_papers_generated: number;
    avg_tests_per_subscriber?: number | null;
    pending_switches_to_exam: number;
    active_questions_count: number;
  }>;
  funnel_metrics?: Record<string, number>;
  fair_usage_config?: {
    fresh_ai_questions_limit: number;
    regenerations_limit: number;
    explanations_limit: number;
    bank_practice_limit: number;
    max_concurrent_jobs_per_user: number;
  };
  users?: Array<{
    id: number;
    email: string;
    role: string;
    auth_provider: string;
    is_active: boolean;
  }>;
}

export interface DailyChallengeQuestion extends PaperQuestion {
  challenge_number: number;
}

export interface DailyChallengeData {
  ist_date: string;
  resets_at_ist: string;
  examination_code: string;
  examination_label: string;
  question_bank_only: boolean;
  questions: DailyChallengeQuestion[];
}

export interface DailyChallengeSubmitResponse {
  ist_date: string;
  total_score: number;
  maximum_marks: number;
  correct_count: number;
  incorrect_count: number;
  unattempted_count?: number;
  results: Array<{
    question_id: number;
    is_correct?: boolean | null;
    marks_awarded: number;
    negative_deducted: number;
    correct_answer?: { keys?: string[]; value?: string };
    detailed_solution?: string;
  }>;
}

export interface AdminReviewQueueData {
  questions: Array<{
    id: number;
    examination_code: string;
    subject_name: string;
    question_text: string;
  }>;
  open_reports: Array<{
    id: number;
    question_id: number;
    reason: string;
    details?: string | null;
  }>;
}

export interface AdminEnvStatusData {
  database: {
    driver: "postgresql" | "sqlite";
    persistent: boolean;
    warning?: string | null;
  };
  ai_providers: {
    gemini?: boolean;
    openai?: boolean;
    anthropic?: boolean;
  };
  razorpay: {
    configured: boolean;
    mode: "live" | "test" | "unconfigured";
    plan_id_configured: boolean;
    webhook_secret_configured: boolean;
  };
  google_oauth_configured: boolean;
  security_secrets: {
    admin_key_configured: boolean;
    auth_secret_dedicated: boolean;
    pdf_secret_dedicated: boolean;
    session_secret_dedicated: boolean;
  };
  question_bank_by_exam: Array<{
    examination_code: string;
    short_name: string;
    validated_questions: number;
  }>;
  total_validated_questions: number;
}
