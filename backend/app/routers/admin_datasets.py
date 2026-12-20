"""Admin endpoints for uploading, verifying, publishing, and rolling back college datasets."""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from pydantic import BaseModel, Field

from backend.app.auth import require_admin
from backend.app.college_db import get_db_connection, utc_now_iso
from backend.app.college_schemas import FeeUpsertPayload, InstitutionUpdatePayload
from backend.app.config import COLLEGE_DB_PATH
from backend.app.ingestion.normalizer import normalize_state

router = APIRouter(
    prefix="/api/admin/datasets",
    tags=["admin-datasets"],
    dependencies=[Depends(require_admin)],
)


class RoundUpsertPayload(BaseModel):
    authority_code: str = Field(..., min_length=2, max_length=24)
    year: int = Field(..., ge=2020, le=2030)
    round_number: int = Field(..., ge=1, le=12)
    round_label: str = Field(..., min_length=2, max_length=80)
    is_final_round: bool = False
    is_active_year: bool = True


@router.get("/versions")
def list_dataset_versions_admin() -> list[dict[str, Any]]:
    with get_db_connection(db_path=COLLEGE_DB_PATH, read_only=True) as conn:
        rows = conn.execute(
            """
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
                dv.created_at,
                dv.notes,
                dil.id AS import_log_id,
                dil.filename,
                dil.file_format,
                dil.total_rows,
                dil.inserted_rows,
                dil.duplicate_rows,
                dil.invalid_rows,
                dil.status AS import_status,
                dil.verified_at
            FROM dataset_versions dv
            JOIN examinations e ON e.id = dv.examination_id
            JOIN counselling_authorities ca ON ca.id = dv.authority_id
            JOIN data_sources ds ON ds.id = dv.data_source_id
            LEFT JOIN dataset_import_logs dil ON dil.version_id = dv.id
            ORDER BY dv.id DESC
            """
        ).fetchall()
        return [dict(r) for r in rows]


@router.post("/upload")
async def upload_dataset(
    file: UploadFile = File(...),
    examination_code: str = Form(..., pattern="^(jee_main|jee_adv|neet_ug)$"),
    authority_code: str = Form(..., pattern="^(JOSAA|CSAB|MCC|STATE_MEDICAL)$"),
    counselling_year: int = Form(..., ge=2020, le=2030),
    round_number: int = Form(..., ge=1, le=12),
    source_name: str = Form(..., min_length=3, max_length=200),
    source_url: str = Form(..., min_length=4, max_length=500),
    publication_date: str | None = Form(None),
    is_final_round: bool = Form(False),
    notes: str | None = Form(None),
) -> dict[str, Any]:
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(raw) > 25 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Uploaded file exceeds 25 MB limit.")

    filename = file.filename or "dataset.csv"
    from backend.app.ingestion.parsers import parse_uploaded_dataset
    from backend.app.ingestion.service import ingest_parsed_dataset

    try:
        parsed = parse_uploaded_dataset(
            filename,
            raw,
            default_exam=examination_code,
            default_authority=authority_code,
            default_year=counselling_year,
            default_round=round_number,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not parsed.valid_records:
        return {
            "import_log_id": None,
            "version_id": None,
            "version_tag": None,
            "status": "rejected_no_valid_rows",
            "file_format": parsed.file_format,
            "total_rows": parsed.total_rows,
            "inserted_rows": 0,
            "duplicate_rows": parsed.duplicate_rows,
            "invalid_rows": parsed.invalid_rows,
            "errors": parsed.errors[:50],
            "preview": [],
        }

    # Always save as draft / pending_review so human verification is mandatory before publishing.
    return ingest_parsed_dataset(
        parsed,
        examination_code=examination_code,
        authority_code=authority_code,
        counselling_year=counselling_year,
        round_number=round_number,
        source_name=source_name.strip(),
        source_url=source_url.strip(),
        publication_date=publication_date.strip() if publication_date else None,
        filename=filename,
        imported_by="admin",
        publish_immediately=False,
        is_final_round=is_final_round,
        notes=notes.strip() if notes else None,
        db_path=COLLEGE_DB_PATH,
    )


@router.get("/versions/{version_id:int}/preview")
def preview_dataset_version(version_id: int) -> dict[str, Any]:
    with get_db_connection(db_path=COLLEGE_DB_PATH, read_only=True) as conn:
        dv = conn.execute(
            """
            SELECT
                dv.id, dv.version_tag, e.code AS examination_code, ca.code AS authority_code,
                dv.counselling_year, dv.round_number, dv.status, dv.record_count,
                ds.name AS source_name, ds.source_url, ds.publication_date, dv.created_at, dv.published_at,
                dil.filename, dil.file_format, dil.total_rows, dil.inserted_rows,
                dil.duplicate_rows, dil.invalid_rows, dil.errors_json, dil.preview_json
            FROM dataset_versions dv
            JOIN examinations e ON e.id = dv.examination_id
            JOIN counselling_authorities ca ON ca.id = dv.authority_id
            JOIN data_sources ds ON ds.id = dv.data_source_id
            LEFT JOIN dataset_import_logs dil ON dil.version_id = dv.id
            WHERE dv.id = ?
            """,
            (version_id,),
        ).fetchone()
        if not dv:
            raise HTTPException(status_code=404, detail="Dataset version not found.")

        data = dict(dv)
        data["errors"] = json.loads(data.pop("errors_json", None) or "[]")
        data["preview"] = json.loads(data.pop("preview_json", None) or "[]")
        return data


@router.post("/versions/{version_id:int}/publish")
def publish_dataset_endpoint(version_id: int) -> dict[str, Any]:
    from backend.app.ingestion.service import publish_dataset_version

    try:
        return publish_dataset_version(version_id, db_path=COLLEGE_DB_PATH)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/versions/{version_id:int}/rollback")
def rollback_dataset_endpoint(version_id: int) -> dict[str, Any]:
    from backend.app.ingestion.service import rollback_dataset_version

    try:
        return rollback_dataset_version(version_id, db_path=COLLEGE_DB_PATH)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/institutions")
def list_institutions_admin(
    q: str | None = Query(None, max_length=120),
    college_type: str | None = Query(None, max_length=40),
    page: int = Query(1, ge=1, le=200),
    page_size: int = Query(25, ge=1, le=100),
) -> dict[str, Any]:
    conditions = ["1=1"]
    params: list[Any] = []
    if q and q.strip():
        like = f"%{q.strip()}%"
        conditions.append("(i.name LIKE ? OR i.city LIKE ? OR i.state LIKE ? OR i.canonical_code LIKE ?)")
        params.extend([like, like, like, like])
    if college_type and college_type.upper() != "ALL":
        conditions.append("UPPER(i.college_type) = UPPER(?)")
        params.append(college_type.strip())

    where_sql = " AND ".join(conditions)
    offset = (page - 1) * page_size
    with get_db_connection(db_path=COLLEGE_DB_PATH, read_only=True) as conn:
        total = int(conn.execute(f"SELECT COUNT(*) AS cnt FROM institutions i WHERE {where_sql}", params).fetchone()["cnt"])
        rows = conn.execute(
            f"""
            SELECT
                i.*,
                (
                    SELECT cf.annual_tuition_fee_inr
                    FROM college_fees cf
                    WHERE cf.institution_id = i.id
                    ORDER BY cf.academic_year DESC
                    LIMIT 1
                ) AS annual_tuition_fee_inr
            FROM institutions i
            WHERE {where_sql}
            ORDER BY CASE WHEN i.nirf_rank IS NULL THEN 1 ELSE 0 END, i.nirf_rank ASC, i.name ASC
            LIMIT ? OFFSET ?
            """,
            [*params, page_size, offset],
        ).fetchall()
        return {"total": total, "page": page, "page_size": page_size, "items": [dict(r) for r in rows]}


@router.patch("/institutions/{institution_id:int}")
def update_institution_admin(institution_id: int, payload: InstitutionUpdatePayload) -> dict[str, Any]:
    updates: list[str] = []
    params: list[Any] = []
    now_iso = utc_now_iso()

    if payload.name is not None:
        updates.append("name = ?")
        params.append(payload.name.strip())
    if payload.college_type is not None:
        updates.append("college_type = ?")
        params.append(payload.college_type.strip())
    if payload.city is not None:
        updates.append("city = ?")
        params.append(payload.city.strip() or None)
    if payload.state is not None:
        st_name, st_code = normalize_state(payload.state)
        updates.append("state = ?")
        params.append(st_name or payload.state.strip() or None)
        updates.append("state_code = ?")
        params.append(st_code)
    if payload.official_website is not None:
        updates.append("official_website = ?")
        params.append(payload.official_website.strip() or None)
    if payload.nirf_rank is not None:
        updates.append("nirf_rank = ?")
        params.append(payload.nirf_rank)
    if payload.nirf_year is not None:
        updates.append("nirf_year = ?")
        params.append(payload.nirf_year)
    if payload.nirf_category is not None:
        updates.append("nirf_category = ?")
        params.append(payload.nirf_category.strip() or None)

    if not updates:
        raise HTTPException(status_code=400, detail="No fields supplied for update.")

    updates.append("updated_at = ?")
    params.append(now_iso)
    params.append(institution_id)

    with get_db_connection(db_path=COLLEGE_DB_PATH) as conn:
        existing = conn.execute("SELECT id FROM institutions WHERE id = ?", (institution_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Institution not found.")
        conn.execute(f"UPDATE institutions SET {', '.join(updates)} WHERE id = ?", params)
        if payload.nirf_rank is not None and payload.nirf_year is not None:
            conn.execute(
                """
                INSERT INTO institutional_rankings (
                    institution_id, framework, category, year, rank_value, score, source_url, last_updated_at
                )
                VALUES (?, 'NIRF', ?, ?, ?, NULL, 'https://www.nirfindia.org/', ?)
                ON CONFLICT(institution_id, framework, category, year) DO UPDATE SET
                    rank_value = excluded.rank_value,
                    last_updated_at = excluded.last_updated_at
                """,
                (
                    institution_id,
                    payload.nirf_category or "Overall",
                    payload.nirf_year,
                    payload.nirf_rank,
                    now_iso,
                ),
            )
        conn.commit()
        updated = conn.execute("SELECT * FROM institutions WHERE id = ?", (institution_id,)).fetchone()
        return dict(updated)


@router.post("/institutions/{institution_id:int}/fees")
def upsert_institution_fee_admin(institution_id: int, payload: FeeUpsertPayload) -> dict[str, Any]:
    now_iso = utc_now_iso()
    with get_db_connection(db_path=COLLEGE_DB_PATH) as conn:
        existing = conn.execute("SELECT id FROM institutions WHERE id = ?", (institution_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Institution not found.")
        conn.execute(
            """
            INSERT INTO college_fees (
                institution_id, programme_group, academic_year, annual_tuition_fee_inr,
                total_annual_fee_inr, fee_notes, source_url, last_updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(institution_id, programme_group, academic_year) DO UPDATE SET
                annual_tuition_fee_inr = excluded.annual_tuition_fee_inr,
                total_annual_fee_inr = excluded.total_annual_fee_inr,
                fee_notes = excluded.fee_notes,
                source_url = excluded.source_url,
                last_updated_at = excluded.last_updated_at
            """,
            (
                institution_id,
                payload.programme_group.strip(),
                payload.academic_year,
                payload.annual_tuition_fee_inr,
                payload.total_annual_fee_inr,
                payload.fee_notes.strip() if payload.fee_notes else None,
                payload.source_url.strip(),
                now_iso,
            ),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM college_fees WHERE institution_id = ? AND programme_group = ? AND academic_year = ?",
            (institution_id, payload.programme_group.strip(), payload.academic_year),
        ).fetchone()
        return dict(row)


@router.get("/rounds")
def list_rounds_admin() -> dict[str, Any]:
    with get_db_connection(db_path=COLLEGE_DB_PATH, read_only=True) as conn:
        years = [dict(r) for r in conn.execute("SELECT * FROM counselling_years ORDER BY year DESC").fetchall()]
        rounds = [
            dict(r)
            for r in conn.execute(
                """
                SELECT cr.*, ca.code AS authority_code, ca.name AS authority_name
                FROM counselling_rounds cr
                JOIN counselling_authorities ca ON ca.id = cr.authority_id
                ORDER BY cr.year DESC, ca.code ASC, cr.round_number ASC
                """
            ).fetchall()
        ]
        return {"years": years, "rounds": rounds}


@router.post("/rounds")
def upsert_round_admin(payload: RoundUpsertPayload) -> dict[str, Any]:
    with get_db_connection(db_path=COLLEGE_DB_PATH) as conn:
        auth = conn.execute(
            "SELECT id FROM counselling_authorities WHERE code = ?",
            (payload.authority_code.upper(),),
        ).fetchone()
        if not auth:
            raise HTTPException(status_code=404, detail=f"Unknown authority '{payload.authority_code}'.")
        conn.execute(
            """
            INSERT INTO counselling_years (year, is_active)
            VALUES (?, ?)
            ON CONFLICT(year) DO UPDATE SET is_active = excluded.is_active
            """,
            (payload.year, 1 if payload.is_active_year else 0),
        )
        conn.execute(
            """
            INSERT INTO counselling_rounds (authority_id, year, round_number, round_label, is_final_round)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(authority_id, year, round_number) DO UPDATE SET
                round_label = excluded.round_label,
                is_final_round = excluded.is_final_round
            """,
            (
                int(auth["id"]),
                payload.year,
                payload.round_number,
                payload.round_label.strip(),
                1 if payload.is_final_round else 0,
            ),
        )
        conn.commit()
        row = conn.execute(
            """
            SELECT cr.*, ca.code AS authority_code
            FROM counselling_rounds cr
            JOIN counselling_authorities ca ON ca.id = cr.authority_id
            WHERE cr.authority_id = ? AND cr.year = ? AND cr.round_number = ?
            """,
            (int(auth["id"]), payload.year, payload.round_number),
        ).fetchone()
        return dict(row)
