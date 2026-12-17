"""Pydantic schemas for ExamRank Test Studio configuration, patterns, and validation."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator

QUESTION_TYPE_ENUM = Literal[
    "single_mcq",
    "multiple_mcq",
    "numerical",
    "tita",
    "assertion_reason",
    "statement_based",
    "match_following",
    "passage_comprehension",
    "case_study",
    "di_set",
    "lr_set",
    "diagram_based",
    "graph_based",
]

VERIFICATION_STATUS_ENUM = Literal["verified", "unverified", "disabled"]


class PartialMarkingRule(BaseModel):
    enabled: bool = False
    mode: Literal["none", "per_correct_option_zero_wrong", "custom_step"] = "none"
    marks_per_correct_option: float = 0.0
    zero_if_any_incorrect: bool = True
    description: str = ""


class ExamSectionSpec(BaseModel):
    section_id: str = Field(..., min_length=1, max_length=64)
    name: str = Field(..., min_length=2, max_length=120)
    subject_code: str = Field(..., min_length=1, max_length=64)
    question_types: list[QUESTION_TYPE_ENUM] = Field(..., min_length=1)
    total_questions: int = Field(..., ge=1, le=200)
    compulsory_questions: int = Field(..., ge=1, le=200)
    optional_questions: int = Field(0, ge=0, le=100)
    marks_per_question: float = Field(..., gt=0, le=20)
    negative_marks: float = Field(0.0, ge=0.0, le=10.0)
    partial_marking: PartialMarkingRule = Field(default_factory=PartialMarkingRule)
    sectional_time_limit_minutes: int | None = Field(None, ge=1, le=240)

    @model_validator(mode="after")
    def validate_counts(self) -> "ExamSectionSpec":
        if self.compulsory_questions + self.optional_questions != self.total_questions:
            raise ValueError(
                f"Section '{self.section_id}': compulsory ({self.compulsory_questions}) + "
                f"optional ({self.optional_questions}) must equal total_questions ({self.total_questions})."
            )
        return self


class ExamPatternCreatePayload(BaseModel):
    examination_code: str = Field(..., min_length=2, max_length=48)
    exam_year: int = Field(..., ge=2024, le=2032)
    config_version: str = Field("v1.0", min_length=1, max_length=32)
    duration_minutes: int = Field(..., ge=10, le=480)
    maximum_marks: float = Field(..., gt=0, le=2000)
    negative_marking_summary: str = Field(..., min_length=2, max_length=255)
    partial_marking_enabled: bool = False
    sectional_timing_enabled: bool = False
    optional_questions_enabled: bool = False
    supported_languages: list[str] = Field(default_factory=lambda: ["en"])
    instructions: list[str] = Field(default_factory=list)
    sections: list[ExamSectionSpec] = Field(..., min_length=1)
    official_source_urls: list[str] = Field(default_factory=list)
    notes: str | None = None

    @model_validator(mode="after")
    def validate_pattern_invariants(self) -> "ExamPatternCreatePayload":
        computed_compulsory = sum(s.compulsory_questions for s in self.sections)
        if computed_compulsory <= 0:
            raise ValueError("Pattern must contain at least one compulsory question.")
        computed_max = round(sum(s.compulsory_questions * s.marks_per_question for s in self.sections), 2)
        if abs(computed_max - round(self.maximum_marks, 2)) > 0.05:
            raise ValueError(
                f"Section marks sum ({computed_max}) does not match maximum_marks ({self.maximum_marks})."
            )
        if self.sectional_timing_enabled:
            missing = [s.section_id for s in self.sections if s.sectional_time_limit_minutes is None]
            if missing:
                raise ValueError(f"Sectional timing enabled, but missing limits on: {', '.join(missing)}")
            total_sec_time = sum(s.sectional_time_limit_minutes or 0 for s in self.sections)
            if total_sec_time > self.duration_minutes:
                raise ValueError(
                    f"Sum of sectional limits ({total_sec_time}m) exceeds duration_minutes ({self.duration_minutes}m)."
                )
        return self


class ExamPatternVerifyPayload(BaseModel):
    verification_status: VERIFICATION_STATUS_ENUM
    official_source_urls: list[str] | None = None
    notes: str | None = None


class SubjectSummaryOut(BaseModel):
    id: int
    code: str
    name: str
    blueprint_subject_id: str | None = None
    chapter_count: int = 0


class ExamPatternOut(BaseModel):
    id: int
    examination_code: str
    exam_year: int
    config_version: str
    verification_status: str
    official_pattern_ready: bool
    duration_minutes: int
    total_questions: int
    maximum_marks: float
    negative_marking_summary: str
    partial_marking_enabled: bool
    sectional_timing_enabled: bool
    optional_questions_enabled: bool
    supported_languages: list[str]
    instructions: list[str]
    sections: list[dict[str, Any]]
    question_types: list[str]
    official_source_urls: list[str]
    verified_by: str | None = None
    verified_at: datetime | None = None
    notes: str | None = None


class StudioExamSummaryOut(BaseModel):
    code: str
    name: str
    short_name: str
    conducting_body: str
    description: str
    is_active: bool
    subjects: list[SubjectSummaryOut]
    active_pattern: ExamPatternOut | None = None
    official_pattern_ready: bool
