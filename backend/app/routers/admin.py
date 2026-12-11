"""Admin Exam CRUD & LightGBM training endpoints."""

from __future__ import annotations

import json
from typing import Any

import jsonschema
from fastapi import APIRouter, Body, HTTPException, Query, Request
from pydantic import ValidationError

from backend.app.config import SCHEMA_PATH
from backend.app.registry import ExamAlreadyExistsError, ExamNotFoundError, ExamRegistry
from backend.app.schemas import DeleteExamResponse, ExamDetailResponse, ExamSummary, TrainResponse

router = APIRouter(prefix="/api/admin", tags=["admin"])


def _get_registry(request: Request) -> ExamRegistry:
    return request.app.state.registry


@router.get("/schema")
def get_blueprint_schema() -> dict[str, Any]:
    if not SCHEMA_PATH.exists():
        raise HTTPException(status_code=404, detail="configs/schema.json not found.")
    return json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))


@router.get("/exams", response_model=list[ExamSummary])
def admin_list_exams(request: Request) -> list[ExamSummary]:
    return _get_registry(request).list_exams(include_inactive=True)


@router.post("/exams", response_model=ExamDetailResponse, status_code=201)
def admin_create_exam(
    request: Request,
    payload: dict[str, Any] = Body(...),
    auto_train: bool = Query(False, description="Immediately train the LightGBM quantile bundle."),
) -> ExamDetailResponse:
    registry = _get_registry(request)
    try:
        detail = registry.create_exam(payload)
        if auto_train:
            registry.train_exam(detail.blueprint.exam_id)
            detail = registry.get_exam(detail.blueprint.exam_id)
        return detail
    except ExamAlreadyExistsError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except (jsonschema.ValidationError, ValidationError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.put("/exams/{exam_id}", response_model=ExamDetailResponse)
def admin_update_exam(
    exam_id: str,
    request: Request,
    payload: dict[str, Any] = Body(...),
    auto_train: bool = Query(False, description="Retrain the LightGBM quantile bundle after update."),
) -> ExamDetailResponse:
    registry = _get_registry(request)
    try:
        detail = registry.update_exam(exam_id, payload)
        if auto_train:
            registry.train_exam(exam_id)
            detail = registry.get_exam(exam_id)
        return detail
    except ExamNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except (jsonschema.ValidationError, ValidationError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.delete("/exams/{exam_id}", response_model=DeleteExamResponse)
def admin_delete_exam(exam_id: str, request: Request) -> DeleteExamResponse:
    try:
        deleted_config, deleted_model = _get_registry(request).delete_exam(exam_id)
        return DeleteExamResponse(
            exam_id=exam_id,
            deleted_config=deleted_config,
            deleted_model=deleted_model,
        )
    except ExamNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/exams/{exam_id}/train", response_model=TrainResponse)
def admin_train_exam(exam_id: str, request: Request) -> TrainResponse:
    try:
        result = _get_registry(request).train_exam(exam_id)
        return TrainResponse.model_validate(result)
    except ExamNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
