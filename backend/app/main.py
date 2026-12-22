"""FastAPI entry point for Rank Predictor API."""

from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware

from backend.app.config import ALLOWED_ORIGINS, CONFIGS_DIR, MODELS_DIR, SCHEMA_PATH
from backend.app.registry import ExamRegistry
from backend.app.routers import admin, exams, predict
from backend.app.test_studio.auth_student import STUDENT_COOKIE_NAME


@asynccontextmanager
async def lifespan(app: FastAPI):
    registry = ExamRegistry(
        configs_dir=CONFIGS_DIR,
        models_dir=MODELS_DIR,
        schema_path=SCHEMA_PATH,
    )
    # Only scan light JSON blueprints & stat paths so Uvicorn binds $PORT immediately without blocking on DB/ML.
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

    @app.middleware("http")
    async def add_security_and_noindex_headers(request: Request, call_next):  # type: ignore[no-untyped-def]
        path = request.url.path
        # An anonymous session lookup returns a constant response. Leave token
        # resolution to the normal auth dependency, including Bearer clients.
        guest_lookup = (
            request.method == "GET"
            and path == "/api/test-studio/auth/me"
            and STUDENT_COOKIE_NAME not in request.cookies
            and "authorization" not in request.headers
        )
        if not guest_lookup and request.method != "OPTIONS" and path.startswith(("/api/test-studio", "/api/admin/test-studio")):
            from backend.app.test_studio.database import ensure_test_studio_ready, is_test_studio_seeded

            if not is_test_studio_seeded():
                await asyncio.to_thread(ensure_test_studio_ready, request.app.state.registry)

        response = await call_next(request)
        if path in ("/api/test-studio/auth/me", "/api/admin/auth/status"):
            response.headers["Cache-Control"] = "private, no-store"
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        if path.startswith("/api/"):
            response.headers.setdefault("X-Robots-Tag", "noindex, nofollow")
        return response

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
    def health(
        request: Request,
        check_db: bool = Query(False, description="Run non-destructive database connectivity probe."),
    ) -> dict[str, object]:
        summaries = request.app.state.registry.list_exams(include_inactive=True)
        payload: dict[str, object] = {
            "status": "ok",
            "exams_loaded": len(summaries),
            "models_ready": sum(1 for item in summaries if item.model_ready),
        }
        if check_db:
            from backend.app.test_studio.database import check_database_health

            db_status = check_database_health()
            payload["database"] = db_status
            if not db_status.get("connected"):
                raise HTTPException(status_code=503, detail="Database health check failed.")
        return payload

    return app


app = create_app()
