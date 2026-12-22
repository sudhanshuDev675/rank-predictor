"""Public syllabus API and protected Admin Question Bank / AI Generation APIs."""

from __future__ import annotations

import os
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, select

from backend.app.auth import get_admin_key, require_admin
from backend.app.test_studio.ai_generator import (
    AIBudgetExceededError,
    AIProviderUnavailableError,
    generate_question_batch,
    get_ai_spend_summary,
    get_runtime_provider_config,
)
from backend.app.test_studio.bank_seed import seed_all_starter_banks
from backend.app.test_studio.database import check_database_health, get_db_session, resolve_database_url
from backend.app.test_studio.models import AIUsageLog, Question, StudioExamination
from backend.app.test_studio.question_bank import (
    QuestionCreateInput,
    create_question_record,
    search_questions,
    update_question_with_version,
)
from backend.app.test_studio.syllabus import get_syllabus_tree, upsert_chapter, upsert_topic

public_router = APIRouter(prefix="/api/test-studio", tags=["test-studio-syllabus"])
admin_router = APIRouter(
    prefix="/api/admin/test-studio",
    tags=["admin-test-studio-bank"],
    dependencies=[Depends(require_admin)],
)


class ChapterUpsertPayload(BaseModel):
    examination_code: str = Field(..., min_length=2, max_length=48)
    subject_code: str = Field(..., min_length=1, max_length=64)
    chapter_name: str = Field(..., min_length=2, max_length=200)
    syllabus_weight: float = Field(1.0, gt=0, le=100)
    class_level: str | None = Field(None, max_length=32)
    is_official: bool = False


class TopicUpsertPayload(BaseModel):
    chapter_id: int = Field(..., ge=1)
    topic_name: str = Field(..., min_length=2, max_length=220)
    learning_objectives: str | None = None


class QuestionUpdatePayload(BaseModel):
    question_text: str | None = Field(None, min_length=8, max_length=8000)
    detailed_solution: str | None = Field(None, min_length=5, max_length=12000)
    correct_answer: dict[str, Any] | None = None
    max_marks: float | None = Field(None, gt=0, le=20)
    negative_marks: float | None = Field(None, ge=0, le=10)
    ai_estimated_difficulty: Literal["easy", "medium", "hard"] | None = None


class AIGenerateBatchPayload(BaseModel):
    examination_code: str = Field(..., min_length=2, max_length=48)
    subject_code: str = Field(..., min_length=1, max_length=64)
    chapter_code: str | None = Field(None, max_length=80)
    topic_code: str | None = Field(None, max_length=80)
    question_types: list[str] = Field(default_factory=lambda: ["single_mcq"], max_length=5)
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    language: str = Field("en", min_length=2, max_length=16)
    batch_size: int = Field(5, ge=1, le=8)
    max_marks: float = Field(4.0, gt=0, le=20)
    negative_marks: float = Field(1.0, ge=0, le=10)
    routing_tier: Literal["fast", "reasoning"] = "fast"
    idempotency_key: str | None = Field(None, max_length=120)
    extra_instructions: str | None = Field(None, max_length=300)


@public_router.get("/exams/{exam_code}/syllabus")
def get_exam_syllabus(exam_code: str, response: Response) -> dict[str, Any]:
    response.headers["Cache-Control"] = "public, max-age=120"
    response.headers["Vercel-CDN-Cache-Control"] = "public, s-maxage=120"
    with get_db_session() as session:
        try:
            return get_syllabus_tree(session, exam_code)
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@admin_router.post("/syllabus/chapters")
def admin_upsert_chapter(payload: ChapterUpsertPayload) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            return upsert_chapter(
                session,
                examination_code=payload.examination_code,
                subject_code=payload.subject_code,
                chapter_name=payload.chapter_name,
                syllabus_weight=payload.syllabus_weight,
                class_level=payload.class_level,
                is_official=payload.is_official,
                actor="admin",
            )
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc


@admin_router.post("/syllabus/topics")
def admin_upsert_topic(payload: TopicUpsertPayload) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            return upsert_topic(
                session,
                chapter_id=payload.chapter_id,
                topic_name=payload.topic_name,
                learning_objectives=payload.learning_objectives,
                actor="admin",
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@admin_router.get("/questions")
def admin_search_questions(
    examination_code: str | None = Query(None),
    subject_code: str | None = Query(None),
    chapter_code: str | None = Query(None),
    difficulty: str | None = Query(None),
    question_type: str | None = Query(None),
    validation_status: str | None = Query(None),
    provenance: str | None = Query(None),
    language: str | None = Query(None),
    q: str | None = Query(None, max_length=120),
    page: int = Query(1, ge=1, le=200),
    page_size: int = Query(25, ge=1, le=100),
) -> dict[str, Any]:
    with get_db_session() as session:
        return search_questions(
            session,
            examination_code=examination_code,
            subject_code=subject_code,
            chapter_code=chapter_code,
            difficulty=difficulty,
            question_type=question_type,
            validation_status=validation_status,
            provenance=provenance,
            language=language,
            query_text=q,
            page=page,
            page_size=page_size,
        )


@admin_router.post("/questions")
def admin_create_question(payload: QuestionCreateInput) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            return create_question_record(session, payload, validation_status="pending", actor="admin")
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc


@admin_router.patch("/questions/{question_id:int}")
def admin_update_question(question_id: int, payload: QuestionUpdatePayload) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            return update_question_with_version(
                session,
                question_id,
                question_text=payload.question_text,
                detailed_solution=payload.detailed_solution,
                correct_answer=payload.correct_answer,
                max_marks=payload.max_marks,
                negative_marks=payload.negative_marks,
                ai_estimated_difficulty=payload.ai_estimated_difficulty,
                actor="admin",
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@admin_router.post("/questions/generate-batch")
def admin_generate_question_batch(payload: AIGenerateBatchPayload) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            return generate_question_batch(
                session,
                examination_code=payload.examination_code,
                subject_code=payload.subject_code,
                chapter_code=payload.chapter_code,
                topic_code=payload.topic_code,
                question_types=payload.question_types,
                difficulty=payload.difficulty,
                language=payload.language,
                batch_size=payload.batch_size,
                max_marks=payload.max_marks,
                negative_marks=payload.negative_marks,
                routing_tier=payload.routing_tier,
                idempotency_key=payload.idempotency_key,
                extra_instructions=payload.extra_instructions,
                actor="admin",
            )
        except AIBudgetExceededError as exc:
            raise HTTPException(status_code=429, detail=str(exc)) from exc
        except AIProviderUnavailableError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc


@admin_router.get("/ai-status")
def admin_get_ai_provider_status() -> dict[str, Any]:
    cfg = get_runtime_provider_config()
    with get_db_session() as session:
        spend = get_ai_spend_summary(session)
    return {**cfg, **spend}


@admin_router.get("/ai-usage")
def admin_get_ai_usage_logs(limit: int = Query(50, ge=1, le=200)) -> dict[str, Any]:
    with get_db_session() as session:
        spend = get_ai_spend_summary(session)
        rows = session.scalars(
            select(AIUsageLog).order_by(AIUsageLog.id.desc()).limit(limit)
        ).all()
        return {
            **spend,
            "logs": [
                {
                    "id": r.id,
                    "job_id": r.job_id,
                    "provider": r.provider,
                    "model": r.model,
                    "operation": r.operation,
                    "prompt_tokens": r.prompt_tokens,
                    "completion_tokens": r.completion_tokens,
                    "estimated_cost_inr": r.estimated_cost_inr,
                    "status": r.status,
                    "error_message": r.error_message,
                    "created_at": r.created_at.isoformat() if r.created_at else None,
                }
                for r in rows
            ],
        }


@admin_router.post("/bank/seed-starter")
def admin_seed_starter_question_bank() -> dict[str, Any]:
    """Idempotently seed and validate curated original questions across all 12 examinations."""
    with get_db_session() as session:
        return seed_all_starter_banks(session, actor="admin_starter_seed")


@admin_router.get("/env-status")
def admin_get_environment_readiness() -> dict[str, Any]:
    """Return strictly non-secret readiness booleans and per-exam question bank counts for /admin."""
    db_url = resolve_database_url()
    is_postgres = db_url.startswith("postgresql")

    rzp_id = os.environ.get("RAZORPAY_KEY_ID", "").strip()
    rzp_secret = os.environ.get("RAZORPAY_KEY_SECRET", "").strip()
    rzp_configured = bool(rzp_id and rzp_secret)
    if rzp_configured and rzp_id.startswith("rzp_live_"):
        rzp_mode = "live"
    elif rzp_configured:
        rzp_mode = "test"
    else:
        rzp_mode = "unconfigured"

    provider_cfg = get_runtime_provider_config()
    db_health = check_database_health()
    with get_db_session() as session:
        exams = session.scalars(select(StudioExamination).order_by(StudioExamination.name.asc())).all()
        bank_counts = dict(
            session.execute(
                select(Question.examination_id, func.count(Question.id))
                .where(Question.is_active.is_(True), Question.validation_status == "validated")
                .group_by(Question.examination_id)
            ).all()
        )
        per_exam_bank = [
            {
                "examination_code": ex.code,
                "short_name": ex.short_name,
                "validated_questions": int(bank_counts.get(ex.id, 0)),
            }
            for ex in exams
        ]

    return {
        "database": {
            "driver": "postgresql" if is_postgres else "sqlite",
            "persistent": is_postgres,
            "connected": bool(db_health.get("connected")),
            "latency_ms": db_health.get("latency_ms"),
            "alembic_revision": db_health.get("alembic_revision"),
            "warning": None
            if is_postgres
            else "Running on ephemeral container SQLite (/tmp). Set DATABASE_URL or TEST_STUDIO_DATABASE_URL (PostgreSQL) in Vercel to persist user accounts, subscriptions, and bank data.",
        },
        "ai_providers": provider_cfg.get("configured_providers") or provider_cfg.get("providers_configured") or {},
        "razorpay": {
            "configured": rzp_configured,
            "mode": rzp_mode,
            "plan_id_configured": bool(os.environ.get("RAZORPAY_PLAN_ID_PRO_49", "").strip()),
            "webhook_secret_configured": bool(os.environ.get("RAZORPAY_WEBHOOK_SECRET", "").strip()),
        },
        "google_oauth_configured": bool(os.environ.get("GOOGLE_CLIENT_ID", "").strip()),
        "security_secrets": {
            "admin_key_configured": bool(get_admin_key()),
            "auth_secret_dedicated": bool(os.environ.get("AUTH_SECRET", "").strip()),
            "pdf_secret_dedicated": bool(os.environ.get("TEST_STUDIO_PDF_SECRET", "").strip()),
            "session_secret_dedicated": bool(os.environ.get("RANK_PREDICTOR_SESSION_SECRET", "").strip()),
        },
        "question_bank_by_exam": per_exam_bank,
        "total_validated_questions": sum(item["validated_questions"] for item in per_exam_bank),
    }
