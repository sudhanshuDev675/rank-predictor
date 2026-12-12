import type { PredictResponse } from "./types";

const HISTORY_KEY = "erp_prediction_history_v1";
const COUNTDOWN_KEY = "erp_exam_countdown_targets_v1";
const MAX_HISTORY_ITEMS = 12;

export interface PredictionHistoryItem {
  id: string;
  exam_id: string;
  short_name: string;
  exam_name: string;
  raw_marks: number;
  max_marks: number;
  normalized_marks: number;
  predicted_percentile: number;
  expected_air: number;
  optimistic_air: number;
  conservative_air: number;
  shift_id: string;
  shift_label: string;
  category_id: string;
  category_label: string;
  subject_scores: Record<string, number>;
  created_at: string;
}

export function loadPredictionHistory(): PredictionHistoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PredictionHistoryItem[]) : [];
  } catch {
    return [];
  }
}

export function savePredictionToHistory(
  result: PredictResponse,
  shortName: string,
  maxMarks: number,
  subjectScores: Record<string, number>
): PredictionHistoryItem[] {
  if (typeof window === "undefined") return [];
  const current = loadPredictionHistory();
  const entry: PredictionHistoryItem = {
    id: `${result.exam_id}-${Date.now()}`,
    exam_id: result.exam_id,
    short_name: shortName,
    exam_name: result.exam_name,
    raw_marks: result.shift_analysis.raw_total_marks,
    max_marks: maxMarks,
    normalized_marks: result.shift_analysis.normalized_marks,
    predicted_percentile: result.predicted_percentile,
    expected_air: result.air_rank.expected,
    optimistic_air: result.air_rank.optimistic,
    conservative_air: result.air_rank.conservative,
    shift_id: result.shift_analysis.shift_id,
    shift_label: result.shift_analysis.shift_label,
    category_id: result.category_rank.category_id,
    category_label: result.category_rank.category_label,
    subject_scores: { ...subjectScores },
    created_at: new Date().toISOString(),
  };

  // Deduplicate immediate identical consecutive state
  const first = current[0];
  if (
    first &&
    first.exam_id === entry.exam_id &&
    first.raw_marks === entry.raw_marks &&
    first.shift_id === entry.shift_id &&
    first.category_id === entry.category_id
  ) {
    const updated = [entry, ...current.slice(1)].slice(0, MAX_HISTORY_ITEMS);
    try {
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
    } catch {
      // Ignore quota errors cleanly
    }
    return updated;
  }

  const next = [entry, ...current].slice(0, MAX_HISTORY_ITEMS);
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function clearPredictionHistory(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Ignore storage errors
  }
}

export interface ExamCountdownTarget {
  label: string;
  targetDate: string; // YYYY-MM-DD
}

export function loadCountdownTargets(): Record<string, ExamCountdownTarget> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(COUNTDOWN_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, ExamCountdownTarget>)
      : {};
  } catch {
    return {};
  }
}

export function saveCountdownTarget(
  examId: string,
  target: ExamCountdownTarget | null
): Record<string, ExamCountdownTarget> {
  const all = loadCountdownTargets();
  if (target && target.targetDate) {
    all[examId] = target;
  } else {
    delete all[examId];
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(COUNTDOWN_KEY, JSON.stringify(all));
    } catch {
      // Ignore storage errors
    }
  }
  return all;
}
