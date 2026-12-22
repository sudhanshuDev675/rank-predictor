"""Public exam discovery endpoints."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query, Request, Response

from backend.app.registry import ExamNotFoundError, ExamRegistry
from backend.app.schemas import ExamDetailResponse, ExamSummary

router = APIRouter(prefix="/api/exams", tags=["exams"])


def _get_registry(request: Request) -> ExamRegistry:
    return request.app.state.registry


@router.get("", response_model=list[ExamSummary])
def list_exams(
    request: Request,
    response: Response,
    include_inactive: bool = Query(False, description="Include inactive exam blueprints."),
) -> list[ExamSummary]:
    if not include_inactive:
        response.headers["Vercel-CDN-Cache-Control"] = "public, s-maxage=30"
    return _get_registry(request).list_exams(include_inactive=include_inactive)


@router.get("/{exam_id}", response_model=ExamDetailResponse)
def get_exam(exam_id: str, request: Request, response: Response) -> ExamDetailResponse:
    try:
        response.headers["Vercel-CDN-Cache-Control"] = "public, s-maxage=30"
        return _get_registry(request).get_exam(exam_id)
    except ExamNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
