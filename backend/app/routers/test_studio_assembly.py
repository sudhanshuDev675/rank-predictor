"""Test assembly, question validation queue, and defect reporting APIs."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import joinedload

from backend.app.auth import require_admin
from backend.app.test_studio.ai_generator import AIBudgetExceededError, get_runtime_provider_config
from backend.app.test_studio.auth_student import get_optional_student
from backend.app.test_studio.subscriptions import (
    EntitlementError,
    UsageAllowanceExceededError,
    finalize_daily_test_slot,
    finalize_fresh_ai_reservation,
    release_daily_test_slot,
    release_usage_allowance,
    reserve_daily_test_slot,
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
from backend.app.test_studio.models import (
    Question,
    QuestionReport,
    TestBlueprint,
    TestPaper,
)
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
    idempotency_key: str | None = Header(default=None),
) -> dict[str, Any]:
    effective_idem = payload.idempotency_key or idempotency_key
    user_id = student["id"] if student else None

    if payload.is_demo:
        if payload.allow_ai_fallback:
            raise HTTPException(
                status_code=403,
                detail={"error_code": "SUBSCRIPTION_REQUIRED", "message": "Live AI generation requires an active ₹49/month examination subscription."},
            )
        if payload.question_count > 5:
            payload = payload.model_copy(update={"question_count": 5})

    ai_provider = None
    if payload.allow_ai_fallback:
        cfg = get_runtime_provider_config()
        if any(cfg.get("configured_providers", {}).values()):
            from backend.app.test_studio.ai_generator import resolve_provider

            ai_provider = resolve_provider()

    with get_db_session() as session:
        if effective_idem and user_id is not None:
            existing_paper = session.scalar(
                select(TestPaper)
                .join(TestBlueprint, TestBlueprint.id == TestPaper.blueprint_id)
                .where(
                    TestPaper.user_id == user_id,
                    TestBlueprint.config_json.contains(effective_idem),
                )
                .order_by(TestPaper.id.desc())
            )
            if existing_paper is not None:
                return serialize_test_paper(session, existing_paper.public_uid, include_answers=False)

        slot: dict[str, Any] | None = None
        if not payload.is_demo:
            try:
                slot = reserve_daily_test_slot(
                    session,
                    user_id=user_id,  # type: ignore[arg-type]
                    examination_code=payload.examination_code,
                )
            except EntitlementError as exc:
                raise HTTPException(
                    status_code=exc.status_code,
                    detail={"error_code": exc.error_code, "message": str(exc), **exc.extra},
                ) from exc
            except UsageAllowanceExceededError as exc:
                raise HTTPException(
                    status_code=429,
                    detail={"error_code": exc.error_code, "message": str(exc), **exc.extra},
                ) from exc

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
                if slot is not None:
                    release_daily_test_slot(
                        session,
                        user_id=user_id,
                        examination_id=slot["examination_id"],
                        ist_date=slot["ist_date"],
                    )
                if reserved_bank:
                    release_usage_allowance(session, user_id, "bank_practice", 1)
                raise HTTPException(
                    status_code=429,
                    detail={"error_code": exc.error_code, "message": str(exc), **exc.extra},
                ) from exc

        def _rollback_reservations() -> None:
            if slot is not None and user_id is not None:
                release_daily_test_slot(
                    session,
                    user_id=user_id,
                    examination_id=slot["examination_id"],
                    ist_date=slot["ist_date"],
                )
            if user_id is not None and reserved_bank:
                release_usage_allowance(session, user_id, "bank_practice", 1)
            if user_id is not None and reserved_ai_units > 0:
                release_usage_allowance(session, user_id, "fresh_ai_questions", reserved_ai_units)

        try:
            paper = assemble_test_paper(
                session,
                payload.model_copy(update={"idempotency_key": effective_idem}),
                user_id=user_id,
                ai_provider=ai_provider,
                actor="student_api",
            )
            if slot is not None and user_id is not None:
                paper["daily_usage"] = finalize_daily_test_slot(
                    session,
                    user_id=user_id,
                    examination_id=slot["examination_id"],
                    ist_date=slot["ist_date"],
                )
            if user_id is not None and reserved_ai_units > 0:
                finalize_fresh_ai_reservation(
                    session,
                    user_id,
                    reserved_units=reserved_ai_units,
                    succeeded_units=0,
                )
            return paper
        except AIBudgetExceededError as exc:
            _rollback_reservations()
            raise HTTPException(
                status_code=429,
                detail={"error_code": "GENERATION_BUDGET_EXCEEDED", "message": str(exc)},
            ) from exc
        except UnverifiedPatternError as exc:
            _rollback_reservations()
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except InsufficientQuestionsError as exc:
            _rollback_reservations()
            raise HTTPException(
                status_code=422,
                detail={"message": str(exc), "shortage": exc.shortage_report},
            ) from exc
        except ValueError as exc:
            _rollback_reservations()
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except Exception:
            _rollback_reservations()
            raise


def _require_paper_owner_or_demo(paper: TestPaper, student: dict[str, Any] | None) -> None:
    """Block unauthorized reading or mutation of another student's private test paper."""
    if paper.is_demo:
        return
    if student is None:
        raise HTTPException(status_code=401, detail="Authentication required to access private test papers.")
    if paper.user_id is not None and paper.user_id != student["id"]:
        raise HTTPException(status_code=403, detail="You do not have permission to access this test paper.")


@public_router.get("/tests/{public_uid}")
def get_assembled_test(
    public_uid: str,
    shuffle_seed: int | None = Query(None),
    student: dict[str, Any] | None = Depends(get_optional_student),
) -> dict[str, Any]:
    with get_db_session() as session:
        paper = session.scalar(select(TestPaper).where(TestPaper.public_uid == public_uid))
        if paper is None:
            raise HTTPException(status_code=404, detail=f"Test paper '{public_uid}' not found.")
        _require_paper_owner_or_demo(paper, student)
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
def replace_test_question(
    paper_uid: str,
    test_question_id: int,
    student: dict[str, Any] | None = Depends(get_optional_student),
) -> dict[str, Any]:
    with get_db_session() as session:
        paper = session.scalar(select(TestPaper).where(TestPaper.public_uid == paper_uid))
        if paper is None:
            raise HTTPException(status_code=404, detail=f"Test paper '{paper_uid}' not found.")
        _require_paper_owner_or_demo(paper, student)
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
    student: dict[str, Any] | None = Depends(get_optional_student),
) -> dict[str, Any]:
    resolved_user_id = student["id"] if student is not None else payload.user_id
    with get_db_session() as session:
        try:
            return report_question_defect(
                session,
                question_id=question_id,
                user_id=resolved_user_id,
                test_paper_id=payload.test_paper_id,
                reason=payload.reason,
                details=payload.details,
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@admin_router.post("/tests/assemble")
def admin_assemble_test_paper(payload: TestAssembleRequest) -> dict[str, Any]:
    """Assemble an exam paper as Administrator without requiring a paid student subscription."""
    ai_provider = None
    if payload.allow_ai_fallback:
        cfg = get_runtime_provider_config()
        if any(cfg.get("configured_providers", {}).values()):
            from backend.app.test_studio.ai_generator import resolve_provider

            ai_provider = resolve_provider()

    with get_db_session() as session:
        try:
            return assemble_test_paper(
                session,
                payload,
                user_id=None,
                ai_provider=ai_provider,
                actor="admin_studio",
            )
        except AIBudgetExceededError as exc:
            raise HTTPException(
                status_code=429,
                detail={"error_code": "GENERATION_BUDGET_EXCEEDED", "message": str(exc)},
            ) from exc
        except UnverifiedPatternError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except InsufficientQuestionsError as exc:
            raise HTTPException(
                status_code=422,
                detail={"message": str(exc), "shortage": exc.shortage_report},
            ) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc


@admin_router.get("/tests/{public_uid}")
def admin_get_assembled_test(
    public_uid: str,
    include_answers: bool = Query(True),
) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            return serialize_test_paper(session, public_uid, include_answers=include_answers)
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@admin_router.get("/tests/{public_uid}/pdf")
def admin_download_test_pdf(
    public_uid: str,
    doc_type: Literal["question_paper", "answer_key", "detailed_solutions", "combined"] = Query("combined"),
    paper_set: Literal["A", "B", "C", "D"] = Query("A"),
    layout: Literal["single", "two_column"] = Query("single"),
) -> Response:
    from backend.app.test_studio.pdf_generator import generate_test_paper_pdf

    with get_db_session() as session:
        try:
            pdf_bytes, filename = generate_test_paper_pdf(
                session,
                public_uid,
                doc_type=doc_type,
                paper_set=paper_set,
                layout=layout,
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "private, no-store",
            "X-Robots-Tag": "noindex, nofollow",
        },
    )
