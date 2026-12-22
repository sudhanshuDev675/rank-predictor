"""Application path resolution and runtime settings."""

from __future__ import annotations

import os
import shutil
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

BUNDLED_CONFIGS_DIR = ROOT_DIR / "configs"
BUNDLED_MODELS_DIR = ROOT_DIR / "models"
BUNDLED_DATA_DIR = ROOT_DIR / "data"


def _resolve_runtime_dirs() -> tuple[Path, Path, Path]:
    if os.environ.get("VERCEL") and "RANK_PREDICTOR_CONFIGS_DIR" not in os.environ:
        tmp_root = Path(os.environ.get("TMPDIR", "/tmp")) / "rank-predictor"
        tmp_configs = tmp_root / "configs"
        tmp_models = tmp_root / "models"
        tmp_data = tmp_root / "data"
        tmp_configs.mkdir(parents=True, exist_ok=True)
        tmp_models.mkdir(parents=True, exist_ok=True)
        tmp_data.mkdir(parents=True, exist_ok=True)
        for src in BUNDLED_CONFIGS_DIR.glob("*.json"):
            dst = tmp_configs / src.name
            if not dst.exists():
                shutil.copy2(src, dst)
        for src in BUNDLED_MODELS_DIR.glob("*.joblib"):
            dst = tmp_models / src.name
            if not dst.exists():
                shutil.copy2(src, dst)
        if BUNDLED_DATA_DIR.exists():
            for src in BUNDLED_DATA_DIR.glob("*.db"):
                if src.name == "college_predictor.db":
                    # college_db opens the packaged snapshot read-only until an admin writes.
                    continue
                dst = tmp_data / src.name
                if not dst.exists():
                    shutil.copy2(src, dst)
        return tmp_configs, tmp_models, tmp_data

    return (
        Path(os.environ.get("RANK_PREDICTOR_CONFIGS_DIR", BUNDLED_CONFIGS_DIR)),
        Path(os.environ.get("RANK_PREDICTOR_MODELS_DIR", BUNDLED_MODELS_DIR)),
        Path(os.environ.get("RANK_PREDICTOR_DATA_DIR", BUNDLED_DATA_DIR)),
    )


CONFIGS_DIR, MODELS_DIR, DATA_DIR = _resolve_runtime_dirs()
SCHEMA_PATH = CONFIGS_DIR / "schema.json"
COLLEGE_DB_PATH = Path(os.environ.get("RANK_PREDICTOR_DB_PATH", DATA_DIR / "college_predictor.db"))

ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.environ.get(
        "RANK_PREDICTOR_CORS_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000",
    ).split(",")
    if origin.strip()
]
for _vercel_host in (
    os.environ.get("VERCEL_URL"),
    os.environ.get("VERCEL_BRANCH_URL"),
    os.environ.get("VERCEL_PROJECT_PRODUCTION_URL"),
):
    if _vercel_host:
        ALLOWED_ORIGINS.append(f"https://{_vercel_host}")
