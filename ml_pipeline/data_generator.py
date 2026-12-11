"""Config-driven synthetic dataset generator with monotone anchor calibration."""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd

from ml_pipeline.config_loader import ExamBlueprintConfig


@dataclass
class MonotoneCurve:
    """Fritsch-Carlson monotone piecewise cubic Hermite interpolator (pure NumPy)."""

    x: np.ndarray
    y: np.ndarray
    d: np.ndarray

    @classmethod
    def fit(cls, x: np.ndarray, y: np.ndarray) -> "MonotoneCurve":
        x = np.asarray(x, dtype=np.float64)
        y = np.asarray(y, dtype=np.float64)
        n = len(x)
        h = np.diff(x)
        delta = np.diff(y) / np.maximum(h, 1e-12)

        d = np.zeros(n, dtype=np.float64)
        for i in range(1, n - 1):
            if delta[i - 1] * delta[i] > 0:
                w1 = 2 * h[i] + h[i - 1]
                w2 = h[i] + 2 * h[i - 1]
                d[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i])
            else:
                d[i] = 0.0

        d[0] = ((2 * h[0] + h[1]) * delta[0] - h[0] * delta[1]) / max(h[0] + h[1], 1e-12)
        if d[0] * delta[0] <= 0:
            d[0] = 0.0
        elif abs(d[0]) > 3 * abs(delta[0]):
            d[0] = 3 * delta[0]

        d[-1] = ((2 * h[-1] + h[-2]) * delta[-1] - h[-1] * delta[-2]) / max(h[-1] + h[-2], 1e-12)
        if d[-1] * delta[-1] <= 0:
            d[-1] = 0.0
        elif abs(d[-1]) > 3 * abs(delta[-1]):
            d[-1] = 3 * delta[-1]

        return cls(x=x, y=y, d=d)

    def evaluate(self, xi: np.ndarray | float) -> np.ndarray:
        arr = np.atleast_1d(np.asarray(xi, dtype=np.float64))
        clipped = np.clip(arr, self.x[0], self.x[-1])
        idx = np.searchsorted(self.x, clipped, side="right") - 1
        idx = np.clip(idx, 0, len(self.x) - 2)

        h = self.x[idx + 1] - self.x[idx]
        t = (clipped - self.x[idx]) / np.maximum(h, 1e-12)
        t2 = t * t
        t3 = t2 * t

        h00 = 2 * t3 - 3 * t2 + 1
        h10 = t3 - 2 * t2 + t
        h01 = -2 * t3 + 3 * t2
        h11 = t3 - t2

        result = (
            h00 * self.y[idx]
            + h10 * h * self.d[idx]
            + h01 * self.y[idx + 1]
            + h11 * h * self.d[idx + 1]
        )
        return result


def build_anchor_curves(cfg: ExamBlueprintConfig) -> tuple[MonotoneCurve, MonotoneCurve]:
    """Construct smooth monotone percentile <-> baseline_marks curves from exam anchors."""
    dp = cfg.distribution_profile
    min_m = float(cfg.scoring.min_possible_marks)
    max_m = float(cfg.scoring.total_max_marks)

    # Low-tail anchor midway between min and median so negative-mark tail behaves smoothly
    if dp.median_marks <= min_m:
        low_10_marks = min_m
    else:
        raw_low = max(
            min_m + 0.05 * (dp.median_marks - min_m),
            dp.median_marks - 0.85 * (dp.top_10_percent_marks - dp.median_marks),
        )
        if dp.score_curve == "bimodal_competitive":
            raw_low = max(min_m + 0.05 * (dp.median_marks - min_m), dp.median_marks - 0.55 * (dp.top_10_percent_marks - dp.median_marks))
        low_10_marks = min(raw_low, dp.median_marks - max(0.25, 0.1 * (dp.median_marks - min_m)))
        low_10_marks = max(low_10_marks, min_m + 0.02 * (dp.median_marks - min_m))

    # Strictly increasing score anchors and logit-transformed percentile grid
    # Working in log10(1 - p) in the upper tail keeps top-rank resolution sharp.
    percentiles = np.array([0.0001, 0.10, 0.50, 0.90, 0.99, 0.999, 0.999995], dtype=np.float64)
    marks = np.array(
        [
            min_m,
            low_10_marks,
            float(dp.median_marks),
            float(dp.top_10_percent_marks),
            float(dp.top_1_percent_marks),
            float(dp.top_0_1_percent_marks),
            max_m,
        ],
        dtype=np.float64,
    )

    # Guarantee strictly increasing marks sequence for curve invertibility
    for i in range(1, len(marks)):
        if marks[i] <= marks[i - 1]:
            marks[i] = marks[i - 1] + 0.25

    u_grid = -np.log10(1.0 - percentiles)  # maps 0 -> 0.0, 0.9 -> 1.0, 0.99 -> 2.0, 0.999 -> 3.0, 0.999995 -> 5.3
    u_to_marks = MonotoneCurve.fit(u_grid, marks)
    marks_to_u = MonotoneCurve.fit(marks, u_grid)
    return u_to_marks, marks_to_u


def generate_synthetic_exam_data(cfg: ExamBlueprintConfig) -> pd.DataFrame:
    """Generate stratified multi-shift, multi-subject, multi-category exam records."""
    rng = np.random.default_rng(cfg.training_config.random_seed)
    n_samples = cfg.training_config.synthetic_samples
    u_to_marks, marks_to_u = build_anchor_curves(cfg)

    # Stratified latent ability: 55% uniform population + 45% log-tail (ranks 1..10%)
    n_uniform = int(n_samples * 0.55)
    n_tail = n_samples - n_uniform
    p_uniform = rng.uniform(0.002, 0.9995, size=n_uniform)
    u_tail = rng.uniform(0.9, 5.2, size=n_tail)
    p_tail = 1.0 - np.power(10.0, -u_tail)
    latent_p = np.concatenate([p_uniform, p_tail])
    rng.shuffle(latent_p)

    latent_u = -np.log10(np.clip(1.0 - latent_p, 1e-6, 1.0))
    baseline_marks = u_to_marks.evaluate(latent_u)

    # Assign shifts according to candidate_share
    shift_probs = np.array([s.candidate_share for s in cfg.shifts], dtype=np.float64)
    shift_probs /= shift_probs.sum()
    shift_indices = rng.choice(len(cfg.shifts), size=n_samples, p=shift_probs)

    # Assign categories according to population_share
    cat_probs = np.array([c.population_share for c in cfg.categories], dtype=np.float64)
    cat_probs /= cat_probs.sum()
    cat_indices = rng.choice(len(cfg.categories), size=n_samples, p=cat_probs)

    dp = cfg.distribution_profile
    min_m = float(cfg.scoring.min_possible_marks)
    max_m = float(cfg.scoring.total_max_marks)
    span = max_m - min_m

    # Compute raw shift marks from baseline ability
    shift_offsets = np.array([cfg.shifts[idx].mean_shift_offset for idx in shift_indices], dtype=np.float64)
    shift_scales = np.array([cfg.shifts[idx].std_scale for idx in shift_indices], dtype=np.float64)
    shift_diffs = np.array([cfg.shifts[idx].difficulty_index for idx in shift_indices], dtype=np.float64)

    # Near ceiling/floor, shift offsets taper smoothly so toppers still approach max_marks
    taper = 1.0 - 0.65 * np.power(np.clip((baseline_marks - dp.median_marks) / max(max_m - dp.median_marks, 1.0), 0.0, 1.0), 2.0)
    raw_total_target = (
        baseline_marks
        + shift_offsets * taper
        + (baseline_marks - dp.median_marks) * (shift_scales - 1.0) * 0.35
    )

    # Decompose into subjects with realistic subject correlation and sensitivity
    subject_cols: dict[str, np.ndarray] = {}
    raw_sum = np.zeros(n_samples, dtype=np.float64)
    total_sens_weight = sum(s.weight * s.difficulty_sensitivity for s in cfg.subjects)

    for subj in cfg.subjects:
        # Expected share of total marks for this subject
        subj_span = subj.max_marks - subj.min_marks
        norm_progress = np.clip((raw_total_target - min_m) / max(span, 1e-6), 0.0, 1.0)
        # Apply slight subject sensitivity warp under harder/easier shifts
        sens_factor = (subj.difficulty_sensitivity * subj.weight) / max(total_sens_weight, 1e-6)
        subj_mean = subj.min_marks + norm_progress * subj_span - shift_diffs * sens_factor * 6.0 * (1.0 - np.abs(2 * norm_progress - 1))
        subj_noise = rng.normal(0.0, subj_span * 0.055 * (1.0 - 0.55 * norm_progress), size=n_samples)
        subj_val = np.clip(subj_mean + subj_noise, subj.min_marks, subj.max_marks)
        # Discretize close to exam step resolution when integer marks apply
        subject_cols[f"subj_{subj.id}"] = np.round(subj_val, 2)
        raw_sum += subject_cols[f"subj_{subj.id}"]

    raw_total = np.clip(raw_sum, min_m, max_m)

    # Tie-breaker bonus (tiny marks equivalent favoring higher-priority subjects)
    tie_bonus = np.zeros(n_samples, dtype=np.float64)
    max_prio = max(s.tie_breaker_priority for s in cfg.subjects)
    for subj in cfg.subjects:
        prio_weight = (max_prio - subj.tie_breaker_priority + 1) / max(max_prio, 1)
        tie_bonus += ((subject_cols[f"subj_{subj.id}"] - subj.min_marks) / (subj.max_marks - subj.min_marks)) * prio_weight * 0.35

    # Reconstruct effective baseline marks + rank calibration uncertainty
    eff_baseline = (
        (raw_total - shift_offsets * taper + dp.median_marks * (shift_scales - 1.0) * 0.35)
        / np.maximum(1.0 + (shift_scales - 1.0) * 0.35, 0.5)
    )
    uncertainty_scale = dp.noise_std_marks * (0.75 + 0.35 * np.abs(shift_diffs))
    # Uncertainty narrows cleanly at the very top of the mark scale
    top_damping = 1.0 - 0.55 * np.clip((eff_baseline - dp.top_10_percent_marks) / max(max_m - dp.top_10_percent_marks, 1.0), 0.0, 1.0)
    noisy_baseline = np.clip(
        eff_baseline + tie_bonus + rng.normal(0.0, uncertainty_scale * top_damping, size=n_samples),
        min_m,
        max_m,
    )

    observed_u = marks_to_u.evaluate(noisy_baseline)
    observed_p = np.clip(1.0 - np.power(10.0, -observed_u), 1e-6, 0.999999)
    air_rank = np.clip(
        np.rint((1.0 - observed_p) * cfg.total_candidates),
        1,
        cfg.total_candidates,
    ).astype(np.int64)

    records: dict[str, np.ndarray] = {
        "shift_id": np.array([cfg.shifts[idx].id for idx in shift_indices]),
        "shift_difficulty_index": shift_diffs,
        "category_id": np.array([cfg.categories[idx].id for idx in cat_indices]),
        "raw_total_marks": np.round(raw_total, 2),
        "baseline_equivalent_marks": np.round(eff_baseline, 2),
        "percentile": np.round(observed_p * 100.0, 6),
        "air_rank": air_rank,
        "log1p_air_rank": np.log1p(air_rank),
    }
    records.update(subject_cols)
    return pd.DataFrame(records)
