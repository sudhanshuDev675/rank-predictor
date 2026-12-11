"""Dynamic rank prediction endpoint."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request

from backend.app.registry import ExamNotFoundError, ExamRegistry, ModelNotTrainedError
from backend.app.schemas import PredictRequest, PredictResponse

router = APIRouter(prefix="/api/predict", tags=["predict"])


def _get_registry(request: Request) -> ExamRegistry:
    return request.app.state.registry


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
