"""CLI entry point to train one or all exam models from configs/*.json."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from ml_pipeline.config_loader import CONFIGS_DIR, MODELS_DIR, load_all_exam_configs, load_exam_config
from ml_pipeline.trainer import train_exam_model


def main() -> int:
    parser = argparse.ArgumentParser(description="Train LightGBM quantile rank predictors.")
    parser.add_argument(
        "--exam",
        type=str,
        default=None,
        help="Optional single exam_id to train (defaults to all configs/*.json).",
    )
    args = parser.parse_args()

    if args.exam:
        cfg_path = CONFIGS_DIR / f"{args.exam}.json"
        if not cfg_path.exists():
            raise FileNotFoundError(f"Exam config not found: {cfg_path}")
        configs = {args.exam: load_exam_config(cfg_path)}
    else:
        configs = load_all_exam_configs(CONFIGS_DIR)

    results = []
    for exam_id, cfg in configs.items():
        print(f"Training quantile rank bundle for '{exam_id}' ({cfg.display_name})...")
        result = train_exam_model(cfg, MODELS_DIR)
        results.append(result)
        print(f"  -> Saved {result['artifact_path']}")
        print(f"  -> Metrics: {json.dumps(result['metrics'])}")

    print(f"Completed training for {len(results)} exam(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
