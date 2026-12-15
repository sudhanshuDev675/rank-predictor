"""Versioned dataset ingestion, verification, publication, and rollback service."""

from __future__ import annotations

import json
import sqlite3
import uuid
from dataclasses import asdict
from pathlib import Path
from typing import Any

from backend.app.college_db import get_db_connection, utc_now_iso
from backend.app.config import COLLEGE_DB_PATH
from backend.app.ingestion.normalizer import slugify_code
from backend.app.ingestion.parsers import NormalizedCutoffRecord, ParsedDatasetResult


def _get_lookup_id(conn: sqlite3.Connection, table: str, code: str) -> int | None:
    row = conn.execute(f"SELECT id FROM {table} WHERE code = ?", (code,)).fetchone()
    return int(row["id"]) if row else None


def _ensure_year(conn: sqlite3.Connection, year: int) -> int:
    conn.execute("INSERT OR IGNORE INTO counselling_years (year, is_active) VALUES (?, 1)", (year,))
    row = conn.execute("SELECT id FROM counselling_years WHERE year = ?", (year,)).fetchone()
    return int(row["id"])


def _ensure_round(
    conn: sqlite3.Connection,
    authority_id: int,
    year: int,
    round_number: int,
    *,
    is_final: bool = False,
) -> int:
    label = f"Round {round_number}" if round_number <= 6 else f"Stray / Special Round {round_number}"
    conn.execute(
        """
        INSERT INTO counselling_rounds (authority_id, year, round_number, round_label, is_final_round)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(authority_id, year, round_number) DO UPDATE SET
            is_final_round = MAX(counselling_rounds.is_final_round, excluded.is_final_round)
        """,
        (authority_id, year, round_number, label, 1 if is_final else 0),
    )
    row = conn.execute(
        "SELECT id FROM counselling_rounds WHERE authority_id = ? AND year = ? AND round_number = ?",
        (authority_id, year, round_number),
    ).fetchone()
    return int(row["id"])


def _ensure_institution(
    conn: sqlite3.Connection,
    rec: NormalizedCutoffRecord,
    now_iso: str,
) -> int:
    existing = conn.execute(
        "SELECT id, city, state, state_code, official_website, nirf_rank FROM institutions WHERE canonical_code = ?",
        (rec.institute_code,),
    ).fetchone()
    if existing:
        updates = []
        params: list[Any] = []
        if not existing["city"] and rec.city:
            updates.append("city = ?")
            params.append(rec.city)
        if not existing["state"] and rec.state:
            updates.append("state = ?")
            params.append(rec.state)
        if not existing["state_code"] and rec.state_code:
            updates.append("state_code = ?")
            params.append(rec.state_code)
        if not existing["official_website"] and rec.official_website:
            updates.append("official_website = ?")
            params.append(rec.official_website)
        if not existing["nirf_rank"] and rec.nirf_rank:
            updates.append("nirf_rank = ?")
            params.append(rec.nirf_rank)
        if updates:
            updates.append("updated_at = ?")
            params.append(now_iso)
            params.append(int(existing["id"]))
            conn.execute(f"UPDATE institutions SET {', '.join(updates)} WHERE id = ?", params)
        return int(existing["id"])

    conn.execute(
        """
        INSERT INTO institutions (
            canonical_code, name, short_name, college_type, city, state, state_code,
            official_website, nirf_rank, nirf_year, nirf_category, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)
        """,
        (
            rec.institute_code,
            rec.institute_name,
            rec.institute_name[:80],
            rec.college_type,
            rec.city,
            rec.state,
            rec.state_code,
            rec.official_website,
            rec.nirf_rank,
            now_iso,
            now_iso,
        ),
    )
    row = conn.execute(
        "SELECT id FROM institutions WHERE canonical_code = ?", (rec.institute_code,)
    ).fetchone()
    return int(row["id"])


def _ensure_programme(conn: sqlite3.Connection, rec: NormalizedCutoffRecord) -> int:
    conn.execute(
        """
        INSERT OR IGNORE INTO academic_programmes (code, name, branch_group, degree, duration_years)
        VALUES (?, ?, ?, ?, ?)
        """,
        (rec.programme_code, rec.programme_name, rec.branch_group, rec.degree, rec.duration_years),
    )
    row = conn.execute(
        "SELECT id FROM academic_programmes WHERE code = ?", (rec.programme_code,)
    ).fetchone()
    return int(row["id"])


def _ensure_quota(conn: sqlite3.Connection, quota_code: str) -> int:
    qid = _get_lookup_id(conn, "quotas", quota_code)
    if qid is not None:
        return qid
    conn.execute(
        "INSERT OR IGNORE INTO quotas (code, label, description) VALUES (?, ?, ?)",
        (quota_code, quota_code, f"Counselling quota {quota_code}"),
    )
    return int(_get_lookup_id(conn, "quotas", quota_code))


def ingest_parsed_dataset(
    parsed: ParsedDatasetResult,
    *,
    examination_code: str,
    authority_code: str,
    counselling_year: int,
    round_number: int,
    source_name: str,
    source_url: str,
    publication_date: str | None = None,
    filename: str = "upload",
    imported_by: str = "admin",
    publish_immediately: bool = False,
    is_final_round: bool = False,
    notes: str | None = None,
    db_path: Path = COLLEGE_DB_PATH,
) -> dict[str, Any]:
    """Store parsed dataset records as a versioned dataset (draft/pending_review or published)."""
    now_iso = utc_now_iso()
    version_tag = (
        f"{examination_code}_{authority_code.lower()}_{counselling_year}_r{round_number}_{uuid.uuid4().hex[:8]}"
    )

    with get_db_connection(db_path=db_path) as conn:
        exam_id = _get_lookup_id(conn, "examinations", examination_code)
        auth_id = _get_lookup_id(conn, "counselling_authorities", authority_code)
        if exam_id is None:
            raise ValueError(f"Unknown examination '{examination_code}'.")
        if auth_id is None:
            raise ValueError(f"Unknown counselling authority '{authority_code}'.")

        cur = conn.execute(
            """
            INSERT INTO data_sources (name, authority_code, source_url, publication_date, last_updated_at, notes)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (source_name, authority_code, source_url, publication_date, now_iso, notes),
        )
        source_id = int(cur.lastrowid)

        status = "published" if publish_immediately else "draft"
        published_at = now_iso if publish_immediately else None
        cur = conn.execute(
            """
            INSERT INTO dataset_versions (
                version_tag, authority_id, examination_id, counselling_year, round_number,
                data_source_id, status, record_count, published_at, created_at, notes
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
            """,
            (
                version_tag,
                auth_id,
                exam_id,
                counselling_year,
                round_number,
                source_id,
                status,
                published_at,
                now_iso,
                notes,
            ),
        )
        version_id = int(cur.lastrowid)

        inserted = 0
        db_dups = 0
        inst_cache: dict[str, int] = {}
        prog_cache: dict[str, int] = {}
        year_cache: dict[int, int] = {}
        round_cache: dict[tuple[int, int, int], int] = {}
        cat_cache: dict[str, int] = {
            r["code"]: int(r["id"]) for r in conn.execute("SELECT id, code FROM categories").fetchall()
        }
        pool_cache: dict[str, int] = {
            r["code"]: int(r["id"]) for r in conn.execute("SELECT id, code FROM seat_pools").fetchall()
        }
        exam_cache: dict[str, int] = {
            r["code"]: int(r["id"]) for r in conn.execute("SELECT id, code FROM examinations").fetchall()
        }
        auth_cache: dict[str, int] = {
            r["code"]: int(r["id"]) for r in conn.execute("SELECT id, code FROM counselling_authorities").fetchall()
        }

        ocr_rows: list[tuple[Any, ...]] = []
        for rec in parsed.valid_records:
            rec_exam_id = exam_cache.get(rec.examination_code, exam_id)
            rec_auth_id = auth_cache.get(rec.authority_code, auth_id)

            inst_id = inst_cache.get(rec.institute_code)
            if inst_id is None:
                inst_id = _ensure_institution(conn, rec, now_iso)
                inst_cache[rec.institute_code] = inst_id

            prog_id = prog_cache.get(rec.programme_code)
            if prog_id is None:
                prog_id = _ensure_programme(conn, rec)
                prog_cache[rec.programme_code] = prog_id

            yr_id = year_cache.get(rec.year)
            if yr_id is None:
                yr_id = _ensure_year(conn, rec.year)
                year_cache[rec.year] = yr_id

            rnd_key = (rec_auth_id, rec.year, rec.round_number)
            rnd_id = round_cache.get(rnd_key)
            if rnd_id is None:
                rnd_id = _ensure_round(conn, rec_auth_id, rec.year, rec.round_number, is_final=is_final_round)
                round_cache[rnd_key] = rnd_id

            cat_id = cat_cache.get(rec.category_code)
            if cat_id is None:
                conn.execute(
                    "INSERT OR IGNORE INTO categories (code, base_category, is_pwd, label) VALUES (?, ?, ?, ?)",
                    (rec.category_code, rec.base_category, rec.is_pwd, rec.category_code),
                )
                cat_id = int(_get_lookup_id(conn, "categories", rec.category_code))
                cat_cache[rec.category_code] = cat_id

            quota_id = _ensure_quota(conn, rec.quota_code)
            pool_id = pool_cache.get(rec.seat_pool_code, pool_cache["Gender-Neutral"])

            if rec.annual_tuition_fee_inr:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO college_fees (
                        institution_id, programme_group, academic_year,
                        annual_tuition_fee_inr, total_annual_fee_inr, fee_notes, source_url, last_updated_at
                    )
                    VALUES (?, ?, ?, ?, ?, NULL, ?, ?)
                    """,
                    (
                        inst_id,
                        rec.branch_group,
                        rec.year,
                        rec.annual_tuition_fee_inr,
                        rec.annual_tuition_fee_inr,
                        source_url,
                        now_iso,
                    ),
                )

            ocr_rows.append(
                (
                    version_id,
                    rec_exam_id,
                    rec_auth_id,
                    inst_id,
                    prog_id,
                    yr_id,
                    rnd_id,
                    cat_id,
                    quota_id,
                    pool_id,
                    rec.rank_type,
                    rec.is_preparatory,
                    rec.opening_rank,
                    rec.closing_rank,
                    rec.allotted_count,
                )
            )

        for row_tuple in ocr_rows:
            cur = conn.execute(
                """
                INSERT OR IGNORE INTO opening_closing_ranks (
                    version_id, examination_id, authority_id, institution_id, programme_id,
                    year_id, round_id, category_id, quota_id, seat_pool_id,
                    rank_type, is_preparatory, opening_rank, closing_rank, allotted_count
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                row_tuple,
            )
            if cur.rowcount == 1:
                inserted += 1
            else:
                db_dups += 1

        conn.execute(
            "UPDATE dataset_versions SET record_count = ? WHERE id = ?",
            (inserted, version_id),
        )

        preview_items = [asdict(r) for r in parsed.valid_records[:25]]
        log_status = "published" if publish_immediately else "pending_review"
        verified_at = now_iso if publish_immediately else None
        cur = conn.execute(
            """
            INSERT INTO dataset_import_logs (
                version_id, filename, file_format, source_url,
                total_rows, inserted_rows, duplicate_rows, invalid_rows,
                errors_json, preview_json, imported_by, status, created_at, verified_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                version_id,
                filename,
                parsed.file_format,
                source_url,
                parsed.total_rows,
                inserted,
                parsed.duplicate_rows + db_dups,
                parsed.invalid_rows,
                json.dumps(parsed.errors[:50]),
                json.dumps(preview_items),
                imported_by,
                log_status,
                now_iso,
                verified_at,
            ),
        )
        log_id = int(cur.lastrowid)
        conn.commit()

    return {
        "import_log_id": log_id,
        "version_id": version_id,
        "version_tag": version_tag,
        "status": log_status,
        "file_format": parsed.file_format,
        "total_rows": parsed.total_rows,
        "inserted_rows": inserted,
        "duplicate_rows": parsed.duplicate_rows + db_dups,
        "invalid_rows": parsed.invalid_rows,
        "errors": parsed.errors[:50],
        "preview": preview_items,
    }


def publish_dataset_version(version_id: int, db_path: Path = COLLEGE_DB_PATH) -> dict[str, Any]:
    now_iso = utc_now_iso()
    with get_db_connection(db_path=db_path) as conn:
        row = conn.execute("SELECT id, version_tag, status, record_count FROM dataset_versions WHERE id = ?", (version_id,)).fetchone()
        if not row:
            raise ValueError(f"Dataset version {version_id} not found.")
        conn.execute(
            "UPDATE dataset_versions SET status = 'published', published_at = ? WHERE id = ?",
            (now_iso, version_id),
        )
        conn.execute(
            "UPDATE dataset_import_logs SET status = 'published', verified_at = ? WHERE version_id = ?",
            (now_iso, version_id),
        )
        conn.commit()
        return {
            "version_id": version_id,
            "version_tag": row["version_tag"],
            "status": "published",
            "record_count": int(row["record_count"]),
            "published_at": now_iso,
        }


def rollback_dataset_version(version_id: int, db_path: Path = COLLEGE_DB_PATH) -> dict[str, Any]:
    now_iso = utc_now_iso()
    with get_db_connection(db_path=db_path) as conn:
        row = conn.execute("SELECT id, version_tag, status, record_count FROM dataset_versions WHERE id = ?", (version_id,)).fetchone()
        if not row:
            raise ValueError(f"Dataset version {version_id} not found.")
        conn.execute(
            "UPDATE dataset_versions SET status = 'rolled_back' WHERE id = ?",
            (version_id,),
        )
        conn.execute(
            "UPDATE dataset_import_logs SET status = 'rolled_back', verified_at = ? WHERE version_id = ?",
            (now_iso, version_id),
        )
        conn.commit()
        return {
            "version_id": version_id,
            "version_tag": row["version_tag"],
            "status": "rolled_back",
            "record_count": int(row["record_count"]),
        }
