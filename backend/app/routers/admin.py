"""Admin Exam CRUD & LightGBM training endpoints (protected by admin auth)."""

from __future__ import annotations

import json
from typing import Any

import jsonschema
from fastapi import APIRouter, Body, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field, ValidationError

from backend.app.auth import (
    SESSION_COOKIE_NAME,
    SESSION_TTL_SECONDS,
    create_session_token,
    get_admin_key,
    is_request_admin,
    require_admin,
    verify_admin_key,
)
from backend.app.config import SCHEMA_PATH
from backend.app.registry import ExamAlreadyExistsError, ExamNotFoundError, ExamRegistry
from backend.app.schemas import DeleteExamResponse, ExamDetailResponse, ExamSummary, TrainResponse

router = APIRouter(prefix="/api/admin", tags=["admin"])


class AdminLoginRequest(BaseModel):
    admin_key: str = Field(..., min_length=1, max_length=256)


class AdminAuthStatusResponse(BaseModel):
    authenticated: bool
    configured: bool


def _get_registry(request: Request) -> ExamRegistry:
    return request.app.state.registry


@router.get("/auth/status", response_model=AdminAuthStatusResponse)
def admin_auth_status(request: Request) -> AdminAuthStatusResponse:
    return AdminAuthStatusResponse(
        authenticated=is_request_admin(request),
        configured=bool(get_admin_key()),
    )


@router.post("/auth/login", response_model=AdminAuthStatusResponse)
def admin_login(
    payload: AdminLoginRequest,
    request: Request,
    response: Response,
) -> AdminAuthStatusResponse:
    if not get_admin_key():
        raise HTTPException(
            status_code=503,
            detail="Admin login unavailable: RANK_PREDICTOR_ADMIN_KEY is not configured on the server.",
        )
    if not verify_admin_key(payload.admin_key):
        raise HTTPException(status_code=401, detail="Invalid admin passkey.")

    token = create_session_token()
    is_https = (
        request.url.scheme == "https"
        or request.headers.get("x-forwarded-proto", "").lower() == "https"
    )
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        max_age=SESSION_TTL_SECONDS,
        httponly=True,
        samesite="lax",
        secure=is_https,
        path="/",
    )
    return AdminAuthStatusResponse(authenticated=True, configured=True)


@router.post("/auth/logout", response_model=AdminAuthStatusResponse)
def admin_logout(response: Response) -> AdminAuthStatusResponse:
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")
    return AdminAuthStatusResponse(authenticated=False, configured=bool(get_admin_key()))


@router.get("/schema")
def get_blueprint_schema() -> dict[str, Any]:
    if not SCHEMA_PATH.exists():
        raise HTTPException(status_code=404, detail="configs/schema.json not found.")
    return json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))


@router.get("/exams", response_model=list[ExamSummary])
def admin_list_exams(request: Request) -> list[ExamSummary]:
    return _get_registry(request).list_exams(include_inactive=True)


@router.post(
    "/exams",
    response_model=ExamDetailResponse,
    status_code=201,
    dependencies=[Depends(require_admin)],
)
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


@router.put(
    "/exams/{exam_id}",
    response_model=ExamDetailResponse,
    dependencies=[Depends(require_admin)],
)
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


@router.delete(
    "/exams/{exam_id}",
    response_model=DeleteExamResponse,
    dependencies=[Depends(require_admin)],
)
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


@router.post(
    "/exams/{exam_id}/train",
    response_model=TrainResponse,
    dependencies=[Depends(require_admin)],
)
def admin_train_exam(exam_id: str, request: Request) -> TrainResponse:
    try:
        result = _get_registry(request).train_exam(exam_id)
        return TrainResponse.model_validate(result)
    except ExamNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
