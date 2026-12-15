"""FastAPI entry point for Rank Predictor API."""

from __future__ import annotations

from contextlib import asynccontextmanager
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from backend.app.config import ALLOWED_ORIGINS, CONFIGS_DIR, MODELS_DIR, SCHEMA_PATH
from backend.app.registry import ExamRegistry
from backend.app.routers import admin, exams, predict


@asynccontextmanager
async def lifespan(app: FastAPI):
    registry = ExamRegistry(
        configs_dir=CONFIGS_DIR,
        models_dir=MODELS_DIR,
        schema_path=SCHEMA_PATH,
    )
    registry.refresh()
    app.state.registry = registry
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title="Rank Predictor API",
        version="1.0.0",
        description="Config-driven competitive exam rank prediction and Admin Exam CRUD API.",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=ALLOWED_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    from backend.app.college_db import init_college_db
    from backend.app.routers import admin_datasets, colleges

    init_college_db()
    app.include_router(exams.router)
    app.include_router(predict.router)
    app.include_router(admin.router)
    app.include_router(colleges.router)
    app.include_router(admin_datasets.router)

    @app.get("/health", tags=["health"])
    def health(request: Request) -> dict[str, object]:
        summaries = request.app.state.registry.list_exams(include_inactive=True)
        return {
            "status": "ok",
            "exams_loaded": len(summaries),
            "models_ready": sum(1 for item in summaries if item.model_ready),
        }

    return app


app = create_app()
