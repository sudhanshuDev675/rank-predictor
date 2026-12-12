"""Dynamic rank prediction endpoint."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request

from backend.app.registry import ExamNotFoundError, ExamRegistry, ModelNotTrainedError
from backend.app.response_parser import ResponseParseError, evaluate_response_sheet
from backend.app.schemas import (
    PredictRequest,
    PredictResponse,
    ResponseSheetPredictionResponse,
    ResponseSheetRequest,
)

router = APIRouter(prefix="/api/predict", tags=["predict"])


def _get_registry(request: Request) -> ExamRegistry:
    return request.app.state.registry


@router.post("/{exam_id}/from-response", response_model=ResponseSheetPredictionResponse)
def predict_from_response_sheet(
    exam_id: str,
    payload: ResponseSheetRequest,
    request: Request,
) -> ResponseSheetPredictionResponse:
    registry = _get_registry(request)
    try:
        detail = registry.get_exam(exam_id)
        parsed = evaluate_response_sheet(
            detail.blueprint,
            response_text=payload.response_text,
            response_url=payload.response_url,
            answer_key_text=payload.answer_key_text,
            answer_key_url=payload.answer_key_url,
            filename=payload.filename,
            shift_id=payload.shift_id,
            category_id=payload.category_id,
        )
        pred_result = registry.predict(
            exam_id,
            PredictRequest(
                subject_scores=parsed["clamped_subject_scores"],
                shift_id=parsed["resolved_shift_id"],
                category_id=parsed["resolved_category_id"],
            ),
        )
        return ResponseSheetPredictionResponse.model_validate(
            {
                "response_analysis": parsed["response_analysis"],
                "prediction": pred_result,
            }
        )
    except ExamNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ModelNotTrainedError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except (ResponseParseError, ValueError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/{exam_id}", response_model=PredictResponse)
def predict_rank(exam_id: str, payload: PredictRequest, request: Request) -> PredictResponse:
    registry = _get_registry(request)
    try:
        result = registry.predict(exam_id, payload)
        return PredictResponse.model_validate(result)
    except ExamNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ModelNotTrainedError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
