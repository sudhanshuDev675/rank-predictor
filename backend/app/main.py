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

    from backend.app.test_studio.database import (
        ensure_non_destructive_schema_upgrades,
        get_db_session,
        get_engine,
    )
    from backend.app.test_studio.exam_engine import sync_examinations_from_registry
    from backend.app.test_studio.models import Base
    from backend.app.test_studio.syllabus import ensure_all_syllabuses_seeded

    engine = get_engine()
    Base.metadata.create_all(engine)
    ensure_non_destructive_schema_upgrades(engine)
    with get_db_session() as session:
        sync_examinations_from_registry(session, registry)
        ensure_all_syllabuses_seeded(session)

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

    @app.middleware("http")
    async def add_security_and_noindex_headers(request: Request, call_next):  # type: ignore[no-untyped-def]
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        if request.url.path.startswith("/api/"):
            response.headers.setdefault("X-Robots-Tag", "noindex, nofollow")
        return response

    from backend.app.college_db import init_college_db
    from backend.app.routers import (
        admin_datasets,
        colleges,
        test_studio_assembly,
        test_studio_attempts,
        test_studio_bank,
        test_studio_billing,
        test_studio_dashboards,
        test_studio_exams,
        test_studio_papers,
    )

    init_college_db()
    app.include_router(exams.router)
    app.include_router(predict.router)
    app.include_router(admin.router)
    app.include_router(colleges.router)
    app.include_router(admin_datasets.router)
    app.include_router(test_studio_exams.public_router)
    app.include_router(test_studio_exams.admin_router)
    app.include_router(test_studio_bank.public_router)
    app.include_router(test_studio_bank.admin_router)
    app.include_router(test_studio_assembly.public_router)
    app.include_router(test_studio_assembly.admin_router)
    app.include_router(test_studio_papers.router)
    app.include_router(test_studio_billing.router)
    app.include_router(test_studio_attempts.router)
    app.include_router(test_studio_dashboards.student_router)
    app.include_router(test_studio_dashboards.admin_router)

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
