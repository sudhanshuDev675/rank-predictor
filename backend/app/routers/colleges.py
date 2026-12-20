"""Public College Predictor, search, cutoff, comparison, and dataset provenance APIs."""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque
from typing import Any

from fastapi import APIRouter, HTTPException, Query, Request, Response

from backend.app.college_db import get_db_connection
from backend.app.college_predictor import get_available_filters, predict_colleges
from backend.app.college_schemas import (
    CollegeCompareRequest,
    CollegePredictRequest,
    CollegePredictResponse,
    DatasetVersionSummary,
)
from backend.app.config import COLLEGE_DB_PATH
from backend.app.ingestion.normalizer import normalize_state

router = APIRouter(prefix="/api/colleges", tags=["colleges"])


class SlidingWindowRateLimiter:
    """Thread-safe per-IP sliding-window rate limiter."""

    def __init__(self, max_requests: int = 90, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            q = self._hits[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= self.max_requests:
                raise HTTPException(
                    status_code=429,
                    detail="Too many prediction requests. Please wait a moment and try again.",
                )
            q.append(now)


_predict_limiter = SlidingWindowRateLimiter(max_requests=90, window_seconds=60)
_read_limiter = SlidingWindowRateLimiter(max_requests=180, window_seconds=60)


def _client_key(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


@router.post("/predict", response_model=CollegePredictResponse)
def predict_colleges_endpoint(
    payload: CollegePredictRequest,
    request: Request,
    response: Response,
) -> dict[str, Any]:
    _predict_limiter.check(_client_key(request))
    response.headers["Cache-Control"] = "no-store"
    try:
        return predict_colleges(
            examination_code=payload.examination_code,
            crl_rank=payload.crl_rank,
            category_rank=payload.category_rank,
            category=payload.category,
            is_pwd=payload.is_pwd,
            gender=payload.gender,
            home_state=payload.home_state,
            authority=payload.authority,
            quota=payload.quota,
            preferred_branches=payload.preferred_branches,
            preferred_institute=payload.preferred_institute,
            college_types=payload.college_types,
            preferred_states=payload.preferred_states,
            counselling_year=payload.counselling_year,
            round_number=payload.round_number,
            max_fee_inr=payload.max_fee_inr,
            max_nirf_rank=payload.max_nirf_rank,
            include_unlikely=payload.include_unlikely,
            include_open_seats=payload.include_open_seats,
            sort_by=payload.sort_by,
            page=payload.page,
            page_size=payload.page_size,
            db_path=COLLEGE_DB_PATH,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/filters")
def get_filters_endpoint(
    request: Request,
    response: Response,
    examination_code: str | None = Query(None, pattern="^(jee_main|jee_adv|neet_ug)$"),
) -> dict[str, Any]:
    _read_limiter.check(_client_key(request))
    response.headers["Cache-Control"] = "public, max-age=300"
    return get_available_filters(examination_code=examination_code, db_path=COLLEGE_DB_PATH)


@router.get("/search")
def search_colleges_endpoint(
    request: Request,
    response: Response,
    q: str | None = Query(None, max_length=120),
    examination_code: str | None = Query(None, pattern="^(jee_main|jee_adv|neet_ug)$"),
    college_type: str | None = Query(None, max_length=40),
    state: str | None = Query(None, max_length=64),
    branch: str | None = Query(None, max_length=80),
    page: int = Query(1, ge=1, le=200),
    page_size: int = Query(24, ge=1, le=100),
) -> dict[str, Any]:
    _read_limiter.check(_client_key(request))
    response.headers["Cache-Control"] = "public, max-age=180"

    conditions = ["1=1"]
    params: list[Any] = []

    if q and q.strip():
        like_q = f"%{q.strip()}%"
        conditions.append("(i.name LIKE ? OR i.city LIKE ? OR i.state LIKE ? OR i.canonical_code LIKE ?)")
        params.extend([like_q, like_q, like_q, like_q])

    if college_type and college_type.upper() != "ALL":
        conditions.append("UPPER(i.college_type) = UPPER(?)")
        params.append(college_type.strip())

    if state and state.strip():
        _, st_code = normalize_state(state)
        if st_code:
            conditions.append("i.state_code = ?")
            params.append(st_code)
        else:
            conditions.append("LOWER(i.state) = LOWER(?)")
            params.append(state.strip())

    exam_exists_filter = ""
    if examination_code:
        exam_exists_filter += """
            AND EXISTS (
                SELECT 1
                FROM opening_closing_ranks ocr
                JOIN dataset_versions dv ON dv.id = ocr.version_id AND dv.status = 'published'
                JOIN examinations e ON e.id = ocr.examination_id
                WHERE ocr.institution_id = i.id AND e.code = ?
            )
        """
        params.append(examination_code)
    else:
        exam_exists_filter += """
            AND EXISTS (
                SELECT 1
                FROM opening_closing_ranks ocr
                JOIN dataset_versions dv ON dv.id = ocr.version_id AND dv.status = 'published'
                WHERE ocr.institution_id = i.id
            )
        """

    if branch and branch.strip() and branch.upper() != "ALL":
        exam_exists_filter += """
            AND EXISTS (
                SELECT 1
                FROM opening_closing_ranks ocr
                JOIN dataset_versions dv ON dv.id = ocr.version_id AND dv.status = 'published'
                JOIN academic_programmes ap ON ap.id = ocr.programme_id
                WHERE ocr.institution_id = i.id AND ap.branch_group = ?
            )
        """
        params.append(branch.strip())

    where_sql = " AND ".join(conditions) + exam_exists_filter
    offset = (page - 1) * page_size

    with get_db_connection(db_path=COLLEGE_DB_PATH, read_only=True) as conn:
        total = int(
            conn.execute(
                f"SELECT COUNT(*) AS cnt FROM institutions i WHERE {where_sql}",
                params,
            ).fetchone()["cnt"]
        )
        rows = conn.execute(
            f"""
            SELECT
                i.id,
                i.canonical_code,
                i.name,
                i.college_type,
                i.city,
                i.state,
                i.state_code,
                i.official_website,
                i.nirf_rank,
                i.nirf_year,
                i.nirf_category,
                (
                    SELECT cf.annual_tuition_fee_inr
                    FROM college_fees cf
                    WHERE cf.institution_id = i.id
                    ORDER BY cf.academic_year DESC
                    LIMIT 1
                ) AS annual_tuition_fee_inr,
                (
                    SELECT ps.median_salary_inr
                    FROM placement_statistics ps
                    WHERE ps.institution_id = i.id
                    ORDER BY ps.academic_year DESC
                    LIMIT 1
                ) AS median_salary_inr,
                (
                    SELECT COUNT(DISTINCT ocr.programme_id)
                    FROM opening_closing_ranks ocr
                    JOIN dataset_versions dv ON dv.id = ocr.version_id AND dv.status = 'published'
                    WHERE ocr.institution_id = i.id
                ) AS programme_count
            FROM institutions i
            WHERE {where_sql}
            ORDER BY CASE WHEN i.nirf_rank IS NULL THEN 1 ELSE 0 END, i.nirf_rank ASC, i.name ASC
            LIMIT ? OFFSET ?
            """,
            [*params, page_size, offset],
        ).fetchall()

        return {
            "total": total,
            "page": page,
            "page_size": page_size,
            "items": [dict(r) for r in rows],
        }


@router.get("/datasets/versions", response_model=list[DatasetVersionSummary])
def list_published_dataset_versions(
    request: Request,
    response: Response,
    examination_code: str | None = Query(None, pattern="^(jee_main|jee_adv|neet_ug)$"),
) -> list[dict[str, Any]]:
    _read_limiter.check(_client_key(request))
    response.headers["Cache-Control"] = "public, max-age=300"

    conditions = ["dv.status = 'published'", "dv.record_count > 0"]
    params: list[Any] = []
    if examination_code:
        conditions.append("e.code = ?")
        params.append(examination_code)

    with get_db_connection(db_path=COLLEGE_DB_PATH, read_only=True) as conn:
        rows = conn.execute(
            f"""
            SELECT
                dv.id,
                dv.version_tag,
                e.code AS examination_code,
                ca.code AS authority_code,
                dv.counselling_year,
                dv.round_number,
                dv.status,
                dv.record_count,
                ds.name AS source_name,
                ds.source_url,
                ds.publication_date,
                ds.last_updated_at,
                dv.published_at,
                dv.notes
            FROM dataset_versions dv
            JOIN examinations e ON e.id = dv.examination_id
            JOIN counselling_authorities ca ON ca.id = dv.authority_id
            JOIN data_sources ds ON ds.id = dv.data_source_id
            WHERE {' AND '.join(conditions)}
            ORDER BY dv.counselling_year DESC, dv.round_number DESC, dv.id DESC
            """,
            params,
        ).fetchall()
        return [dict(r) for r in rows]


@router.post("/compare")
def compare_colleges_endpoint(
    payload: CollegeCompareRequest,
    request: Request,
    response: Response,
) -> dict[str, Any]:
    _read_limiter.check(_client_key(request))
    response.headers["Cache-Control"] = "no-store"

    compared: list[dict[str, Any]] = []
    with get_db_connection(db_path=COLLEGE_DB_PATH, read_only=True) as conn:
        exam_row = conn.execute(
            "SELECT id, code, name FROM examinations WHERE code = ?",
            (payload.examination_code,),
        ).fetchone()
        if not exam_row:
            raise HTTPException(status_code=404, detail="Examination not found.")
        exam_id = int(exam_row["id"])

        for item in payload.items:
            inst = conn.execute("SELECT * FROM institutions WHERE id = ?", (item.institution_id,)).fetchone()
            if not inst:
                continue

            fee_row = conn.execute(
                """
                SELECT annual_tuition_fee_inr, total_annual_fee_inr, academic_year, fee_notes, source_url
                FROM college_fees
                WHERE institution_id = ?
                ORDER BY academic_year DESC
                LIMIT 1
                """,
                (item.institution_id,),
            ).fetchone()
            placement_row = conn.execute(
                """
                SELECT programme_level, academic_year, graduated_count, placed_count, median_salary_inr, source_url
                FROM placement_statistics
                WHERE institution_id = ?
                ORDER BY academic_year DESC
                LIMIT 1
                """,
                (item.institution_id,),
            ).fetchone()

            prog_row = None
            if item.programme_id is not None:
                prog_row = conn.execute(
                    "SELECT * FROM academic_programmes WHERE id = ?",
                    (item.programme_id,),
                ).fetchone()

            cutoff_conditions = [
                "dv.status = 'published'",
                "ocr.institution_id = ?",
                "ocr.examination_id = ?",
                "ocr.is_preparatory = 0",
                "(c.code = ? OR c.base_category = ?)",
            ]
            cutoff_params: list[Any] = [
                item.institution_id,
                exam_id,
                payload.category,
                payload.category,
            ]
            if item.programme_id is not None:
                cutoff_conditions.append("ocr.programme_id = ?")
                cutoff_params.append(item.programme_id)
            if payload.counselling_year is not None:
                cutoff_conditions.append("cy.year = ?")
                cutoff_params.append(payload.counselling_year)

            cutoffs = conn.execute(
                f"""
                SELECT
                    cy.year,
                    cr.round_number,
                    cr.round_label,
                    ca.code AS authority_code,
                    ap.name AS programme_name,
                    q.code AS quota_code,
                    c.code AS category_code,
                    sp.code AS seat_pool_code,
                    ocr.rank_type,
                    ocr.opening_rank,
                    ocr.closing_rank,
                    ds.source_url
                FROM opening_closing_ranks ocr
                JOIN dataset_versions dv ON dv.id = ocr.version_id
                JOIN data_sources ds ON ds.id = dv.data_source_id
                JOIN counselling_years cy ON cy.id = ocr.year_id
                JOIN counselling_rounds cr ON cr.id = ocr.round_id
                JOIN counselling_authorities ca ON ca.id = ocr.authority_id
                JOIN academic_programmes ap ON ap.id = ocr.programme_id
                JOIN quotas q ON q.id = ocr.quota_id
                JOIN categories c ON c.id = ocr.category_id
                JOIN seat_pools sp ON sp.id = ocr.seat_pool_id
                WHERE {' AND '.join(cutoff_conditions)}
                ORDER BY cy.year DESC, cr.round_number DESC
                LIMIT 40
                """,
                cutoff_params,
            ).fetchall()

            compared.append(
                {
                    "institution": dict(inst),
                    "programme": dict(prog_row) if prog_row else None,
                    "fees": dict(fee_row) if fee_row else None,
                    "placement": dict(placement_row) if placement_row else None,
                    "cutoffs": [dict(r) for r in cutoffs],
                }
            )

    return {
        "examination_code": payload.examination_code,
        "count": len(compared),
        "items": compared,
    }


@router.get("/{institution_id:int}/cutoffs")
def get_institution_cutoffs(
    institution_id: int,
    request: Request,
    response: Response,
    examination_code: str | None = Query(None, pattern="^(jee_main|jee_adv|neet_ug)$"),
    programme_id: int | None = Query(None, ge=1),
    category: str | None = Query(None, max_length=32),
    quota: str | None = Query(None, max_length=32),
    authority: str | None = Query(None, max_length=32),
) -> dict[str, Any]:
    _read_limiter.check(_client_key(request))
    response.headers["Cache-Control"] = "public, max-age=300"

    conditions = [
        "dv.status = 'published'",
        "ocr.institution_id = ?",
        "ocr.is_preparatory = 0",
    ]
    params: list[Any] = [institution_id]

    if examination_code:
        conditions.append("e.code = ?")
        params.append(examination_code)
    if programme_id:
        conditions.append("ocr.programme_id = ?")
        params.append(programme_id)
    if category:
        conditions.append("c.code = ?")
        params.append(category)
    if quota:
        conditions.append("q.code = ?")
        params.append(quota)
    if authority:
        conditions.append("ca.code = ?")
        params.append(authority)

    with get_db_connection(db_path=COLLEGE_DB_PATH, read_only=True) as conn:
        inst = conn.execute("SELECT id, name, college_type, city, state FROM institutions WHERE id = ?", (institution_id,)).fetchone()
        if not inst:
            raise HTTPException(status_code=404, detail="Institution not found.")

        rows = conn.execute(
            f"""
            SELECT
                e.code AS examination_code,
                ca.code AS authority_code,
                cy.year AS counselling_year,
                cr.round_number,
                cr.round_label,
                ap.id AS programme_id,
                ap.name AS programme_name,
                ap.branch_group,
                q.code AS quota_code,
                c.code AS category_code,
                sp.code AS seat_pool_code,
                ocr.rank_type,
                ocr.opening_rank,
                ocr.closing_rank,
                ocr.allotted_count,
                ds.source_url,
                ds.last_updated_at
            FROM opening_closing_ranks ocr
            JOIN dataset_versions dv ON dv.id = ocr.version_id
            JOIN data_sources ds ON ds.id = dv.data_source_id
            JOIN examinations e ON e.id = ocr.examination_id
            JOIN counselling_authorities ca ON ca.id = ocr.authority_id
            JOIN counselling_years cy ON cy.id = ocr.year_id
            JOIN counselling_rounds cr ON cr.id = ocr.round_id
            JOIN academic_programmes ap ON ap.id = ocr.programme_id
            JOIN quotas q ON q.id = ocr.quota_id
            JOIN categories c ON c.id = ocr.category_id
            JOIN seat_pools sp ON sp.id = ocr.seat_pool_id
            WHERE {' AND '.join(conditions)}
            ORDER BY cy.year DESC, cr.round_number DESC, ap.name ASC, c.id ASC
            LIMIT 500
            """,
            params,
        ).fetchall()

        return {
            "institution": dict(inst),
            "total": len(rows),
            "records": [dict(r) for r in rows],
        }


@router.get("/{institution_id:int}")
def get_institution_detail(
    institution_id: int,
    request: Request,
    response: Response,
) -> dict[str, Any]:
    _read_limiter.check(_client_key(request))
    response.headers["Cache-Control"] = "public, max-age=300"

    with get_db_connection(db_path=COLLEGE_DB_PATH, read_only=True) as conn:
        inst = conn.execute("SELECT * FROM institutions WHERE id = ?", (institution_id,)).fetchone()
        if not inst:
            raise HTTPException(status_code=404, detail="Institution not found.")

        fees = conn.execute(
            "SELECT * FROM college_fees WHERE institution_id = ? ORDER BY academic_year DESC",
            (institution_id,),
        ).fetchall()
        rankings = conn.execute(
            "SELECT * FROM institutional_rankings WHERE institution_id = ? ORDER BY year DESC, rank_value ASC",
            (institution_id,),
        ).fetchall()
        placements = conn.execute(
            "SELECT * FROM placement_statistics WHERE institution_id = ? ORDER BY academic_year DESC",
            (institution_id,),
        ).fetchall()
        programmes = conn.execute(
            """
            SELECT DISTINCT ap.id, ap.code, ap.name, ap.branch_group, ap.degree, ap.duration_years
            FROM opening_closing_ranks ocr
            JOIN dataset_versions dv ON dv.id = ocr.version_id AND dv.status = 'published'
            JOIN academic_programmes ap ON ap.id = ocr.programme_id
            WHERE ocr.institution_id = ?
            ORDER BY ap.name ASC
            """,
            (institution_id,),
        ).fetchall()

        return {
            "institution": dict(inst),
            "fees": [dict(r) for r in fees],
            "rankings": [dict(r) for r in rankings],
            "placements": [dict(r) for r in placements],
            "programmes": [dict(r) for r in programmes],
        }
