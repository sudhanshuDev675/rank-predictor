import { ApiError } from "@/lib/api";
import type {
  CollegeCompareItem,
  CollegeCutoffRecord,
  CollegeDetailResponse,
  CollegeFilterOptions,
  CollegePredictRequest,
  CollegePredictResponse,
  CollegeSearchItem,
  DatasetImportResponse,
  DatasetVersionSummary,
  ExamCollegeCode,
} from "@/lib/types";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "";

async function requestCollegeJson<T>(path: string, init?: RequestInit): Promise<T> {
  const isFormData = typeof FormData !== "undefined" && init?.body instanceof FormData;
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const data = (await response.json()) as { detail?: unknown };
      if (typeof data.detail === "string") {
        detail = data.detail;
      } else if (Array.isArray(data.detail)) {
        detail = data.detail
          .map((item) => (typeof item === "object" && item && "msg" in item ? String(item.msg) : String(item)))
          .join("; ");
      }
    } catch {
      // Ignore invalid JSON error bodies
    }
    throw new ApiError(response.status, detail);
  }

  return (await response.json()) as T;
}

export function fetchCollegeFilters(examinationCode?: ExamCollegeCode): Promise<CollegeFilterOptions> {
  const qs = examinationCode ? `?examination_code=${encodeURIComponent(examinationCode)}` : "";
  return requestCollegeJson<CollegeFilterOptions>(`/api/colleges/filters${qs}`);
}

export function predictCollegesApi(payload: CollegePredictRequest): Promise<CollegePredictResponse> {
  return requestCollegeJson<CollegePredictResponse>("/api/colleges/predict", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function searchCollegesApi(params: {
  q?: string;
  examination_code?: ExamCollegeCode;
  college_type?: string;
  state?: string;
  branch?: string;
  page?: number;
  page_size?: number;
}): Promise<{ total: number; page: number; page_size: number; items: CollegeSearchItem[] }> {
  const sp = new URLSearchParams();
  if (params.q) sp.set("q", params.q);
  if (params.examination_code) sp.set("examination_code", params.examination_code);
  if (params.college_type) sp.set("college_type", params.college_type);
  if (params.state) sp.set("state", params.state);
  if (params.branch) sp.set("branch", params.branch);
  if (params.page) sp.set("page", String(params.page));
  if (params.page_size) sp.set("page_size", String(params.page_size));
  return requestCollegeJson(`/api/colleges/search?${sp.toString()}`);
}

export function fetchCollegeDetail(institutionId: number): Promise<CollegeDetailResponse> {
  return requestCollegeJson<CollegeDetailResponse>(`/api/colleges/${institutionId}`);
}

export function fetchCollegeCutoffs(
  institutionId: number,
  params?: {
    examination_code?: ExamCollegeCode;
    programme_id?: number;
    category?: string;
    quota?: string;
    authority?: string;
  },
): Promise<{ institution: Record<string, unknown>; total: number; records: CollegeCutoffRecord[] }> {
  const sp = new URLSearchParams();
  if (params?.examination_code) sp.set("examination_code", params.examination_code);
  if (params?.programme_id) sp.set("programme_id", String(params.programme_id));
  if (params?.category) sp.set("category", params.category);
  if (params?.quota) sp.set("quota", params.quota);
  if (params?.authority) sp.set("authority", params.authority);
  const qs = sp.toString() ? `?${sp.toString()}` : "";
  return requestCollegeJson(`/api/colleges/${institutionId}/cutoffs${qs}`);
}

export function compareCollegesApi(payload: {
  examination_code: ExamCollegeCode;
  items: CollegeCompareItem[];
  category?: string;
  counselling_year?: number | null;
}): Promise<{
  examination_code: string;
  count: number;
  items: {
    institution: CollegeDetailResponse["institution"];
    programme: { id: number; name: string; branch_group: string; degree: string | null } | null;
    fees: CollegeDetailResponse["fees"][number] | null;
    placement: CollegeDetailResponse["placements"][number] | null;
    cutoffs: Record<string, unknown>[];
  }[];
}> {
  return requestCollegeJson("/api/colleges/compare", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchPublishedDatasetVersions(
  examinationCode?: ExamCollegeCode,
): Promise<DatasetVersionSummary[]> {
  const qs = examinationCode ? `?examination_code=${encodeURIComponent(examinationCode)}` : "";
  return requestCollegeJson<DatasetVersionSummary[]>(`/api/colleges/datasets/versions${qs}`);
}

export function adminListDatasetVersions(): Promise<DatasetVersionSummary[]> {
  return requestCollegeJson<DatasetVersionSummary[]>("/api/admin/datasets/versions");
}

export function adminUploadDataset(formData: FormData): Promise<DatasetImportResponse> {
  return requestCollegeJson<DatasetImportResponse>("/api/admin/datasets/upload", {
    method: "POST",
    body: formData,
  });
}

export function adminPreviewDatasetVersion(versionId: number): Promise<
  DatasetVersionSummary & {
    total_rows: number;
    inserted_rows: number;
    duplicate_rows: number;
    invalid_rows: number;
    errors: string[];
    preview: Record<string, unknown>[];
  }
> {
  return requestCollegeJson(`/api/admin/datasets/versions/${versionId}/preview`);
}

export function adminPublishDatasetVersion(versionId: number): Promise<{
  version_id: number;
  version_tag: string;
  status: string;
  record_count: number;
  published_at: string;
}> {
  return requestCollegeJson(`/api/admin/datasets/versions/${versionId}/publish`, {
    method: "POST",
  });
}

export function adminRollbackDatasetVersion(versionId: number): Promise<{
  version_id: number;
  version_tag: string;
  status: string;
  record_count: number;
}> {
  return requestCollegeJson(`/api/admin/datasets/versions/${versionId}/rollback`, {
    method: "POST",
  });
}

export function adminListInstitutions(params: {
  q?: string;
  college_type?: string;
  page?: number;
}): Promise<{
  total: number;
  page: number;
  page_size: number;
  items: {
    id: number;
    canonical_code: string;
    name: string;
    college_type: string;
    city: string | null;
    state: string | null;
    official_website: string | null;
    nirf_rank: number | null;
    nirf_year: number | null;
    nirf_category: string | null;
    annual_tuition_fee_inr: number | null;
  }[];
}> {
  const sp = new URLSearchParams();
  if (params.q) sp.set("q", params.q);
  if (params.college_type) sp.set("college_type", params.college_type);
  if (params.page) sp.set("page", String(params.page));
  return requestCollegeJson(`/api/admin/datasets/institutions?${sp.toString()}`);
}

export function adminUpdateInstitution(
  institutionId: number,
  payload: {
    name?: string;
    college_type?: string;
    city?: string;
    state?: string;
    official_website?: string;
    nirf_rank?: number | null;
    nirf_year?: number | null;
    nirf_category?: string | null;
  },
): Promise<Record<string, unknown>> {
  return requestCollegeJson(`/api/admin/datasets/institutions/${institutionId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function adminUpsertInstitutionFee(
  institutionId: number,
  payload: {
    programme_group: string;
    academic_year: number;
    annual_tuition_fee_inr?: number | null;
    total_annual_fee_inr?: number | null;
    fee_notes?: string;
    source_url: string;
  },
): Promise<Record<string, unknown>> {
  return requestCollegeJson(`/api/admin/datasets/institutions/${institutionId}/fees`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function adminListRounds(): Promise<{
  years: { id: number; year: number; is_active: number }[];
  rounds: {
    id: number;
    authority_id: number;
    authority_code: string;
    authority_name: string;
    year: number;
    round_number: number;
    round_label: string;
    is_final_round: number;
  }[];
}> {
  return requestCollegeJson("/api/admin/datasets/rounds");
}

export function adminUpsertRound(payload: {
  authority_code: string;
  year: number;
  round_number: number;
  round_label: string;
  is_final_round: boolean;
  is_active_year: boolean;
}): Promise<Record<string, unknown>> {
  return requestCollegeJson("/api/admin/datasets/rounds", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
