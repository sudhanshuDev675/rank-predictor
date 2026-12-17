"""Test assembly, question validation queue, and defect reporting APIs."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import joinedload

from backend.app.auth import require_admin
from backend.app.test_studio.ai_generator import get_runtime_provider_config
from backend.app.test_studio.auth_student import get_optional_student
from backend.app.test_studio.subscriptions import (
    EntitlementError,
    UsageAllowanceExceededError,
    enforce_student_entitlement,
    finalize_fresh_ai_reservation,
    release_usage_allowance,
    reserve_usage_allowance,
)
from backend.app.test_studio.assembler import (
    InsufficientQuestionsError,
    TestAssembleRequest,
    UnverifiedPatternError,
    assemble_test_paper,
    replace_question_in_paper,
    serialize_test_paper,
)
from backend.app.test_studio.database import get_db_session
from backend.app.test_studio.models import Question, QuestionReport
from backend.app.test_studio.question_bank import serialize_question
from backend.app.test_studio.validator import (
    admin_review_question,
    report_question_defect,
    resolve_question_report,
    validate_question,
)

public_router = APIRouter(prefix="/api/test-studio", tags=["test-studio-assembly"])
admin_router = APIRouter(
    prefix="/api/admin/test-studio",
    tags=["admin-test-studio-validation"],
    dependencies=[Depends(require_admin)],
)


class ValidateQuestionPayload(BaseModel):
    require_human_for_high_rigor: bool = False


class AdminQuestionReviewPayload(BaseModel):
    decision: Literal["validated", "rejected", "flagged_review"]
    notes: str | None = Field(None, max_length=1000)


class ReportQuestionPayload(BaseModel):
    user_id: int | None = Field(None, ge=1)
    test_paper_id: int | None = Field(None, ge=1)
    reason: str = Field(..., min_length=3, max_length=120)
    details: str | None = Field(None, max_length=2000)


class ResolveReportPayload(BaseModel):
    confirm_defect: bool
    notes: str | None = Field(None, max_length=1000)


@admin_router.post("/questions/{question_id:int}/validate")
def admin_validate_question(
    question_id: int,
    payload: ValidateQuestionPayload | None = None,
) -> dict[str, Any]:
    body = payload or ValidateQuestionPayload()
    with get_db_session() as session:
        try:
            return validate_question(
                session,
                question_id,
                require_human_for_high_rigor=body.require_human_for_high_rigor,
                actor="admin",
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@admin_router.get("/review-queue")
def admin_get_review_queue(
    status: str = Query("flagged_review"),
    limit: int = Query(50, ge=1, le=200),
) -> dict[str, Any]:
    with get_db_session() as session:
        allowed_statuses = {"flagged_review", "pending", "rejected"}
        filter_status = status if status in allowed_statuses else "flagged_review"
        questions = session.scalars(
            select(Question)
            .options(joinedload(Question.options))
            .where(Question.validation_status == filter_status, Question.is_active.is_(True))
            .order_by(Question.id.desc())
            .limit(limit)
        ).unique().all()

        reports = session.scalars(
            select(QuestionReport)
            .where(QuestionReport.status == "open")
            .order_by(QuestionReport.id.desc())
            .limit(limit)
        ).all()

        return {
            "questions": [serialize_question(session, q.id, include_answers=True) for q in questions],
            "open_reports": [
                {
                    "id": r.id,
                    "question_id": r.question_id,
                    "user_id": r.user_id,
                    "test_paper_id": r.test_paper_id,
                    "reason": r.reason,
                    "details": r.details,
                    "status": r.status,
                    "created_at": r.created_at.isoformat() if r.created_at else None,
                }
                for r in reports
            ],
        }


@admin_router.post("/questions/{question_id:int}/review")
def admin_review_question_endpoint(
    question_id: int,
    payload: AdminQuestionReviewPayload,
) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            return admin_review_question(
                session,
                question_id,
                decision=payload.decision,
                notes=payload.notes,
                actor="admin",
            )
        except ValueError as exc:
            status_code = 404 if "not found" in str(exc).lower() else 422
            raise HTTPException(status_code=status_code, detail=str(exc)) from exc


@admin_router.post("/reports/{report_id:int}/resolve")
def admin_resolve_report_endpoint(
    report_id: int,
    payload: ResolveReportPayload,
) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            return resolve_question_report(
                session,
                report_id,
                confirm_defect=payload.confirm_defect,
                notes=payload.notes,
                actor="admin",
            )
        except ValueError as exc:
            status_code = 404 if "not found" in str(exc).lower() else 422
            raise HTTPException(status_code=status_code, detail=str(exc)) from exc


@public_router.post("/tests/assemble")
def public_assemble_test(
    payload: TestAssembleRequest,
    student: dict[str, Any] | None = Depends(get_optional_student),
) -> dict[str, Any]:
    ai_provider = None
    if payload.allow_ai_fallback:
        cfg = get_runtime_provider_config()
        if cfg["configured"]:
            from backend.app.test_studio.ai_generator import build_llm_provider

            ai_provider = build_llm_provider()

    user_id = student["id"] if student else None
    with get_db_session() as session:
        try:
            enforce_student_entitlement(session, user_id=user_id, is_demo=payload.is_demo)
        except EntitlementError as exc:
            raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc

        reserved_bank = False
        reserved_ai_units = 0
        if user_id is not None and not payload.is_demo:
            try:
                reserve_usage_allowance(session, user_id, "bank_practice", 1)
                reserved_bank = True
                if payload.allow_ai_fallback and ai_provider is not None:
                    reserved_ai_units = min(payload.question_count, 20)
                    reserve_usage_allowance(session, user_id, "fresh_ai_questions", reserved_ai_units)
            except UsageAllowanceExceededError as exc:
                if reserved_bank:
                    release_usage_allowance(session, user_id, "bank_practice", 1)
                raise HTTPException(status_code=429, detail=str(exc)) from exc

        try:
            paper = assemble_test_paper(
                session,
                payload,
                user_id=user_id,
                ai_provider=ai_provider,
                actor="student_api",
            )
            if user_id is not None and reserved_ai_units > 0:
                # Charge only fresh AI questions actually generated in this run (0 if satisfied purely from bank)
                finalize_fresh_ai_reservation(
                    session,
                    user_id,
                    reserved_units=reserved_ai_units,
                    succeeded_units=0,
                )
            return paper
        except UnverifiedPatternError as exc:
            if user_id is not None and reserved_bank:
                release_usage_allowance(session, user_id, "bank_practice", 1)
            if user_id is not None and reserved_ai_units > 0:
                release_usage_allowance(session, user_id, "fresh_ai_questions", reserved_ai_units)
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except InsufficientQuestionsError as exc:
            if user_id is not None and reserved_bank:
                release_usage_allowance(session, user_id, "bank_practice", 1)
            if user_id is not None and reserved_ai_units > 0:
                release_usage_allowance(session, user_id, "fresh_ai_questions", reserved_ai_units)
            raise HTTPException(
                status_code=422,
                detail={
                    "message": str(exc),
                    "shortage": exc.shortage_report,
                },
            ) from exc
        except ValueError as exc:
            if user_id is not None and reserved_bank:
                release_usage_allowance(session, user_id, "bank_practice", 1)
            if user_id is not None and reserved_ai_units > 0:
                release_usage_allowance(session, user_id, "fresh_ai_questions", reserved_ai_units)
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc


@public_router.get("/tests/{public_uid}")
def get_assembled_test(
    public_uid: str,
    shuffle_seed: int | None = Query(None),
) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            # Always keep include_answers=False on public paper retrieval before submission
            return serialize_test_paper(
                session,
                public_uid,
                include_answers=False,
                shuffle_options_seed=shuffle_seed,
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@public_router.post("/tests/{paper_uid}/questions/{test_question_id:int}/replace")
def replace_test_question(paper_uid: str, test_question_id: int) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            return replace_question_in_paper(
                session,
                paper_uid=paper_uid,
                test_question_id=test_question_id,
                actor="student",
            )
        except ValueError as exc:
            status_code = 404 if "not found" in str(exc).lower() else 422
            raise HTTPException(status_code=status_code, detail=str(exc)) from exc


@public_router.post("/questions/{question_id:int}/report")
def report_question_endpoint(
    question_id: int,
    payload: ReportQuestionPayload,
) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            return report_question_defect(
                session,
                question_id=question_id,
                user_id=payload.user_id,
                test_paper_id=payload.test_paper_id,
                reason=payload.reason,
                details=payload.details,
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
