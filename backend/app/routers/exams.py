"""Public exam discovery endpoints."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query, Request

from backend.app.registry import ExamNotFoundError, ExamRegistry
from backend.app.schemas import ExamDetailResponse, ExamSummary

router = APIRouter(prefix="/api/exams", tags=["exams"])


def _get_registry(request: Request) -> ExamRegistry:
    return request.app.state.registry


@router.get("", response_model=list[ExamSummary])
def list_exams(
    request: Request,
    include_inactive: bool = Query(False, description="Include inactive exam blueprints."),
) -> list[ExamSummary]:
    return _get_registry(request).list_exams(include_inactive=include_inactive)


@router.get("/{exam_id}", response_model=ExamDetailResponse)
def get_exam(exam_id: str, request: Request) -> ExamDetailResponse:
    try:
        return _get_registry(request).get_exam(exam_id)
    except ExamNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
