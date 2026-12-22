"""Thread-safe exam blueprint and .joblib LightGBM bundle registry."""

from __future__ import annotations

import json
import threading
from copy import deepcopy
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from ml_pipeline.config_loader import (
    ExamBlueprintConfig,
    load_exam_config,
    validate_against_json_schema,
)

from backend.app.config import BUNDLED_MODELS_DIR, CONFIGS_DIR, MODELS_DIR, SCHEMA_PATH
from backend.app.rank_examples import fingerprint
from backend.app.schemas import ExamDetailResponse, ExamSummary, PredictRequest


class ExamNotFoundError(Exception):
    pass


class ExamAlreadyExistsError(Exception):
    pass


class ModelNotTrainedError(Exception):
    pass


@dataclass
class CachedModel:
    mtime_ns: int
    bundle: dict[str, Any]


@dataclass
class CachedConfig:
    mtime_ns: int
    config: ExamBlueprintConfig


class ExamRegistry:
    """Manages exam JSON blueprints and serialized .joblib quantile rank models."""

    def __init__(
        self,
        configs_dir: Path = CONFIGS_DIR,
        models_dir: Path = MODELS_DIR,
        schema_path: Path = SCHEMA_PATH,
    ) -> None:
        self.configs_dir = configs_dir
        self.models_dir = models_dir
        self.schema_path = schema_path
        self._lock = threading.RLock()
        self._configs: dict[str, CachedConfig] = {}
        self._models: dict[str, CachedModel] = {}
        self._model_mtimes: dict[str, int] = {}
        examples = BUNDLED_MODELS_DIR / "examples.json"
        self._examples = json.loads(examples.read_text(encoding="utf-8")) if examples.is_file() else {}
        self._example_metadata: dict[str, dict[str, Any]] = {}

    def refresh(self) -> None:
        """Reload modified configs and track .joblib availability without eager model unpickling."""
        with self._lock:
            self.configs_dir.mkdir(parents=True, exist_ok=True)
            self.models_dir.mkdir(parents=True, exist_ok=True)

            active_ids: set[str] = set()
            for cfg_path in sorted(self.configs_dir.glob("*.json")):
                if cfg_path.name == "schema.json":
                    continue
                exam_id = cfg_path.stem
                active_ids.add(exam_id)
                mtime = cfg_path.stat().st_mtime_ns
                cached = self._configs.get(exam_id)
                if cached is None or cached.mtime_ns != mtime:
                    self._example_metadata.pop(exam_id, None)
                    cfg = load_exam_config(cfg_path)
                    self._configs[exam_id] = CachedConfig(mtime_ns=mtime, config=cfg)

            for stale_id in list(self._configs.keys()):
                if stale_id not in active_ids:
                    self._configs.pop(stale_id, None)

            for exam_id in active_ids:
                model_path = self.models_dir / f"{exam_id}.joblib"
                if model_path.exists():
                    mtime = model_path.stat().st_mtime_ns
                    if self._model_mtimes.get(exam_id) != mtime:
                        self._example_metadata.pop(exam_id, None)
                    self._model_mtimes[exam_id] = mtime
                    cached_m = self._models.get(exam_id)
                    if cached_m is not None and cached_m.mtime_ns != mtime:
                        # Drop stale in-memory bundle; next predict() will lazily reload
                        self._models.pop(exam_id, None)
                else:
                    self._example_metadata.pop(exam_id, None)
                    self._model_mtimes.pop(exam_id, None)
                    self._models.pop(exam_id, None)

    def _get_or_load_bundle(self, exam_id: str) -> dict[str, Any] | None:
        model_path = self.models_dir / f"{exam_id}.joblib"
        if not model_path.exists():
            self._model_mtimes.pop(exam_id, None)
            self._models.pop(exam_id, None)
            return None
        mtime = model_path.stat().st_mtime_ns
        self._model_mtimes[exam_id] = mtime
        cached_m = self._models.get(exam_id)
        if cached_m is not None and cached_m.mtime_ns == mtime:
            return cached_m.bundle
        from ml_pipeline.predictor import load_model_bundle

        bundle = load_model_bundle(model_path)
        self._models[exam_id] = CachedModel(mtime_ns=mtime, bundle=bundle)
        return bundle

    def list_exams(self, include_inactive: bool = False) -> list[ExamSummary]:
        with self._lock:
            self.refresh()
            summaries: list[ExamSummary] = []
            for exam_id in sorted(self._configs.keys()):
                cfg = self._configs[exam_id].config
                if not include_inactive and not cfg.is_active:
                    continue
                cached_model = self._models.get(exam_id)
                bundle = cached_model.bundle if cached_model else self._example_metadata.get(exam_id)
                model_ready = exam_id in self._model_mtimes
                summaries.append(
                    ExamSummary(
                        exam_id=cfg.exam_id,
                        display_name=cfg.display_name,
                        short_name=cfg.short_name,
                        conducting_body=cfg.conducting_body,
                        academic_year=cfg.academic_year,
                        total_candidates=cfg.total_candidates,
                        description=cfg.description,
                        theme_accent=cfg.theme_accent,
                        is_active=cfg.is_active,
                        scoring=cfg.scoring,
                        subject_count=len(cfg.subjects),
                        shift_count=len(cfg.shifts),
                        category_count=len(cfg.categories),
                        model_ready=model_ready,
                        trained_at=bundle.get("trained_at") if bundle else None,
                        metrics=bundle.get("metrics", {}) if bundle else {},
                    )
                )
            return summaries

    def get_exam(self, exam_id: str) -> ExamDetailResponse:
        with self._lock:
            self.refresh()
            cached = self._configs.get(exam_id)
            if cached is None:
                raise ExamNotFoundError(f"Exam blueprint '{exam_id}' not found.")
            cached_model = self._models.get(exam_id)
            bundle = cached_model.bundle if cached_model else self._example_metadata.get(exam_id)
            return ExamDetailResponse(
                blueprint=cached.config,
                model_ready=exam_id in self._model_mtimes,
                trained_at=bundle.get("trained_at") if bundle else None,
                metrics=bundle.get("metrics", {}) if bundle else {},
            )

    def create_exam(self, payload: dict[str, Any]) -> ExamDetailResponse:
        with self._lock:
            self.refresh()
            validate_against_json_schema(payload, self.schema_path)
            cfg = ExamBlueprintConfig.model_validate(payload)
            cfg_path = self.configs_dir / f"{cfg.exam_id}.json"
            if cfg_path.exists():
                raise ExamAlreadyExistsError(f"Exam '{cfg.exam_id}' already exists.")
            self._write_config_atomic(cfg_path, cfg)
            self.refresh()
            return self.get_exam(cfg.exam_id)

    def update_exam(self, exam_id: str, payload: dict[str, Any]) -> ExamDetailResponse:
        with self._lock:
            self.refresh()
            cfg_path = self.configs_dir / f"{exam_id}.json"
            if not cfg_path.exists():
                raise ExamNotFoundError(f"Exam blueprint '{exam_id}' not found.")
            validate_against_json_schema(payload, self.schema_path)
            cfg = ExamBlueprintConfig.model_validate(payload)
            if cfg.exam_id != exam_id:
                raise ValueError(f"Payload exam_id '{cfg.exam_id}' must match path '{exam_id}'.")
            self._write_config_atomic(cfg_path, cfg)
            self.refresh()
            return self.get_exam(exam_id)

    def delete_exam(self, exam_id: str) -> tuple[bool, bool]:
        with self._lock:
            self.refresh()
            cfg_path = self.configs_dir / f"{exam_id}.json"
            if not cfg_path.exists():
                raise ExamNotFoundError(f"Exam blueprint '{exam_id}' not found.")
            cfg_path.unlink()
            deleted_model = False
            model_path = self.models_dir / f"{exam_id}.joblib"
            if model_path.exists():
                model_path.unlink()
                deleted_model = True
            self._configs.pop(exam_id, None)
            self._models.pop(exam_id, None)
            return True, deleted_model

    def train_exam(self, exam_id: str) -> dict[str, Any]:
        with self._lock:
            self.refresh()
            cached = self._configs.get(exam_id)
            if cached is None:
                raise ExamNotFoundError(f"Exam blueprint '{exam_id}' not found.")
            from ml_pipeline.trainer import train_exam_model

            result = train_exam_model(cached.config, self.models_dir)
            self._models.pop(exam_id, None)
            self.refresh()
            bundle = self._get_or_load_bundle(exam_id)
            return {
                "exam_id": exam_id,
                "model_ready": bundle is not None,
                "artifact_path": result["artifact_path"],
                "trained_at": bundle.get("trained_at") if bundle else None,
                "metrics": result["metrics"],
            }

    def predict(self, exam_id: str, request: PredictRequest) -> dict[str, Any]:
        with self._lock:
            self.refresh()
            cached_cfg = self._configs.get(exam_id)
            if cached_cfg is None:
                raise ExamNotFoundError(f"Exam blueprint '{exam_id}' not found.")
            example = self._examples.get(exam_id)
            if (
                example and exam_id in self._model_mtimes
                and example["input"] == request.model_dump()
                and example["config"] == fingerprint(self.configs_dir / f"{exam_id}.json")
                and example["model"] == fingerprint(self.models_dir / f"{exam_id}.joblib")
            ):
                self._example_metadata[exam_id] = example["result"]["model_metadata"]
                return deepcopy(example["result"])
            bundle = self._get_or_load_bundle(exam_id)
            if bundle is None:
                raise ModelNotTrainedError(
                    f"Model artifact models/{exam_id}.joblib is not trained yet. "
                    f"Train via POST /api/admin/exams/{exam_id}/train or `python -m ml_pipeline.train_all --exam {exam_id}`."
                )
            from ml_pipeline.predictor import predict_from_bundle

            return predict_from_bundle(
                bundle=bundle,
                cfg=cached_cfg.config,
                subject_scores=request.subject_scores,
                shift_id=request.shift_id,
                category_id=request.category_id,
            )

    @staticmethod
    def _write_config_atomic(target: Path, cfg: ExamBlueprintConfig) -> None:
        tmp = target.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(cfg.model_dump(mode="json"), indent=2) + "\n", encoding="utf-8")
        tmp.replace(target)
