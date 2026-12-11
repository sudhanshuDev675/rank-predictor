"""Pydantic request and response schemas for prediction and admin exam management."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

from ml_pipeline.config_loader import ExamBlueprintConfig, ScoringConfig


class ExamSummary(BaseModel):
    exam_id: str
    display_name: str
    short_name: str
    conducting_body: str
    academic_year: int
    total_candidates: int
    description: str
    theme_accent: str
    is_active: bool
    scoring: ScoringConfig
    subject_count: int
    shift_count: int
    category_count: int
    model_ready: bool
    trained_at: str | None = None
    metrics: dict[str, Any] = Field(default_factory=dict)


class ExamDetailResponse(BaseModel):
    blueprint: ExamBlueprintConfig
    model_ready: bool
    trained_at: str | None = None
    metrics: dict[str, Any] = Field(default_factory=dict)


class PredictRequest(BaseModel):
    subject_scores: dict[str, float] = Field(..., min_length=1)
    shift_id: str = Field(..., min_length=1)
    category_id: str = Field(..., min_length=1)


class RankInterval(BaseModel):
    optimistic: int = Field(..., ge=1)
    expected: int = Field(..., ge=1)
    conservative: int = Field(..., ge=1)


class CategoryRankOutput(RankInterval):
    category_id: str
    category_label: str
    cutoff_percentile: float
    cutoff_status: Literal["Likely Qualified", "Borderline", "Below Historical Cutoff"]


class ShiftAnalysis(BaseModel):
    shift_id: str
    shift_label: str
    raw_total_marks: float
    normalized_marks: float
    normalization_delta: float
    shift_percentile: float
    shift_z_score: float
    shift_difficulty_index: float


class SubjectInsight(BaseModel):
    subject_id: str
    label: str
    marks: float
    max_marks: float
    min_marks: float
    percentage_of_max: float
    normalized_strength: float
    tie_breaker_priority: int


class PredictResponse(BaseModel):
    exam_id: str
    exam_name: str
    total_candidates: int
    rank_scale: Literal["AIR", "PERCENTILE_FIRST"]
    air_rank: RankInterval
    category_rank: CategoryRankOutput
    predicted_percentile: float
    shift_analysis: ShiftAnalysis
    subject_breakdown: list[SubjectInsight]
    model_metadata: dict[str, Any]


class TrainResponse(BaseModel):
    exam_id: str
    model_ready: bool
    artifact_path: str
    trained_at: str | None = None
    metrics: dict[str, Any]


class DeleteExamResponse(BaseModel):
    exam_id: str
    deleted_config: bool
    deleted_model: bool
