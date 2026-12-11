"""Application path resolution and runtime settings."""

from __future__ import annotations

import os
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

CONFIGS_DIR = Path(os.environ.get("RANK_PREDICTOR_CONFIGS_DIR", ROOT_DIR / "configs"))
MODELS_DIR = Path(os.environ.get("RANK_PREDICTOR_MODELS_DIR", ROOT_DIR / "models"))
SCHEMA_PATH = CONFIGS_DIR / "schema.json"

ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.environ.get(
        "RANK_PREDICTOR_CORS_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000",
    ).split(",")
    if origin.strip()
]
