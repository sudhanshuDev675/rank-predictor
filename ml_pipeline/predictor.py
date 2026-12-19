"""Shared inference helper for trained .joblib LightGBM quantile rank bundles."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import joblib
import numpy as np

from ml_pipeline.config_loader import ExamBlueprintConfig


def load_model_bundle(path: Path) -> dict[str, Any]:
    return joblib.load(path)


def predict_from_bundle(
    bundle: dict[str, Any],
    cfg: ExamBlueprintConfig,
    subject_scores: dict[str, float],
    shift_id: str,
    category_id: str,
) -> dict[str, Any]:
    """Run quantile inference, enforce rank monotonicity, and compute category rank & insights."""
    expected_subjects = {s.id: s for s in cfg.subjects}
    if set(subject_scores.keys()) != set(expected_subjects.keys()):
        missing = sorted(set(expected_subjects.keys()) - set(subject_scores.keys()))
        extra = sorted(set(subject_scores.keys()) - set(expected_subjects.keys()))
        raise ValueError(f"Subject scores mismatch. Missing={missing}, Unexpected={extra}")

    for sid, score in subject_scores.items():
        spec = expected_subjects[sid]
        if score < spec.min_marks or score > spec.max_marks:
            raise ValueError(
                f"Score for '{spec.label}' ({score}) is outside [{spec.min_marks}, {spec.max_marks}]."
            )

    shifts_by_id = {s.id: s for s in cfg.shifts}
    if shift_id not in shifts_by_id:
        raise ValueError(f"Unknown shift_id '{shift_id}' for exam '{cfg.exam_id}'.")

    cats_by_id = {c.id: c for c in cfg.categories}
    if category_id not in cats_by_id:
        raise ValueError(f"Unknown category_id '{category_id}' for exam '{cfg.exam_id}'.")

    normalizer = bundle["shift_normalizer"]
    features, shift_summary = normalizer.transform_single(subject_scores, shift_id)

    models: dict[str, Any] = bundle["models"]
    quantiles: list[float] = bundle["quantiles"]
    raw_preds = [float(models[f"{q:.2f}"].predict(features)[0]) for q in quantiles]

    # Non-crossing rearrangement and domain clamping [1, total_candidates]
    sorted_logs = sorted(raw_preds)
    ranks = [
        int(np.clip(round(float(np.expm1(val))), 1, cfg.total_candidates))
        for val in sorted_logs
    ]
    optimistic_air, expected_air, conservative_air = ranks[0], ranks[1], ranks[2]

    # Boundary calibration: full / maximum marks must never anchor far below AIR 1
    raw_total = float(sum(subject_scores.values()))
    max_total = float(cfg.scoring.total_max_marks)
    boundary_applied = "baseline_quantile_model"
    tie_note: str | None = None
    tie_order = [s.label for s in sorted(cfg.subjects, key=lambda s: s.tie_breaker_priority)]

    if raw_total >= max_total - 1e-6:
        optimistic_air = 1
        expected_air = 1
        # Upper tie-band ceiling reflects possible multi-candidate full-score ties on high-volume exams
        max_tie_cap = max(2, int(round(cfg.total_candidates * 0.000015)))
        conservative_air = max(1, min(conservative_air, max_tie_cap))
        boundary_applied = "maximum_score_air1_anchor"
        tie_note = (
            f"Maximum achievable score ({raw_total:g}/{max_total:g}) places you in the AIR 1 tie band. "
            f"Actual rank among full scorers depends strictly on official tie-breaker order ({' > '.join(tie_order)})."
        )
    elif max_total > 0 and raw_total >= max_total * 0.992:
        # Smooth near-maximum monotonicity clamp against tree-leaf plateau variance
        optimistic_air = min(optimistic_air, max(1, int(round(cfg.total_candidates * 0.00001))))
        expected_air = max(optimistic_air, min(expected_air, max(2, int(round(cfg.total_candidates * 0.00004)))))
        conservative_air = max(expected_air, conservative_air)
        boundary_applied = "near_maximum_tail_smoothing"

    # Strict percentile <-> AIR consistency: rank 1 yields 100.0000% (1 - (rank - 1)/N)*100
    air_percentile = (1.0 - ((expected_air - 1) / max(cfg.total_candidates, 1))) * 100.0
    predicted_percentile = float(np.clip(air_percentile, 0.0001, 100.0))

    # Category rank estimation preserving category_rank <= air_rank and monotonicity
    category = cats_by_id[category_id]
    cat_max = max(1, int(round(cfg.total_candidates * category.population_share)))

    def _to_cat_rank(air: int) -> int:
        if category.rank_ratio_multiplier >= 0.999:
            return air
        # Near very top AIRs (1..50), category ratio tapers smoothly toward 1..air
        scaled = max(1, int(round(air * category.rank_ratio_multiplier)))
        return min(air, cat_max, scaled)

    cat_opt = _to_cat_rank(optimistic_air)
    cat_exp = max(cat_opt, _to_cat_rank(expected_air))
    cat_cons = max(cat_exp, _to_cat_rank(conservative_air))

    # Cutoff qualification assessment
    cutoff = category.cutoff_percentile
    if predicted_percentile >= cutoff + 1.5:
        cutoff_status = "Likely Qualified"
    elif predicted_percentile >= cutoff - 2.0:
        cutoff_status = "Borderline"
    else:
        cutoff_status = "Below Historical Cutoff"

    # Subject-level insights
    subject_breakdown = []
    for subj in cfg.subjects:
        raw_val = float(subject_scores[subj.id])
        pct_of_max = ((raw_val - subj.min_marks) / max(subj.max_marks - subj.min_marks, 1.0)) * 100.0
        raw_pct = (raw_val / subj.max_marks) * 100.0
        subject_breakdown.append(
            {
                "subject_id": subj.id,
                "label": subj.label,
                "marks": round(raw_val, 2),
                "max_marks": subj.max_marks,
                "min_marks": subj.min_marks,
                "percentage_of_max": round(raw_pct, 1),
                "normalized_strength": round(pct_of_max, 1),
                "tie_breaker_priority": subj.tie_breaker_priority,
            }
        )

    return {
        "exam_id": cfg.exam_id,
        "exam_name": cfg.display_name,
        "total_candidates": cfg.total_candidates,
        "rank_scale": cfg.scoring.rank_scale,
        "air_rank": {
            "optimistic": optimistic_air,
            "expected": expected_air,
            "conservative": conservative_air,
        },
        "category_rank": {
            "category_id": category.id,
            "category_label": category.label,
            "optimistic": cat_opt,
            "expected": cat_exp,
            "conservative": cat_cons,
            "cutoff_percentile": category.cutoff_percentile,
            "cutoff_status": cutoff_status,
        },
        "predicted_percentile": round(predicted_percentile, 4),
        "shift_analysis": {
            "shift_id": shift_id,
            "shift_label": shifts_by_id[shift_id].label,
            **shift_summary,
        },
        "subject_breakdown": subject_breakdown,
        "model_metadata": {
            "trained_at": bundle.get("trained_at"),
            "metrics": bundle.get("metrics", {}),
            "boundary_applied": boundary_applied,
            "tie_breaker_priority_order": tie_order,
            "tie_note": tie_note,
            "is_hypothetical_shift_scenario": True,
        },
    }
