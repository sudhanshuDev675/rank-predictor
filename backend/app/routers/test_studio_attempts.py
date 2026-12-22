"""Online Mock Test Attempts, Autosave, Server-Side Scoring, Mistake Notebook & Bookmark APIs."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import select

from backend.app.test_studio.auth_student import get_optional_student, require_student
from backend.app.test_studio.database import get_db_session
from backend.app.test_studio.mock_engine import (
    autosave_attempt_answer,
    build_mistake_reattempt_paper,
    get_attempt_state,
    list_mistake_notebook,
    start_or_resume_attempt,
    submit_attempt,
    toggle_question_bookmark,
    update_mistake_entry,
)
from backend.app.test_studio.models import Bookmark
from backend.app.test_studio.question_bank import serialize_questions_map
from backend.app.test_studio.subscriptions import EntitlementError, UsageAllowanceExceededError

router = APIRouter(prefix="/api/test-studio", tags=["test-studio-attempts-mistakes"])


class AutosavePayload(BaseModel):
    test_question_id: int = Field(..., ge=1)
    submitted_answer: dict[str, Any] | None = None
    is_marked_for_review: bool = False
    time_spent_seconds: int = Field(0, ge=0, le=36000)


class MistakeUpdatePayload(BaseModel):
    notes: str | None = Field(None, max_length=2000)
    student_corrected_tag: str | None = Field(None, max_length=64)
    mastered: bool | None = None
    sm2_quality: int | None = Field(None, ge=0, le=5)


class BookmarkTogglePayload(BaseModel):
    notes: str | None = Field(None, max_length=1000)


class MistakeReattemptPayload(BaseModel):
    examination_code: str = Field(..., min_length=2, max_length=48)
    limit: int = Field(10, ge=1, le=50)


@router.post("/tests/{paper_uid}/attempts/start")
def api_start_or_resume_attempt(
    paper_uid: str,
    student: dict[str, Any] | None = Depends(get_optional_student),
) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            return start_or_resume_attempt(
                session,
                paper_uid=paper_uid,
                user_id=student["id"] if student else None,
            )
        except EntitlementError as exc:
            raise HTTPException(
                status_code=exc.status_code,
                detail={"error_code": exc.error_code, "message": str(exc), **exc.extra},
            ) from exc
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/attempts/{attempt_id:int}")
def api_get_attempt_state(
    attempt_id: int,
    request: Request,
    student: dict[str, Any] | None = Depends(get_optional_student),
) -> dict[str, Any]:
    registry = getattr(request.app.state, "registry", None)
    with get_db_session() as session:
        try:
            return get_attempt_state(
                session,
                attempt_id,
                user_id=student["id"] if student else None,
                registry=registry,
            )
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.put("/attempts/{attempt_id:int}/autosave")
def api_autosave_attempt(
    attempt_id: int,
    payload: AutosavePayload,
    request: Request,
    student: dict[str, Any] | None = Depends(get_optional_student),
) -> dict[str, Any]:
    registry = getattr(request.app.state, "registry", None)
    with get_db_session() as session:
        try:
            return autosave_attempt_answer(
                session,
                attempt_id,
                user_id=student["id"] if student else None,
                test_question_id=payload.test_question_id,
                submitted_answer=payload.submitted_answer,
                is_marked_for_review=payload.is_marked_for_review,
                time_spent_seconds=payload.time_spent_seconds,
                registry=registry,
            )
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/attempts/{attempt_id:int}/submit")
def api_submit_attempt(
    attempt_id: int,
    request: Request,
    student: dict[str, Any] | None = Depends(get_optional_student),
) -> dict[str, Any]:
    registry = getattr(request.app.state, "registry", None)
    with get_db_session() as session:
        try:
            return submit_attempt(
                session,
                attempt_id,
                user_id=student["id"] if student else None,
                registry=registry,
            )
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/student/mistakes")
def api_list_student_mistakes(
    exam_code: str | None = Query(None),
    chapter_code: str | None = Query(None),
    due_only: bool = Query(False),
    student: dict[str, Any] = Depends(require_student),
) -> list[dict[str, Any]]:
    with get_db_session() as session:
        return list_mistake_notebook(
            session,
            user_id=student["id"],
            exam_code=exam_code,
            chapter_code=chapter_code,
            due_only=due_only,
        )


@router.patch("/student/mistakes/{entry_id:int}")
def api_update_student_mistake(
    entry_id: int,
    payload: MistakeUpdatePayload,
    student: dict[str, Any] = Depends(require_student),
) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            return update_mistake_entry(
                session,
                user_id=student["id"],
                entry_id=entry_id,
                notes=payload.notes,
                student_corrected_tag=payload.student_corrected_tag,
                mastered=payload.mastered,
                sm2_quality=payload.sm2_quality,
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/student/mistakes/reattempt-paper")
def api_generate_mistake_reattempt_paper(
    payload: MistakeReattemptPayload,
    student: dict[str, Any] = Depends(require_student),
) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            return build_mistake_reattempt_paper(
                session,
                user_id=student["id"],
                exam_code=payload.examination_code,
                limit=payload.limit,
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
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/student/bookmarks")
def api_list_student_bookmarks(
    student: dict[str, Any] = Depends(require_student),
) -> list[dict[str, Any]]:
    with get_db_session() as session:
        rows = session.scalars(
            select(Bookmark).where(Bookmark.user_id == student["id"]).order_by(Bookmark.id.desc())
        ).all()
        questions = serialize_questions_map(session, [b.question_id for b in rows], include_answers=True)
        return [
            {
                "id": b.id,
                "question_id": b.question_id,
                "notes": b.notes,
                "created_at": b.created_at.isoformat() if b.created_at else None,
                "question": questions[b.question_id],
            }
            for b in rows
        ]


@router.post("/student/bookmarks/{question_id:int}")
def api_toggle_student_bookmark(
    question_id: int,
    payload: BookmarkTogglePayload | None = None,
    student: dict[str, Any] = Depends(require_student),
) -> dict[str, Any]:
    with get_db_session() as session:
        try:
            return toggle_question_bookmark(
                session,
                user_id=student["id"],
                question_id=question_id,
                notes=payload.notes if payload else None,
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
