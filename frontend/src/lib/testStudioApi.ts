import { ApiError } from "./api";
import type {
  AdminReviewQueueData,
  AdminTestStudioOverviewData,
  AssembleTestPayload,
  AssembledTestPaper,
  AttemptStateData,
  BookmarkItem,
  ExamSyllabusTree,
  MistakeNotebookItem,
  PDFJobResponse,
  StudentDashboardData,
  StudioExamPattern,
  StudioExamSummary,
  TestPaperSummary,
} from "./testStudioTypes";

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
    try {
      const payload = (await response.json()) as { detail?: unknown };
      if (typeof payload.detail === "string") {
        detail = payload.detail;
      } else if (payload.detail && typeof payload.detail === "object") {
        const obj = payload.detail as { message?: string };
        detail = obj.message || JSON.stringify(payload.detail);
      }
    } catch {
      const txt = await response.text().catch(() => "");
      if (txt) detail = txt;
    }
    throw new ApiError(response.status, detail);
  }
  return (await response.json()) as T;
}

export function fetchStudioExams(): Promise<StudioExamSummary[]> {
  return tsRequest<StudioExamSummary[]>("/api/test-studio/exams");
}

export function fetchExamSyllabus(examCode: string): Promise<ExamSyllabusTree> {
  return tsRequest<ExamSyllabusTree>(`/api/test-studio/exams/${encodeURIComponent(examCode)}/syllabus`);
}

export function bootstrapDemoPaper(): Promise<AssembledTestPaper> {
  return tsRequest<AssembledTestPaper>("/api/test-studio/demo/bootstrap", {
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
    cancel_at_period_end?: boolean;
    current_period_start?: string | null;
    current_period_end?: string | null;
  } | null;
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
  plans: Array<{
    plan_code: string;
    plan_name: string;
    amount_inr: number;
    currency: string;
    billing_cycle: string;
    cta_label: string;
    terms: string;
    features: string[];
  }>;
  free_demo_available: boolean;
  google_oauth_configured: boolean;
}> {
  return tsRequest("/api/test-studio/pricing");
}

export function fetchCurrentStudent(): Promise<StudentSessionData> {
  return tsRequest("/api/test-studio/auth/me");
}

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

export function createProCheckout(billingMode: "order" | "subscription" = "order"): Promise<{
  subscription_id: number;
  plan_code: string;
  plan_name: string;
  amount_inr: number;
  amount_paise: number;
  currency: string;
  razorpay_key_id: string;
  razorpay_order_id?: string | null;
  razorpay_subscription_id?: string | null;
  gateway_mode: string;
  renewal_terms: string;
}> {
  return tsRequest("/api/test-studio/billing/checkout", {
    method: "POST",
    body: JSON.stringify({ plan_code: "examrank_ai_pro", billing_mode: billingMode }),
  });
}

export function verifyProPayment(payload: {
  razorpay_payment_id: string;
  razorpay_signature: string;
  razorpay_order_id?: string | null;
  razorpay_subscription_id?: string | null;
}): Promise<{ status: string; plan_name?: string; current_period_end?: string }> {
  return tsRequest("/api/test-studio/billing/verify", {
    method: "POST",
    body: JSON.stringify(payload),
  });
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
