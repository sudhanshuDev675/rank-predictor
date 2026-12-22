import { sessionLookup } from "./sessionLookup";
import type {
  ExamBlueprintConfig,
  ExamDetailResponse,
  ExamSummary,
  PredictRequest,
  PredictResponse,
  ResponseSheetPredictionResponse,
  ResponseSheetRequest,
  TrainResponse,
} from "./types";

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "").replace(/\/$/, "");

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.status = status;
    this.detail = detail;
  }
}

export interface AdminAuthStatus {
  authenticated: boolean;
  configured: boolean;
}

export const ADMIN_AUTH_EVENT = "rp-admin-auth-changed";

const adminStatus = sessionLookup(
  () => requestJson<AdminAuthStatus>("/api/admin/auth/status", { cache: "no-store" }),
  ADMIN_AUTH_EVENT
);
export const notifyAdminAuthChanged = adminStatus.invalidate;

async function requestJson<T>(path: string, init?: RequestInit, timeoutMs = 20000): Promise<T> {
  const timeoutCtrl = new AbortController();
  const externalSignal = init?.signal;
  const onExternalAbort = () => timeoutCtrl.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      timeoutCtrl.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }
  const timer = setTimeout(() => timeoutCtrl.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      signal: timeoutCtrl.signal,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError" && !externalSignal?.aborted) {
      throw new ApiError(408, "Request timed out while contacting the server. Please retry.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const payload = (await response.json()) as { detail?: unknown };
      if (typeof payload.detail === "string") {
        detail = payload.detail;
      } else if (payload.detail !== undefined) {
        detail = JSON.stringify(payload.detail);
      }
    } catch {
      const text = await response.text().catch(() => "");
      if (text) detail = text;
    }
    throw new ApiError(response.status, detail);
  }

  return (await response.json()) as T;
}

export function fetchActiveExams(): Promise<ExamSummary[]> {
  return requestJson<ExamSummary[]>("/api/exams");
}

export function fetchExamDetail(examId: string): Promise<ExamDetailResponse> {
  return requestJson<ExamDetailResponse>(`/api/exams/${encodeURIComponent(examId)}`);
}

export function predictExamRank(
  examId: string,
  body: PredictRequest,
  signal?: AbortSignal
): Promise<PredictResponse> {
  return requestJson<PredictResponse>(`/api/predict/${encodeURIComponent(examId)}`, {
    method: "POST",
    body: JSON.stringify(body),
    signal,
  });
}

export function predictFromResponseSheet(
  examId: string,
  body: ResponseSheetRequest,
  signal?: AbortSignal
): Promise<ResponseSheetPredictionResponse> {
  return requestJson<ResponseSheetPredictionResponse>(
    `/api/predict/${encodeURIComponent(examId)}/from-response`,
    {
      method: "POST",
      body: JSON.stringify(body),
      signal,
    }
  );
}

export function fetchAdminAuthStatus(): Promise<AdminAuthStatus> {
  return adminStatus.read();
}

export async function adminLogin(adminKey: string): Promise<AdminAuthStatus> {
  const res = await requestJson<AdminAuthStatus>("/api/admin/auth/login", {
    method: "POST",
    body: JSON.stringify({ admin_key: adminKey }),
  });
  notifyAdminAuthChanged();
  return res;
}

export async function adminLogout(): Promise<AdminAuthStatus> {
  const res = await requestJson<AdminAuthStatus>("/api/admin/auth/logout", {
    method: "POST",
  });
  notifyAdminAuthChanged();
  return res;
}

export function adminListExams(): Promise<ExamSummary[]> {
  return requestJson<ExamSummary[]>("/api/admin/exams");
}

export function adminCreateExam(
  blueprint: ExamBlueprintConfig,
  autoTrain = false
): Promise<ExamDetailResponse> {
  return requestJson<ExamDetailResponse>(
    `/api/admin/exams?auto_train=${autoTrain ? "true" : "false"}`,
    {
      method: "POST",
      body: JSON.stringify(blueprint),
    }
  );
}

export function adminUpdateExam(
  examId: string,
  blueprint: ExamBlueprintConfig,
  autoTrain = false
): Promise<ExamDetailResponse> {
  return requestJson<ExamDetailResponse>(
    `/api/admin/exams/${encodeURIComponent(examId)}?auto_train=${autoTrain ? "true" : "false"}`,
    {
      method: "PUT",
      body: JSON.stringify(blueprint),
    }
  );
}

export function adminDeleteExam(
  examId: string
): Promise<{ exam_id: string; deleted_config: boolean; deleted_model: boolean }> {
  return requestJson(`/api/admin/exams/${encodeURIComponent(examId)}`, {
    method: "DELETE",
  });
}

export function adminTrainExam(examId: string): Promise<TrainResponse> {
  return requestJson<TrainResponse>(`/api/admin/exams/${encodeURIComponent(examId)}/train`, {
    method: "POST",
  });
}
