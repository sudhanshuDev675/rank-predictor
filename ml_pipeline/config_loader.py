"""Canonical blueprint loader and invariant validator matching configs/schema.json."""

from __future__ import annotations

import json
import math
import sys
from functools import lru_cache
from pathlib import Path
from typing import Any, Literal

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

import jsonschema
from pydantic import BaseModel, Field, model_validator

CONFIGS_DIR = ROOT_DIR / "configs"
MODELS_DIR = ROOT_DIR / "models"
SCHEMA_PATH = CONFIGS_DIR / "schema.json"


class ScoringConfig(BaseModel):
    total_max_marks: float = Field(..., gt=0)
    min_possible_marks: float
    correct_marks: float = Field(..., gt=0)
    incorrect_marks: float = Field(..., le=0)
    rank_scale: Literal["AIR", "PERCENTILE_FIRST"]


class SubjectConfig(BaseModel):
    id: str = Field(..., pattern=r"^[a-z][a-z0-9_]{0,31}$")
    label: str = Field(..., min_length=1, max_length=48)
    max_marks: float = Field(..., gt=0)
    min_marks: float
    weight: float = Field(..., gt=0, le=1.0)
    difficulty_sensitivity: float = Field(..., ge=0.2, le=2.5)
    tie_breaker_priority: int = Field(..., ge=1, le=12)

    @model_validator(mode="after")
    def check_bounds(self) -> "SubjectConfig":
        if self.min_marks >= self.max_marks:
            raise ValueError(
                f"Subject '{self.id}': min_marks ({self.min_marks}) must be < max_marks ({self.max_marks})."
            )
        return self


class ShiftConfig(BaseModel):
    id: str = Field(..., pattern=r"^[a-z][a-z0-9_]{0,47}$")
    label: str = Field(..., min_length=1, max_length=64)
    difficulty_index: float = Field(..., ge=-2.0, le=2.0)
    mean_shift_offset: float
    std_scale: float = Field(..., ge=0.5, le=1.8)
    candidate_share: float = Field(..., gt=0, le=1.0)


class CategoryConfig(BaseModel):
    id: str = Field(..., pattern=r"^[A-Z][A-Z0-9_]{0,23}$")
    label: str = Field(..., min_length=1, max_length=48)
    population_share: float = Field(..., gt=0, le=1.0)
    cutoff_percentile: float = Field(..., ge=0.0, le=100.0)
    rank_ratio_multiplier: float = Field(..., gt=0, le=1.0)


class DistributionProfileConfig(BaseModel):
    score_curve: Literal["power_tail", "skewed_normal", "bimodal_competitive"]
    top_0_1_percent_marks: float
    top_1_percent_marks: float
    top_10_percent_marks: float
    median_marks: float
    noise_std_marks: float = Field(..., ge=0.5, le=30.0)


class LGBMParamsConfig(BaseModel):
    n_estimators: int = Field(260, ge=50, le=1000)
    learning_rate: float = Field(0.05, gt=0, le=0.3)
    num_leaves: int = Field(31, ge=7, le=127)
    max_depth: int = Field(7, ge=-1, le=16)
    min_child_samples: int = Field(30, ge=5, le=200)


class TrainingConfig(BaseModel):
    synthetic_samples: int = Field(35000, ge=2000, le=200000)
    quantiles: list[float] = Field(default_factory=lambda: [0.1, 0.5, 0.9], min_length=3, max_length=3)
    random_seed: int = Field(42, ge=0)
    lgbm_params: LGBMParamsConfig = Field(default_factory=LGBMParamsConfig)


class ExamBlueprintConfig(BaseModel):
    exam_id: str = Field(..., pattern=r"^[a-z][a-z0-9_]{1,48}$")
    display_name: str = Field(..., min_length=2, max_length=100)
    short_name: str = Field(..., min_length=2, max_length=32)
    conducting_body: str = Field(..., min_length=2, max_length=64)
    academic_year: int = Field(..., ge=2020, le=2035)
    total_candidates: int = Field(..., ge=1000, le=20000000)
    description: str = Field("", max_length=500)
    theme_accent: str = Field("#2563eb", pattern=r"^#[0-9a-fA-F]{6}$")
    is_active: bool = True
    scoring: ScoringConfig
    subjects: list[SubjectConfig] = Field(..., min_length=1, max_length=12)
    shifts: list[ShiftConfig] = Field(..., min_length=1, max_length=24)
    categories: list[CategoryConfig] = Field(..., min_length=1, max_length=12)
    distribution_profile: DistributionProfileConfig
    training_config: TrainingConfig

    @model_validator(mode="after")
    def validate_cross_field_invariants(self) -> "ExamBlueprintConfig":
        # Unique IDs
        _ensure_unique([s.id for s in self.subjects], "subject")
        _ensure_unique([s.id for s in self.shifts], "shift")
        _ensure_unique([c.id for c in self.categories], "category")

        # Mark bounds consistency
        sum_max = sum(s.max_marks for s in self.subjects)
        if not math.isclose(sum_max, self.scoring.total_max_marks, abs_tol=1e-4):
            raise ValueError(
                f"Sum of subject max_marks ({sum_max}) must equal scoring.total_max_marks "
                f"({self.scoring.total_max_marks})."
            )

        sum_min = sum(s.min_marks for s in self.subjects)
        if not math.isclose(sum_min, self.scoring.min_possible_marks, abs_tol=1e-4):
            raise ValueError(
                f"Sum of subject min_marks ({sum_min}) must equal scoring.min_possible_marks "
                f"({self.scoring.min_possible_marks})."
            )

        # Normalized shares
        sum_weights = sum(s.weight for s in self.subjects)
        if not math.isclose(sum_weights, 1.0, abs_tol=0.02):
            raise ValueError(f"Sum of subject weights ({sum_weights:.4f}) must be ~1.0 (tolerance 0.02).")

        sum_shift_shares = sum(s.candidate_share for s in self.shifts)
        if not math.isclose(sum_shift_shares, 1.0, abs_tol=0.02):
            raise ValueError(f"Sum of shift candidate_share ({sum_shift_shares:.4f}) must be ~1.0 (tolerance 0.02).")

        sum_cat_shares = sum(c.population_share for c in self.categories)
        if not math.isclose(sum_cat_shares, 1.0, abs_tol=0.02):
            raise ValueError(
                f"Sum of category population_share ({sum_cat_shares:.4f}) must be ~1.0 (tolerance 0.02)."
            )

        # Distribution anchors strictly ascending within scoring bounds
        dp = self.distribution_profile
        if not (
            self.scoring.min_possible_marks
            <= dp.median_marks
            < dp.top_10_percent_marks
            < dp.top_1_percent_marks
            < dp.top_0_1_percent_marks
            <= self.scoring.total_max_marks
        ):
            raise ValueError(
                "distribution_profile anchors must satisfy: "
                "min_possible_marks <= median_marks < top_10_percent_marks < "
                "top_1_percent_marks < top_0_1_percent_marks <= total_max_marks."
            )

        # Quantiles validation
        q = self.training_config.quantiles
        if not (len(q) == 3 and 0.0 < q[0] < q[1] < q[2] < 1.0):
            raise ValueError(f"training_config.quantiles must be 3 strictly ascending floats in (0, 1), got {q}.")

        return self


def _ensure_unique(items: list[str], kind: str) -> None:
    seen: set[str] = set()
    for item in items:
        if item in seen:
            raise ValueError(f"Duplicate {kind} id '{item}'.")
        seen.add(item)


@lru_cache(maxsize=4)
def _schema_validator(schema_bytes: bytes):
    # All exam blueprints share a schema. Still validate every blueprint, and
    # compile a fresh validator whenever the underlying schema changes.
    schema = json.loads(schema_bytes)
    validator = jsonschema.validators.validator_for(schema)
    validator.check_schema(schema)
    return validator(schema)


def validate_against_json_schema(raw: dict[str, Any], schema_path: Path = SCHEMA_PATH) -> None:
    if schema_path.exists():
        validator = _schema_validator(schema_path.read_bytes())
        error = jsonschema.exceptions.best_match(validator.iter_errors(raw))
        if error is not None:
            raise error


def load_exam_config(path: Path) -> ExamBlueprintConfig:
    raw = json.loads(path.read_text(encoding="utf-8"))
    validate_against_json_schema(raw)
    cfg = ExamBlueprintConfig.model_validate(raw)
    if path.stem != cfg.exam_id:
        raise ValueError(f"Filename stem '{path.stem}' must match exam_id '{cfg.exam_id}'.")
    return cfg


def load_all_exam_configs(configs_dir: Path = CONFIGS_DIR) -> dict[str, ExamBlueprintConfig]:
    configs: dict[str, ExamBlueprintConfig] = {}
    for file_path in sorted(configs_dir.glob("*.json")):
        if file_path.name == "schema.json":
            continue
        cfg = load_exam_config(file_path)
        configs[cfg.exam_id] = cfg
    return configs


def main(argv: list[str] | None = None) -> int:
    args = argv if argv is not None else sys.argv[1:]
    if not args:
        configs = load_all_exam_configs()
        print(f"Validated {len(configs)} exam blueprint(s): {', '.join(configs.keys())}")
        return 0
    for target in args:
        path = Path(target)
        cfg = load_exam_config(path)
        print(f"[OK] {path.name}: {cfg.display_name} ({len(cfg.subjects)} subjects, {len(cfg.shifts)} shifts)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
