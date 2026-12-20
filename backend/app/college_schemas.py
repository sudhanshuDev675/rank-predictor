"""Pydantic schemas for the College Predictor and Admin Dataset APIs."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator


ExamCollegeCode = Literal["jee_main", "jee_adv", "neet_ug"]


class CollegePredictRequest(BaseModel):
    examination_code: ExamCollegeCode
    crl_rank: int | None = Field(None, ge=1, le=5_000_000)
    category_rank: int | None = Field(None, ge=1, le=2_000_000)
    category: str = Field("OPEN", min_length=2, max_length=32)
    is_pwd: bool = False
    gender: Literal["Gender-Neutral", "Female-only"] = "Gender-Neutral"
    home_state: str | None = Field(None, max_length=64)
    authority: str | None = Field(None, max_length=32)
    quota: str | None = Field(None, max_length=32)
    preferred_branches: list[str] | None = Field(None, max_length=25)
    preferred_institute: str | None = Field(None, max_length=120)
    college_types: list[str] | None = Field(None, max_length=15)
    preferred_states: list[str] | None = Field(None, max_length=36)
    counselling_year: int | None = Field(None, ge=2020, le=2030)
    round_number: int | None = Field(None, ge=1, le=12)
    max_fee_inr: int | None = Field(None, ge=0, le=50_000_000)
    max_nirf_rank: int | None = Field(None, ge=1, le=1000)
    include_unlikely: bool = False
    include_open_seats: bool = True
    sort_by: Literal["likelihood", "closing_rank", "fees", "nirf"] = "likelihood"
    page: int = Field(1, ge=1, le=200)
    page_size: int = Field(40, ge=1, le=100)

    @model_validator(mode="after")
    def validate_ranks(self) -> "CollegePredictRequest":
        if self.crl_rank is None and self.category_rank is None:
            raise ValueError("Provide at least CRL / All-India Rank or Category Rank.")
        return self


class HistoricalYearCutoff(BaseModel):
    year: int
    opening_rank: int
    closing_rank: int
    authority_code: str | None = None
    round_number: int | None = None
    round_label: str | None = None


class CollegePredictionItem(BaseModel):
    ocr_id: int
    institution_id: int
    institute_code: str
    college_name: str
    college_type: str
    city: str
    state: str
    state_code: str | None = None
    programme_id: int
    course_or_branch: str
    branch_group: str
    degree: str
    user_applicable_rank: int
    applicable_rank_label: str
    rank_type: str
    opening_rank: int
    closing_rank: int
    allotted_count: int | None = None
    previous_year_cutoffs: list[HistoricalYearCutoff]
    counselling_authority: str
    counselling_authority_name: str
    quota: str
    quota_label: str
    category: str
    seat_pool: str
    counselling_round: int
    counselling_round_label: str
    counselling_year: int
    likelihood: Literal["Safe", "Moderate", "Ambitious", "Unlikely", "Insufficient Data"]
    explanation: str
    annual_tuition_fee_inr: int | None = None
    nirf_rank: int | None = None
    nirf_year: int | None = None
    nirf_category: str | None = None
    median_salary_inr: int | None = None
    placement_year: str | None = None
    official_website: str | None = None
    source_url: str
    last_updated_at: str


class CollegePredictResponse(BaseModel):
    examination_code: str
    examination_name: str
    counselling_year: int
    total_matches: int
    page: int
    page_size: int
    counts_by_likelihood: dict[str, int]
    notices: list[str]
    disclaimer: str
    results: list[CollegePredictionItem]


class CollegeCompareItem(BaseModel):
    institution_id: int = Field(..., ge=1)
    programme_id: int | None = Field(None, ge=1)


class CollegeCompareRequest(BaseModel):
    examination_code: ExamCollegeCode
    items: list[CollegeCompareItem] = Field(..., min_length=1, max_length=4)
    category: str = Field("OPEN", max_length=32)
    counselling_year: int | None = Field(None, ge=2020, le=2030)


class InstitutionUpdatePayload(BaseModel):
    name: str | None = Field(None, min_length=2, max_length=200)
    college_type: str | None = Field(None, min_length=2, max_length=40)
    city: str | None = Field(None, max_length=80)
    state: str | None = Field(None, max_length=80)
    official_website: str | None = Field(None, max_length=300)
    nirf_rank: int | None = Field(None, ge=1, le=2000)
    nirf_year: int | None = Field(None, ge=2018, le=2030)
    nirf_category: str | None = Field(None, max_length=40)


class FeeUpsertPayload(BaseModel):
    programme_group: str = Field("ALL", min_length=1, max_length=40)
    academic_year: int = Field(..., ge=2020, le=2030)
    annual_tuition_fee_inr: int | None = Field(None, ge=0, le=50_000_000)
    total_annual_fee_inr: int | None = Field(None, ge=0, le=50_000_000)
    fee_notes: str | None = Field(None, max_length=300)
    source_url: str = Field(..., min_length=4, max_length=500)


class DatasetVersionSummary(BaseModel):
    id: int
    version_tag: str
    examination_code: str
    authority_code: str
    counselling_year: int
    round_number: int | None = None
    status: str
    record_count: int
    source_name: str
    source_url: str
    publication_date: str | None = None
    last_updated_at: str
    published_at: str | None = None
    notes: str | None = None
    extra: dict[str, Any] | None = None
