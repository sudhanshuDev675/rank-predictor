"""Precompute only the public calculator's initial examples at image build time.

The input list is a performance hint. Custom scores and any config/model
changes always fall back to live inference. Never store visitor requests.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

from backend.app.config import BUNDLED_CONFIGS_DIR, BUNDLED_MODELS_DIR


def fingerprint(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def build_examples() -> None:
    from ml_pipeline.config_loader import load_exam_config
    from ml_pipeline.predictor import load_model_bundle, predict_from_bundle

    inputs = json.loads((Path(__file__).parents[1] / "example_inputs.json").read_text(encoding="utf-8"))
    results = {}
    for code, request in inputs.items():
        model = BUNDLED_MODELS_DIR / f"{code}.joblib"
        config = BUNDLED_CONFIGS_DIR / f"{code}.json"
        if not model.exists() or not config.exists():
            continue
        cfg = load_exam_config(config)
        try:
            result = predict_from_bundle(load_model_bundle(model), cfg, **request)
        except ValueError:
            # An admin may have changed the available subjects or shifts.
            continue
        results[code] = {
            "model": fingerprint(model),
            "config": fingerprint(config),
            "input": request,
            "result": result,
        }
    (BUNDLED_MODELS_DIR / "examples.json").write_text(json.dumps(results), encoding="utf-8")


if __name__ == "__main__":
    build_examples()
