"""Public and Admin APIs for ExamRank Test Studio examination configurations."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from backend.app.auth import require_admin
from backend.app.test_studio.database import get_db_session
from backend.app.test_studio.exam_engine import (
    create_or_version_pattern,
    get_studio_examination_detail,
    list_studio_examinations,
    set_pattern_verification,
    verify_confirmed_2027_patterns,
)
from backend.app.test_studio.models import ExaminationPattern, StudioExamination
from backend.app.test_studio.schemas import (
    ExamPatternCreatePayload,
    ExamPatternOut,
    ExamPatternVerifyPayload,
    StudioExamSummaryOut,
)
from sqlalchemy import select

public_router = APIRouter(prefix="/api/test-studio", tags=["test-studio"])
admin_router = APIRouter(
    prefix="/api/admin/test-studio",
    tags=["admin-test-studio"],
    dependencies=[Depends(require_admin)],
)


@public_router.get("/exams", response_model=list[StudioExamSummaryOut])
def list_exams_for_test_studio(
    response: Response,
    include_inactive: bool = Query(False),
) -> list[StudioExamSummaryOut]:
    response.headers["Cache-Control"] = "public, max-age=120"
    if not include_inactive:
        response.headers["Vercel-CDN-Cache-Control"] = "public, s-maxage=120"
    with get_db_session() as session:
        return list_studio_examinations(session, include_inactive=include_inactive)


@public_router.get("/exams/{exam_code}", response_model=StudioExamSummaryOut)
def get_exam_for_test_studio(exam_code: str, response: Response) -> StudioExamSummaryOut:
    response.headers["Cache-Control"] = "public, max-age=120"
    response.headers["Vercel-CDN-Cache-Control"] = "public, s-maxage=120"
    with get_db_session() as session:
        try:
            return get_studio_examination_detail(session, exam_code)
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@admin_router.get("/patterns", response_model=list[ExamPatternOut])
def admin_list_patterns(exam_code: str | None = Query(None)) -> list[ExamPatternOut]:
    with get_db_session() as session:
        from backend.app.test_studio.exam_engine import _pattern_to_out

        q = (
            select(ExaminationPattern, StudioExamination.code)
            .join(StudioExamination, StudioExamination.id == ExaminationPattern.examination_id)
            .order_by(StudioExamination.code.asc(), ExaminationPattern.exam_year.desc(), ExaminationPattern.id.desc())
        )
        if exam_code:
            q = q.where(StudioExamination.code == exam_code)
        rows = session.execute(q).all()
        return [_pattern_to_out(pat, code) for pat, code in rows]


@admin_router.post("/patterns", response_model=ExamPatternOut)
def admin_upsert_pattern(payload: ExamPatternCreatePayload) -> ExamPatternOut:
    with get_db_session() as session:
        try:
            return create_or_version_pattern(session, payload, actor="admin")
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc


@admin_router.post("/patterns/{pattern_id:int}/verify", response_model=ExamPatternOut)
def admin_verify_pattern(pattern_id: int, payload: ExamPatternVerifyPayload) -> ExamPatternOut:
    with get_db_session() as session:
        try:
            return set_pattern_verification(
                session,
                pattern_id,
                verification_status=payload.verification_status,
                official_source_urls=payload.official_source_urls,
                notes=payload.notes,
                actor="admin",
            )
        except ValueError as exc:
            status_code = 404 if "not found" in str(exc).lower() else 422
            raise HTTPException(status_code=status_code, detail=str(exc)) from exc


@admin_router.post("/patterns/verify-confirmed-2027")
def admin_verify_confirmed_2027_patterns() -> dict:
    """Verify ONLY examinations whose official 2027 bulletins are confirmed published (keeps pending exams unverified)."""
    with get_db_session() as session:
        return verify_confirmed_2027_patterns(session, actor="admin_bulletin_sync")
