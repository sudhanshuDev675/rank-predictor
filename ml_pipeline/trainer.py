"""Config-driven LightGBM quantile regression trainer and joblib bundler."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from lightgbm import LGBMRegressor
from sklearn.metrics import mean_absolute_error, mean_pinball_loss
from sklearn.model_selection import train_test_split

from ml_pipeline.config_loader import MODELS_DIR, ExamBlueprintConfig
from ml_pipeline.data_generator import generate_synthetic_exam_data
from ml_pipeline.shift_normalizer import ShiftNormalizer


def train_exam_model(cfg: ExamBlueprintConfig, models_dir: Path = MODELS_DIR) -> dict[str, Any]:
    """Generate synthetic data, fit shift normalizer + 3 quantile LightGBM models, and save .joblib."""
    models_dir.mkdir(parents=True, exist_ok=True)
    df = generate_synthetic_exam_data(cfg)

    # Stratify split by score decile to preserve tail representation in validation
    deciles = np.clip((df["percentile"].to_numpy() // 10).astype(int), 0, 9)
    train_df, val_df = train_test_split(
        df,
        test_size=0.15,
        random_state=cfg.training_config.random_seed,
        stratify=deciles,
    )

    normalizer = ShiftNormalizer.fit(train_df, cfg)
    x_train, feature_names = normalizer.build_feature_matrix(train_df)
    y_train = train_df["log1p_air_rank"].to_numpy(dtype=np.float64)

    x_val, _ = normalizer.build_feature_matrix(val_df)
    y_val = val_df["log1p_air_rank"].to_numpy(dtype=np.float64)

    quantiles = cfg.training_config.quantiles
    params = cfg.training_config.lgbm_params

    quantile_models: dict[str, LGBMRegressor] = {}
    val_preds: dict[float, np.ndarray] = {}
    pinball_losses: dict[str, float] = {}

    for q in quantiles:
        model = LGBMRegressor(
            objective="quantile",
            alpha=float(q),
            n_estimators=params.n_estimators,
            learning_rate=params.learning_rate,
            num_leaves=params.num_leaves,
            max_depth=params.max_depth,
            min_child_samples=params.min_child_samples,
            subsample=0.9,
            colsample_bytree=0.9,
            random_state=cfg.training_config.random_seed,
            n_jobs=-1,
            verbose=-1,
        )
        model.fit(x_train, y_train)
        pred_val = model.predict(x_val)
        quantile_models[f"{q:.2f}"] = model
        val_preds[q] = pred_val
        pinball_losses[f"pinball_q{int(round(q * 100))}"] = round(
            float(mean_pinball_loss(y_val, pred_val, alpha=float(q))), 5
        )

    # Rearrange validation quantile predictions to enforce non-crossing for metrics
    q_low, q_mid, q_high = quantiles[0], quantiles[1], quantiles[2]
    stacked_val = np.sort(np.column_stack([val_preds[q_low], val_preds[q_mid], val_preds[q_high]]), axis=1)
    log_mae = float(mean_absolute_error(y_val, stacked_val[:, 1]))
    coverage_80 = float(np.mean((y_val >= stacked_val[:, 0]) & (y_val <= stacked_val[:, 2])))

    true_rank_val = np.expm1(y_val)
    pred_rank_val = np.clip(np.expm1(stacked_val[:, 1]), 1, cfg.total_candidates)
    median_rel_error = float(np.median(np.abs(pred_rank_val - true_rank_val) / np.maximum(true_rank_val, 1.0)))

    metrics = {
        **pinball_losses,
        "val_log1p_mae": round(log_mae, 5),
        "val_median_rel_error": round(median_rel_error, 4),
        "val_interval_coverage": round(coverage_80, 4),
        "train_samples": int(len(train_df)),
        "val_samples": int(len(val_df)),
    }

    artifact_path = models_dir / f"{cfg.exam_id}.joblib"
    bundle = {
        "schema_version": "1.0.0",
        "exam_id": cfg.exam_id,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "config_snapshot": cfg.model_dump(mode="json"),
        "feature_names": feature_names,
        "quantiles": quantiles,
        "shift_normalizer": normalizer,
        "models": quantile_models,
        "metrics": metrics,
    }
    joblib.dump(bundle, artifact_path, compress=3)

    return {
        "exam_id": cfg.exam_id,
        "artifact_path": str(artifact_path),
        "metrics": metrics,
    }
