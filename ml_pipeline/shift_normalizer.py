"""Equipercentile and z-score shift difficulty normalizer."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd

from ml_pipeline.config_loader import ExamBlueprintConfig


@dataclass
class ShiftTable:
    shift_id: str
    difficulty_index: float
    mean_marks: float
    std_marks: float
    quantile_grid: np.ndarray
    shift_scores: np.ndarray


class ShiftNormalizer:
    """Fits per-shift empirical score distributions and normalizes scores to a common baseline."""

    def __init__(
        self,
        shift_tables: dict[str, ShiftTable],
        baseline_scores: np.ndarray,
        quantile_grid: np.ndarray,
        subject_ids: list[str],
        subject_bounds: dict[str, tuple[float, float]],
        tie_priorities: dict[str, int],
        total_min_marks: float,
        total_max_marks: float,
    ) -> None:
        self.shift_tables = shift_tables
        self.baseline_scores = baseline_scores
        self.quantile_grid = quantile_grid
        self.subject_ids = subject_ids
        self.subject_bounds = subject_bounds
        self.tie_priorities = tie_priorities
        self.total_min_marks = total_min_marks
        self.total_max_marks = total_max_marks

    @classmethod
    def fit(cls, df: pd.DataFrame, cfg: ExamBlueprintConfig) -> "ShiftNormalizer":
        quantile_grid = np.linspace(0.001, 0.9995, 250)
        shift_tables: dict[str, ShiftTable] = {}

        for shift in cfg.shifts:
            mask = df["shift_id"] == shift.id
            scores = df.loc[mask, "raw_total_marks"].to_numpy(dtype=np.float64)
            if len(scores) < 20:
                scores = df["raw_total_marks"].to_numpy(dtype=np.float64)
            q_scores = np.quantile(scores, quantile_grid)
            # Ensure strictly non-decreasing interpolation grid
            q_scores = np.maximum.accumulate(q_scores)
            shift_tables[shift.id] = ShiftTable(
                shift_id=shift.id,
                difficulty_index=float(shift.difficulty_index),
                mean_marks=float(np.mean(scores)),
                std_marks=float(max(np.std(scores), 1.0)),
                quantile_grid=quantile_grid,
                shift_scores=q_scores,
            )

        # Baseline reference distribution across baseline_equivalent_marks
        baseline_scores = np.quantile(
            df["baseline_equivalent_marks"].to_numpy(dtype=np.float64),
            quantile_grid,
        )
        baseline_scores = np.maximum.accumulate(baseline_scores)

        return cls(
            shift_tables=shift_tables,
            baseline_scores=baseline_scores,
            quantile_grid=quantile_grid,
            subject_ids=[s.id for s in cfg.subjects],
            subject_bounds={s.id: (float(s.min_marks), float(s.max_marks)) for s in cfg.subjects},
            tie_priorities={s.id: int(s.tie_breaker_priority) for s in cfg.subjects},
            total_min_marks=float(cfg.scoring.min_possible_marks),
            total_max_marks=float(cfg.scoring.total_max_marks),
        )

    def _normalize_row(self, raw_total: float, shift_id: str) -> tuple[float, float, float, float]:
        table = self.shift_tables.get(shift_id)
        if table is None:
            # Fallback to nearest zero-difficulty shift if unknown
            table = min(self.shift_tables.values(), key=lambda t: abs(t.difficulty_index))

        shift_pct = float(np.interp(raw_total, table.shift_scores, table.quantile_grid))
        normalized_marks = float(np.interp(shift_pct, self.quantile_grid, self.baseline_scores))
        normalized_marks = float(np.clip(normalized_marks, self.total_min_marks, self.total_max_marks))
        z_score = (raw_total - table.mean_marks) / max(table.std_marks, 1.0)
        return normalized_marks, shift_pct * 100.0, z_score, table.difficulty_index

    def build_feature_matrix(self, df: pd.DataFrame) -> tuple[np.ndarray, list[str]]:
        """Transform DataFrame of raw scores and shift IDs into model feature matrix."""
        n = len(df)
        raw_totals = df["raw_total_marks"].to_numpy(dtype=np.float64)
        shift_ids = df["shift_id"].to_numpy()

        norm_marks = np.empty(n, dtype=np.float64)
        shift_pcts = np.empty(n, dtype=np.float64)
        z_scores = np.empty(n, dtype=np.float64)
        diff_indices = np.empty(n, dtype=np.float64)

        for sid, table in self.shift_tables.items():
            mask = shift_ids == sid
            if not np.any(mask):
                continue
            rt = raw_totals[mask]
            pct = np.interp(rt, table.shift_scores, table.quantile_grid)
            nm = np.clip(np.interp(pct, self.quantile_grid, self.baseline_scores), self.total_min_marks, self.total_max_marks)
            norm_marks[mask] = nm
            shift_pcts[mask] = pct * 100.0
            z_scores[mask] = (rt - table.mean_marks) / max(table.std_marks, 1.0)
            diff_indices[mask] = table.difficulty_index

        return self._assemble_features(
            raw_totals=raw_totals,
            norm_marks=norm_marks,
            shift_pcts=shift_pcts,
            z_scores=z_scores,
            diff_indices=diff_indices,
            subject_matrix={sid: df[f"subj_{sid}"].to_numpy(dtype=np.float64) for sid in self.subject_ids},
        )

    def transform_single(self, subject_scores: dict[str, float], shift_id: str) -> tuple[np.ndarray, dict[str, float]]:
        """Transform a single prediction payload into features and shift normalization summary."""
        raw_total = float(sum(subject_scores[sid] for sid in self.subject_ids))
        norm_marks, shift_pct, z_score, diff_idx = self._normalize_row(raw_total, shift_id)

        matrix, _ = self._assemble_features(
            raw_totals=np.array([raw_total], dtype=np.float64),
            norm_marks=np.array([norm_marks], dtype=np.float64),
            shift_pcts=np.array([shift_pct], dtype=np.float64),
            z_scores=np.array([z_score], dtype=np.float64),
            diff_indices=np.array([diff_idx], dtype=np.float64),
            subject_matrix={sid: np.array([float(subject_scores[sid])], dtype=np.float64) for sid in self.subject_ids},
        )

        summary = {
            "raw_total_marks": round(raw_total, 2),
            "normalized_marks": round(norm_marks, 2),
            "normalization_delta": round(norm_marks - raw_total, 2),
            "shift_percentile": round(shift_pct, 3),
            "shift_z_score": round(z_score, 3),
            "shift_difficulty_index": round(diff_idx, 3),
        }
        return matrix, summary

    def _assemble_features(
        self,
        raw_totals: np.ndarray,
        norm_marks: np.ndarray,
        shift_pcts: np.ndarray,
        z_scores: np.ndarray,
        diff_indices: np.ndarray,
        subject_matrix: dict[str, np.ndarray],
    ) -> tuple[np.ndarray, list[str]]:
        total_span = max(self.total_max_marks - self.total_min_marks, 1.0)
        norm_ratio = (norm_marks - self.total_min_marks) / total_span
        raw_ratio = (raw_totals - self.total_min_marks) / total_span

        subj_ratios: list[np.ndarray] = []
        max_prio = max(self.tie_priorities.values()) if self.tie_priorities else 1
        tie_score = np.zeros_like(raw_totals)

        for sid in self.subject_ids:
            s_min, s_max = self.subject_bounds[sid]
            r = (subject_matrix[sid] - s_min) / max(s_max - s_min, 1.0)
            subj_ratios.append(r)
            prio_w = (max_prio - self.tie_priorities[sid] + 1) / max(max_prio, 1)
            tie_score += r * prio_w

        subj_stack = np.vstack(subj_ratios)  # shape (num_subjects, n)
        subj_balance_std = np.std(subj_stack, axis=0)

        feature_columns = [
            norm_marks,
            raw_totals,
            norm_ratio,
            raw_ratio,
            shift_pcts,
            z_scores,
            diff_indices,
            norm_marks - raw_totals,
            subj_balance_std,
            tie_score,
            *subj_ratios,
        ]
        feature_names = [
            "normalized_marks",
            "raw_total_marks",
            "norm_ratio",
            "raw_ratio",
            "shift_percentile",
            "shift_z_score",
            "shift_difficulty_index",
            "normalization_delta",
            "subject_balance_std",
            "tie_breaker_score",
            *[f"subj_ratio_{sid}" for sid in self.subject_ids],
        ]
        return np.column_stack(feature_columns), feature_names
