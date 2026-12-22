import { ApiError } from "./api";
import { sessionLookup } from "./sessionLookup";
import type {
  AdminEnvStatusData,
  AdminReviewQueueData,
  AdminTestStudioOverviewData,
  AssembleTestPayload,
  AssembledTestPaper,
  AttemptStateData,
  BookmarkItem,
  DailyChallengeData,
  DailyChallengeSubmitResponse,
  DailyUsageStatus,
  ExamSubscriptionCard,
  ExamSyllabusTree,
  MistakeNotebookItem,
  PDFJobResponse,
  PendingExamRef,
  StudentDashboardData,
  StudioExamPattern,
  StudioExamSummary,
  SubscribedExamRef,
  TestPaperSummary,
} from "./testStudioTypes";

export class TestStudioApiError extends ApiError {
  errorCode?: string;
  extra?: Record<string, unknown>;

  constructor(status: number, detail: string, errorCode?: string, extra?: Record<string, unknown>) {
    super(status, detail);
    this.errorCode = errorCode;
    this.extra = extra;
  }
}

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "").replace(/\/$/, "");

async function tsRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    let errorCode: string | undefined;
    let extra: Record<string, unknown> | undefined;
    try {
      const payload = (await response.json()) as { detail?: unknown };
      if (typeof payload.detail === "string") {
        detail = payload.detail;
      } else if (payload.detail && typeof payload.detail === "object") {
        const obj = payload.detail as Record<string, unknown> & { message?: string; error_code?: string };
        detail = obj.message || JSON.stringify(payload.detail);
        errorCode = typeof obj.error_code === "string" ? obj.error_code : undefined;
        extra = obj;
      }
    } catch {
      const txt = await response.text().catch(() => "");
      if (txt) detail = txt;
    }
    throw new TestStudioApiError(response.status, detail, errorCode, extra);
  }
  const result = (await response.json()) as T;
  if (init?.method && init.method !== "GET" &&
      /^\/api\/test-studio\/(auth\/|billing\/(verify|switch-exam|cancel)|student\/profile|tests\/assemble)/.test(path)) {
    studentStatus.invalidate();
  }
  return result;
}

export function fetchStudioExams(): Promise<StudioExamSummary[]> {
  return tsRequest<StudioExamSummary[]>("/api/test-studio/exams");
}

export function fetchExamSyllabus(examCode: string): Promise<ExamSyllabusTree> {
  return tsRequest<ExamSyllabusTree>(`/api/test-studio/exams/${encodeURIComponent(examCode)}/syllabus`);
}

export interface DemoBootstrapFilters {
  examCode?: string;
  subjectCode?: string;
  chapterCode?: string;
  difficulty?: string;
  testType?: string;
}

export function bootstrapDemoPaper(
  examOrOptions?: string | DemoBootstrapFilters
): Promise<AssembledTestPaper> {
  const opts: DemoBootstrapFilters =
    typeof examOrOptions === "string" ? { examCode: examOrOptions } : examOrOptions ?? {};
  const params = new URLSearchParams();
  if (opts.examCode) params.set("exam_code", opts.examCode);
  if (opts.subjectCode && opts.subjectCode !== "all") {
    params.set("subject_code", opts.subjectCode);
  }
  if (opts.chapterCode && opts.chapterCode !== "all") {
    params.set("chapter_code", opts.chapterCode);
  }
  if (opts.difficulty && opts.difficulty !== "mixed") {
    params.set("difficulty", opts.difficulty);
  }
  if (opts.testType) {
    params.set("test_type", opts.testType);
  }
  const qs = params.toString() ? `?${params.toString()}` : "";
  return tsRequest<AssembledTestPaper>(`/api/test-studio/demo/bootstrap${qs}`, {
    method: "POST",
  });
}

export function assembleTestPaper(payload: AssembleTestPayload): Promise<AssembledTestPaper> {
  return tsRequest<AssembledTestPaper>("/api/test-studio/tests/assemble", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchRecentTestPapers(examCode?: string): Promise<TestPaperSummary[]> {
  const qs = examCode ? `?exam_code=${encodeURIComponent(examCode)}` : "";
  return tsRequest<TestPaperSummary[]>(`/api/test-studio/tests${qs}`);
}

export function fetchTestPaper(publicUid: string, paperSet: string = "A"): Promise<AssembledTestPaper> {
  return tsRequest<AssembledTestPaper>(
    `/api/test-studio/tests/${encodeURIComponent(publicUid)}/sets/${encodeURIComponent(paperSet)}`
  );
}

export function renameTestPaper(publicUid: string, title: string): Promise<AssembledTestPaper> {
  return tsRequest<AssembledTestPaper>(`/api/test-studio/tests/${encodeURIComponent(publicUid)}`, {
    method: "PATCH",
    body: JSON.stringify({ title }),
  });
}

export function replaceTestQuestion(
  paperUid: string,
  testQuestionId: number
): Promise<AssembledTestPaper> {
  return tsRequest<AssembledTestPaper>(
    `/api/test-studio/tests/${encodeURIComponent(paperUid)}/questions/${testQuestionId}/replace`,
    { method: "POST" }
  );
}

export function regenerateTestQuestion(
  paperUid: string,
  testQuestionId: number
): Promise<AssembledTestPaper> {
  return tsRequest<AssembledTestPaper>(
    `/api/test-studio/tests/${encodeURIComponent(paperUid)}/questions/${testQuestionId}/regenerate`,
    { method: "POST" }
  );
}

export function reportQuestionDefect(
  questionId: number,
  payload: { test_paper_id?: number; reason: string; details?: string }
): Promise<{ report_id: number; status: string }> {
  return tsRequest<{ report_id: number; status: string }>(
    `/api/test-studio/questions/${questionId}/report`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}

export function requestPdfExportJob(
  paperUid: string,
  payload: {
    doc_type: "question_paper" | "answer_key" | "detailed_solutions" | "combined";
    paper_set: "A" | "B" | "C" | "D";
    layout: "single" | "two_column";
  }
): Promise<PDFJobResponse> {
  return tsRequest<PDFJobResponse>(`/api/test-studio/tests/${encodeURIComponent(paperUid)}/pdf-jobs`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getPdfDownloadUrl(signedPath: string): string {
  if (signedPath.startsWith("http://") || signedPath.startsWith("https://")) {
    return signedPath;
  }
  return `${API_BASE}${signedPath}`;
}

// --- Phase 5: Auth & Single ₹49 Plan Billing ---

export interface StudentSessionData {
  authenticated: boolean;
  user: {
    id: number;
    email: string;
    role: string;
    auth_provider: string;
    display_name?: string | null;
    preferred_exam_code?: string | null;
    target_rank?: number | null;
    target_college_id?: number | null;
    preferred_language?: string;
  } | null;
  subscription: {
    active: boolean;
    plan_code: string;
    plan_name: string;
    amount_inr: number;
    currency: string;
    status: string;
    is_legacy_all_exam?: boolean;
    legacy_migration_notice?: string | null;
    subscribed_examination?: SubscribedExamRef | null;
    pending_examination?: PendingExamRef | null;
    exam_switch_requested_at?: string | null;
    cancel_at_period_end?: boolean;
    current_period_start?: string | null;
    current_period_end?: string | null;
    next_billing_at?: string | null;
  } | null;
  daily_usage?: DailyUsageStatus | null;
  usage_allowance: {
    fresh_ai_questions_remaining: number;
    fresh_ai_questions_limit: number;
    fresh_ai_questions_used?: number;
    regenerations_remaining: number;
    regenerations_limit?: number;
    explanations_remaining?: number;
    bank_practice_remaining: number;
    bank_practice_limit?: number;
    period_end: string;
  } | null;
}

export function fetchPricingPlan(): Promise<{
  headline?: string;
  subheading?: string;
  plans: Array<{
    plan_code: string;
    plan_name: string;
    amount_inr: number;
    currency: string;
    billing_cycle: string;
    daily_test_limit: number;
    reset_timezone: string;
    includes_one_selected_exam_only: boolean;
    cta_label: string;
    terms: string;
    features: string[];
  }>;
  exam_cards: ExamSubscriptionCard[];
  free_demo_available: boolean;
  google_oauth_configured: boolean;
}> {
  return tsRequest("/api/test-studio/pricing");
}

export const STUDENT_AUTH_EVENT = "rp-student-auth-changed";
const studentStatus = sessionLookup(
  () => tsRequest<StudentSessionData>("/api/test-studio/auth/me", { cache: "no-store" }),
  STUDENT_AUTH_EVENT
);
export const fetchCurrentStudent = studentStatus.read;

export function signupStudent(payload: {
  email: string;
  password: string;
  display_name?: string;
  preferred_exam_code?: string;
  dpdp_consent: boolean;
  is_minor?: boolean;
  guardian_consent?: boolean;
}): Promise<StudentSessionData> {
  return tsRequest("/api/test-studio/auth/signup", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function loginStudent(payload: { email: string; password: string }): Promise<StudentSessionData> {
  return tsRequest("/api/test-studio/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function googleLoginStudent(payload: { id_token: string }): Promise<StudentSessionData> {
  return tsRequest("/api/test-studio/auth/google", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function logoutStudent(): Promise<{ authenticated: boolean }> {
  return tsRequest("/api/test-studio/auth/logout", { method: "POST" });
}

export function deleteStudentAccount(): Promise<{ deleted: boolean; message: string }> {
  return tsRequest("/api/test-studio/auth/account", { method: "DELETE" });
}

export function createProCheckout(
  examinationCode: string,
  confirmSelectedExam = false,
  billingMode: "order" | "subscription" = "order"
): Promise<{
  subscription_id: number;
  plan_code: string;
  plan_name: string;
  examination_code: string;
  examination_name: string;
  daily_test_limit: number;
  amount_inr: number;
  amount_paise: number;
  currency: string;
  razorpay_key_id: string;
  razorpay_order_id?: string | null;
  razorpay_subscription_id?: string | null;
  gateway_mode: string;
  billing_cycle?: string;
  renewal_terms: string;
  cancellation_policy?: string;
  switching_policy?: string;
}> {
  return tsRequest("/api/test-studio/billing/checkout", {
    method: "POST",
    body: JSON.stringify({
      examination_code: examinationCode,
      confirm_selected_exam: confirmSelectedExam,
      plan_code: "examrank_ai_pro",
      billing_mode: billingMode,
    }),
  });
}

export function verifyProPayment(payload: {
  razorpay_payment_id: string;
  razorpay_signature: string;
  razorpay_order_id?: string | null;
  razorpay_subscription_id?: string | null;
  examination_code?: string | null;
}): Promise<{
  status: string;
  plan_name?: string;
  examination_code?: string | null;
  examination_name?: string | null;
  daily_test_limit?: number;
  current_period_end?: string;
}> {
  return tsRequest("/api/test-studio/billing/verify", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function scheduleExamSwitch(
  targetExaminationCode: string,
  confirmSwitch = true
): Promise<{
  status: string;
  current_examination_code?: string | null;
  pending_examination_code: string;
  pending_examination_name: string;
  effective_after?: string | null;
  message: string;
}> {
  return tsRequest("/api/test-studio/billing/switch-exam", {
    method: "POST",
    body: JSON.stringify({ target_examination_code: targetExaminationCode, confirm_switch: confirmSwitch }),
  });
}

export function cancelExamSwitch(): Promise<{ status: string; message: string }> {
  return tsRequest("/api/test-studio/billing/switch-exam", { method: "DELETE" });
}

export function cancelProSubscription(): Promise<{
  status: string;
  cancel_at_period_end: boolean;
  access_retained_until?: string | null;
  message: string;
}> {
  return tsRequest("/api/test-studio/billing/cancel", { method: "POST" });
}

export function fetchBillingHistory(): Promise<{
  subscriptions: Array<{ id: number; status: string; amount_inr: number }>;
  payments: Array<{
    id: number;
    amount_inr: number;
    status: string;
    razorpay_payment_id?: string | null;
    razorpay_order_id?: string | null;
  }>;
}> {
  return tsRequest("/api/test-studio/billing/history");
}

// --- Phase 6: Online Mock Test Runner & Mistake Notebook ---

export function startOrResumeAttempt(paperUid: string): Promise<AttemptStateData> {
  return tsRequest(`/api/test-studio/tests/${encodeURIComponent(paperUid)}/attempts/start`, {
    method: "POST",
  });
}

export function fetchAttemptState(attemptId: number): Promise<AttemptStateData> {
  return tsRequest(`/api/test-studio/attempts/${attemptId}`);
}

export function autosaveAttemptAnswer(
  attemptId: number,
  payload: {
    test_question_id: number;
    submitted_answer: { keys?: string[]; value?: string } | null;
    is_marked_for_review: boolean;
    time_spent_seconds: number;
  }
): Promise<{ saved: boolean; remaining_seconds: number }> {
  return tsRequest(`/api/test-studio/attempts/${attemptId}/autosave`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function submitMockAttempt(attemptId: number): Promise<AttemptStateData> {
  return tsRequest(`/api/test-studio/attempts/${attemptId}/submit`, { method: "POST" });
}

export function fetchMistakeNotebook(examCode?: string, dueOnly = false): Promise<MistakeNotebookItem[]> {
  const params = new URLSearchParams();
  if (examCode) params.set("exam_code", examCode);
  if (dueOnly) params.set("due_only", "true");
  const qs = params.toString() ? `?${params.toString()}` : "";
  return tsRequest(`/api/test-studio/student/mistakes${qs}`);
}

export function updateMistakeEntry(
  entryId: number,
  payload: { notes?: string; student_corrected_tag?: string; mastered?: boolean; sm2_quality?: number }
): Promise<MistakeNotebookItem> {
  return tsRequest(`/api/test-studio/student/mistakes/${entryId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function generateMistakeReattemptPaper(examination_code: string, limit = 10): Promise<AssembledTestPaper> {
  return tsRequest("/api/test-studio/student/mistakes/reattempt-paper", {
    method: "POST",
    body: JSON.stringify({ examination_code, limit }),
  });
}

export function fetchBookmarks(): Promise<BookmarkItem[]> {
  return tsRequest("/api/test-studio/student/bookmarks");
}

export function toggleBookmark(questionId: number, notes?: string): Promise<{ bookmarked: boolean }> {
  return tsRequest(`/api/test-studio/student/bookmarks/${questionId}`, {
    method: "POST",
    body: JSON.stringify({ notes }),
  });
}

// --- Phase 7: Student Dashboard & Admin Operations ---

export function fetchStudentDashboard(): Promise<StudentDashboardData> {
  return tsRequest("/api/test-studio/student/dashboard");
}

export function updateStudentProfile(payload: {
  display_name?: string;
  preferred_exam_code?: string;
  target_rank?: number;
  target_college_id?: number;
  preferred_language?: "en" | "hi";
}): Promise<{ display_name?: string | null; preferred_exam_code?: string | null; target_rank?: number | null }> {
  return tsRequest("/api/test-studio/student/profile", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function fetchAdminTestStudioOverview(): Promise<AdminTestStudioOverviewData> {
  return tsRequest("/api/admin/test-studio/overview");
}

export function fetchAdminPatterns(): Promise<StudioExamPattern[]> {
  return tsRequest("/api/admin/test-studio/patterns");
}

export function adminVerifyPattern(
  patternId: number,
  payload: { verification_status: "verified" | "unverified" | "disabled"; official_source_urls: string[]; notes?: string }
): Promise<StudioExamPattern> {
  return tsRequest(`/api/admin/test-studio/patterns/${patternId}/verify`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function adminVerifyConfirmed2027(): Promise<{
  verified_exam_codes: string[];
  awaiting_bulletin_exam_codes: string[];
  verified_count: number;
  awaiting_count: number;
}> {
  return tsRequest("/api/admin/test-studio/patterns/verify-confirmed-2027", {
    method: "POST",
  });
}

export function adminSeedStarterBank(): Promise<{
  total_inserted: number;
  inserted_by_exam: Record<string, number>;
  validated_counts_by_exam: Record<string, number>;
  total_validated_questions: number;
}> {
  return tsRequest("/api/admin/test-studio/bank/seed-starter", {
    method: "POST",
  });
}

export function fetchAdminEnvStatus(): Promise<AdminEnvStatusData> {
  return tsRequest("/api/admin/test-studio/env-status");
}

export function fetchAdminReviewQueue(status = "flagged_review"): Promise<AdminReviewQueueData> {
  return tsRequest(`/api/admin/test-studio/review-queue?status=${encodeURIComponent(status)}`);
}

export function adminReviewQuestion(
  questionId: number,
  decision: "validated" | "rejected" | "flagged_review",
  notes?: string
): Promise<{ question_id: number; validation_status: string }> {
  return tsRequest(`/api/admin/test-studio/questions/${questionId}/review`, {
    method: "POST",
    body: JSON.stringify({ decision, notes }),
  });
}

export function adminResolveReport(
  reportId: number,
  confirm_defect: boolean,
  notes?: string
): Promise<{ report_id: number; status: string }> {
  return tsRequest(`/api/admin/test-studio/reports/${reportId}/resolve`, {
    method: "POST",
    body: JSON.stringify({ confirm_defect, notes }),
  });
}

export function adminUpdateFairUsage(payload: {
  fresh_ai_questions_limit: number;
  regenerations_limit: number;
  explanations_limit: number;
  bank_practice_limit: number;
  max_concurrent_jobs_per_user: number;
}): Promise<Record<string, number>> {
  return tsRequest("/api/admin/test-studio/fair-usage", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function adminToggleUserActive(userId: number, active: boolean): Promise<{ user_id: number; is_active: boolean }> {
  return tsRequest(`/api/admin/test-studio/users/${userId}/toggle-active?active=${active}`, {
    method: "POST",
  });
}

export function adminUpdateExamSettings(
  examCode: string,
  payload: { is_active?: boolean; daily_test_limit?: number }
): Promise<{
  examination_code: string;
  name: string;
  is_active: boolean;
  daily_test_limit: number;
}> {
  return tsRequest(`/api/admin/test-studio/examinations/${encodeURIComponent(examCode)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function fetchDailyChallenge(examCode?: string): Promise<DailyChallengeData> {
  const qs = examCode ? `?exam_code=${encodeURIComponent(examCode)}` : "";
  return tsRequest(`/api/test-studio/daily-challenge${qs}`);
}

export function submitDailyChallenge(
  istDate: string,
  answers: Record<number, { keys?: string[]; value?: string }>,
  options?: { question_ids?: number[]; examination_code?: string }
): Promise<DailyChallengeSubmitResponse> {
  return tsRequest("/api/test-studio/daily-challenge/submit", {
    method: "POST",
    body: JSON.stringify({
      ist_date: istDate,
      answers,
      ...(options?.question_ids ? { question_ids: options.question_ids } : {}),
      ...(options?.examination_code ? { examination_code: options.examination_code } : {}),
    }),
  });
}

export type PrivacyFunnelEventName =
  | "homepage_viewed"
  | "hero_cta_clicked"
  | "exam_selected"
  | "subject_selected"
  | "prompt_suggested"
  | "demo_started"
  | "demo_completed"
  | "results_viewed"
  | "pricing_viewed"
  | "checkout_initiated"
  | "payment_verified"
  | "subscription_renewed"
  | "subscription_cancelled"
  | "daily_challenge_submitted";

type PendingEvent = {
  payload: { event_name: PrivacyFunnelEventName; examination_code?: string; variant?: string };
  finish: (result: { recorded: boolean }) => void;
};
// Match the existing backend analytics allowlist. Other UI signals were
// posted on every visit but discarded by record_analytics_event.
const recordedEvents = new Set<PrivacyFunnelEventName>([
  "demo_started", "demo_completed", "checkout_initiated", "payment_verified",
  "subscription_renewed", "subscription_cancelled", "daily_challenge_submitted",
]);
const eventQueue: PendingEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | undefined;

function flushEvents() {
  clearTimeout(flushTimer);
  if (typeof window !== "undefined") window.removeEventListener("pagehide", flushEvents);
  const batch = eventQueue.splice(0);
  if (!batch.length) return;
  const single = batch.length === 1;
  void tsRequest<{ recorded: boolean }>(single ? "/api/test-studio/analytics/event" : "/api/test-studio/analytics/events", {
    method: "POST",
    keepalive: true,
    body: JSON.stringify(single ? batch[0].payload : batch.map(({ payload }) => payload)),
  }).catch(() => ({ recorded: false })).then((result) => {
    for (const event of batch) event.finish(result);
  });
}

export function trackPrivacyEvent(
  eventName: PrivacyFunnelEventName,
  examinationCode?: string,
  variant?: string
): Promise<{ recorded: boolean }> {
  if (!recordedEvents.has(eventName)) return Promise.resolve({ recorded: false });
  return new Promise((finish) => {
    eventQueue.push({
      payload: { event_name: eventName, examination_code: examinationCode, ...(variant ? { variant } : {}) },
      finish,
    });
    if (eventQueue.length === 1) {
      flushTimer = setTimeout(flushEvents, 750);
      if (typeof window !== "undefined") window.addEventListener("pagehide", flushEvents);
    }
    if (eventQueue.length >= 10) flushEvents();
  });
}

const FRIENDLY_EXAM_NAMES: Record<string, string> = {
  jee_main: "JEE Main (Paper 1 — B.E./B.Tech)",
  jee_adv: "JEE Advanced (IIT Entrance)",
  neet_ug: "NEET UG (Medical & Dental)",
  gate_cs: "GATE Computer Science (CS)",
  gate_ece: "GATE Electronics & Communication (ECE)",
  gate_ee: "GATE Electrical Engineering (EE)",
  cat: "CAT (IIM MBA)",
  clat_ug: "CLAT UG (Law)",
  upsc_prelims: "UPSC CSE Prelims (GS-I)",
  cuet_ug: "CUET UG",
  ugc_net: "UGC NET",
  ssc_cgl: "SSC CGL",
};

export function formatExamDisplayName(code: string | null | undefined, fallback?: string): string {
  if (!code) return fallback || "Competitive Examination";
  return FRIENDLY_EXAM_NAMES[code.trim().toLowerCase()] || fallback || code;
}
