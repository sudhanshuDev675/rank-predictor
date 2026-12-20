"""Deterministic, transparent rank-based college predictor engine."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

from backend.app.college_db import get_db_connection
from backend.app.config import COLLEGE_DB_PATH
from backend.app.ingestion.normalizer import HOME_STATE_NIT_FALLBACK, normalize_state


@dataclass(frozen=True)
class ClassificationThresholds:
    """Configurable historical cutoff ratio thresholds (lower numerical rank = better)."""

    safe_max_ratio: float = 0.90
    moderate_max_ratio: float = 1.06
    ambitious_max_ratio: float = 1.25


DEFAULT_THRESHOLDS = ClassificationThresholds()

CLASSIFICATION_ORDER = {
    "Safe": 1,
    "Moderate": 2,
    "Ambitious": 3,
    "Unlikely": 4,
    "Insufficient Data": 5,
}


def classify_rank_chance(
    user_rank: int,
    closing_rank: int,
    opening_rank: int,
    hist_closings: list[int],
    thresholds: ClassificationThresholds = DEFAULT_THRESHOLDS,
    *,
    distinct_years: int | None = None,
) -> tuple[str, str]:
    """Deterministically classify admission likelihood against comparable multi-year closing ranks."""
    if user_rank < 1 or closing_rank < 1:
        return "Insufficient Data", "Historical closing rank record is unavailable."

    recent_hist = [c for c in hist_closings if c > 0]
    hist_min = min(recent_hist) if recent_hist else closing_rank
    hist_max = max(recent_hist) if recent_hist else closing_rank
    year_count = distinct_years if distinct_years is not None else len(recent_hist)
    hist_span_note = (
        f" Multi-year range: #{hist_min:,}–#{hist_max:,} across {year_count} published counselling year(s)."
        if year_count > 1
        else ""
    )

    ratio = user_rank / closing_rank
    headroom = closing_rank - user_rank
    opening_note = (
        f"; within historical Opening Rank #{opening_rank:,}"
        if opening_rank > 0 and user_rank <= opening_rank
        else ""
    )

    # Strict Safe criteria: MUST maintain closing-rank headroom AND stay within the tightest
    # comparable multi-year closing rank — never label Safe solely from opening_rank.
    comparable_floor = min(closing_rank, hist_min) if year_count >= 2 else closing_rank
    meets_multiyear_floor = user_rank <= comparable_floor if year_count >= 2 else True
    if ratio <= thresholds.safe_max_ratio and meets_multiyear_floor:
        return (
            "Safe",
            f"Rank #{user_rank:,} is comfortably within Closing Rank #{closing_rank:,} (+{headroom:,} margin{opening_note}).{hist_span_note}",
        )

    # Moderate criteria: within latest closing rank (even if tighter than safe headroom or opening-rank edge),
    # within moderate margin, or within comparable multi-year closing variation (guarded against extreme outliers).
    multiyear_moderate_ok = (
        year_count >= 2
        and user_rank <= hist_max
        and ratio <= thresholds.ambitious_max_ratio
    )
    if user_rank <= closing_rank or ratio <= thresholds.moderate_max_ratio or multiyear_moderate_ok:
        if user_rank <= closing_rank and year_count >= 2 and user_rank > hist_min:
            relation = (
                f"within Closing Rank #{closing_rank:,}, though tighter prior cycles closed at #{hist_min:,}"
            )
        elif user_rank <= closing_rank:
            relation = (
                f"within Closing Rank #{closing_rank:,} (close to cutoff margin{opening_note})"
            )
        else:
            relation = (
                f"{user_rank - closing_rank:,} ranks beyond Closing #{closing_rank:,} "
                f"(within multi-year variation)"
            )
        return (
            "Moderate",
            f"Rank #{user_rank:,} is {relation}.{hist_span_note}",
        )

    upper_ambitious = max(
        int(round(closing_rank * thresholds.ambitious_max_ratio)),
        min(int(round(hist_max * 1.05)), int(round(closing_rank * 1.50))),
    )
    if user_rank <= upper_ambitious:
        return (
            "Ambitious",
            f"Rank #{user_rank:,} is {user_rank - closing_rank:,} ranks outside Closing #{closing_rank:,} (reach option based on historical variation).{hist_span_note}",
        )

    return (
        "Unlikely",
        f"Rank #{user_rank:,} is substantially outside Closing #{closing_rank:,} ({user_rank - closing_rank:,} ranks beyond cutoff).{hist_span_note}",
    )


def get_available_filters(
    examination_code: str | None = None,
    db_path: Path = COLLEGE_DB_PATH,
) -> dict[str, Any]:
    """Return distinct filter options available in published official datasets."""
    with get_db_connection(db_path=db_path, read_only=True) as conn:
        exam_filter = ""
        params: list[Any] = []
        if examination_code:
            exam_filter = "AND e.code = ?"
            params.append(examination_code)

        years = [
            int(r["year"])
            for r in conn.execute(
                f"""
                SELECT DISTINCT cy.year
                FROM opening_closing_ranks ocr
                JOIN dataset_versions dv ON dv.id = ocr.version_id AND dv.status = 'published'
                JOIN examinations e ON e.id = ocr.examination_id
                JOIN counselling_years cy ON cy.id = ocr.year_id
                WHERE 1=1 {exam_filter}
                ORDER BY cy.year DESC
                """,
                params,
            ).fetchall()
        ]

        authorities = [
            dict(r)
            for r in conn.execute(
                f"""
                SELECT DISTINCT ca.code, ca.name, ca.official_url
                FROM opening_closing_ranks ocr
                JOIN dataset_versions dv ON dv.id = ocr.version_id AND dv.status = 'published'
                JOIN examinations e ON e.id = ocr.examination_id
                JOIN counselling_authorities ca ON ca.id = ocr.authority_id
                WHERE 1=1 {exam_filter}
                ORDER BY ca.code
                """,
                params,
            ).fetchall()
        ]

        rounds_rows = conn.execute(
            f"""
            SELECT DISTINCT ca.code AS authority_code, cr.year, cr.round_number, cr.round_label, cr.is_final_round
            FROM opening_closing_ranks ocr
            JOIN dataset_versions dv ON dv.id = ocr.version_id AND dv.status = 'published'
            JOIN examinations e ON e.id = ocr.examination_id
            JOIN counselling_authorities ca ON ca.id = ocr.authority_id
            JOIN counselling_rounds cr ON cr.id = ocr.round_id
            WHERE 1=1 {exam_filter}
            ORDER BY cr.year DESC, ca.code, cr.round_number
            """,
            params,
        ).fetchall()

        college_types = [
            r["college_type"]
            for r in conn.execute(
                f"""
                SELECT DISTINCT i.college_type
                FROM opening_closing_ranks ocr
                JOIN dataset_versions dv ON dv.id = ocr.version_id AND dv.status = 'published'
                JOIN examinations e ON e.id = ocr.examination_id
                JOIN institutions i ON i.id = ocr.institution_id
                WHERE 1=1 {exam_filter}
                ORDER BY i.college_type
                """,
                params,
            ).fetchall()
        ]

        states = [
            {"state": r["state"], "state_code": r["state_code"]}
            for r in conn.execute(
                f"""
                SELECT DISTINCT i.state, i.state_code
                FROM opening_closing_ranks ocr
                JOIN dataset_versions dv ON dv.id = ocr.version_id AND dv.status = 'published'
                JOIN examinations e ON e.id = ocr.examination_id
                JOIN institutions i ON i.id = ocr.institution_id
                WHERE i.state IS NOT NULL {exam_filter}
                ORDER BY i.state
                """,
                params,
            ).fetchall()
        ]

        branches = [
            r["branch_group"]
            for r in conn.execute(
                f"""
                SELECT DISTINCT ap.branch_group
                FROM opening_closing_ranks ocr
                JOIN dataset_versions dv ON dv.id = ocr.version_id AND dv.status = 'published'
                JOIN examinations e ON e.id = ocr.examination_id
                JOIN academic_programmes ap ON ap.id = ocr.programme_id
                WHERE 1=1 {exam_filter}
                ORDER BY ap.branch_group
                """,
                params,
            ).fetchall()
        ]

        quotas = [
            dict(r)
            for r in conn.execute(
                f"""
                SELECT DISTINCT q.code, q.label
                FROM opening_closing_ranks ocr
                JOIN dataset_versions dv ON dv.id = ocr.version_id AND dv.status = 'published'
                JOIN examinations e ON e.id = ocr.examination_id
                JOIN quotas q ON q.id = ocr.quota_id
                WHERE 1=1 {exam_filter}
                ORDER BY q.code
                """,
                params,
            ).fetchall()
        ]

        categories = [
            dict(r)
            for r in conn.execute(
                f"""
                SELECT DISTINCT c.code, c.base_category, c.is_pwd, c.label
                FROM opening_closing_ranks ocr
                JOIN dataset_versions dv ON dv.id = ocr.version_id AND dv.status = 'published'
                JOIN examinations e ON e.id = ocr.examination_id
                JOIN categories c ON c.id = ocr.category_id
                WHERE 1=1 {exam_filter}
                ORDER BY c.id
                """,
                params,
            ).fetchall()
        ]

        return {
            "years": years,
            "authorities": authorities,
            "rounds": [dict(r) for r in rounds_rows],
            "college_types": college_types,
            "states": states,
            "branches": branches,
            "quotas": quotas,
            "categories": categories,
        }


def predict_colleges(
    *,
    examination_code: str,
    crl_rank: int | None = None,
    category_rank: int | None = None,
    category: str = "OPEN",
    is_pwd: bool = False,
    gender: str = "Gender-Neutral",
    home_state: str | None = None,
    authority: str | None = None,
    quota: str | None = None,
    preferred_branches: list[str] | None = None,
    preferred_institute: str | None = None,
    college_types: list[str] | None = None,
    preferred_states: list[str] | None = None,
    counselling_year: int | None = None,
    round_number: int | None = None,
    max_fee_inr: int | None = None,
    max_nirf_rank: int | None = None,
    include_unlikely: bool = False,
    include_open_seats: bool = True,
    sort_by: str = "likelihood",
    page: int = 1,
    page_size: int = 40,
    thresholds: ClassificationThresholds = DEFAULT_THRESHOLDS,
    db_path: Path = COLLEGE_DB_PATH,
) -> dict[str, Any]:
    """Query verified published cutoffs using exam-specific eligibility rules."""
    base_cat = category.strip().upper()
    if base_cat == "GEN":
        base_cat = "OPEN"
    elif base_cat == "GEN-EWS":
        base_cat = "EWS"
    cat_code = f"{base_cat} (PwD)" if is_pwd else base_cat

    home_state_name, home_state_code = normalize_state(home_state)
    nit_home_state_code = (
        HOME_STATE_NIT_FALLBACK.get(home_state_code, home_state_code) if home_state_code else None
    )

    notices: list[str] = []

    with get_db_connection(db_path=db_path, read_only=True) as conn:
        exam_row = conn.execute("SELECT id, name FROM examinations WHERE code = ?", (examination_code,)).fetchone()
        if not exam_row:
            raise ValueError(f"Unknown examination '{examination_code}'.")
        exam_id = int(exam_row["id"])

        # Precompute available published (authority_id, year, year_id, round_number, round_id) tuples cleanly (<1ms)
        round_rows = conn.execute(
            """
            SELECT cr.authority_id, cy.id AS year_id, cy.year, cr.round_number, cr.id AS round_id
            FROM counselling_rounds cr
            JOIN counselling_years cy ON cy.year = cr.year
            WHERE EXISTS (
                SELECT 1 FROM dataset_versions dv
                WHERE dv.status = 'published'
                  AND dv.authority_id = cr.authority_id
                  AND dv.counselling_year = cr.year
                  AND (dv.round_number IS NULL OR dv.round_number = cr.round_number)
                  AND (
                      dv.examination_id = ?
                      OR EXISTS (
                          SELECT 1 FROM opening_closing_ranks ocr
                          WHERE ocr.version_id = dv.id AND ocr.examination_id = ?
                      )
                  )
            )
            """,
            (exam_id, exam_id),
        ).fetchall()

        if not round_rows:
            return {
                "examination_code": examination_code,
                "examination_name": exam_row["name"],
                "counselling_year": int(counselling_year or 2026),
                "total_matches": 0,
                "page": page,
                "page_size": page_size,
                "counts_by_likelihood": {"Safe": 0, "Moderate": 0, "Ambitious": 0, "Unlikely": 0},
                "notices": notices,
                "disclaimer": (
                    "Historical opening and closing ranks are reference benchmarks only, not guaranteed seat allotments. "
                    "Classification bands (Safe, Moderate, Ambitious, Unlikely) are deterministic rank-ratio heuristics rather than calibrated statistical probabilities."
                ),
                "results": [],
            }

        target_year = int(counselling_year) if counselling_year is not None else max(int(r["year"]) for r in round_rows)

        # Latest round_id per (authority_id, year) for final-round defaults and multi-year history
        final_round_by_auth_year: dict[tuple[int, int], tuple[int, int]] = {}
        for rr in round_rows:
            key = (int(rr["authority_id"]), int(rr["year"]))
            rnd_num = int(rr["round_number"])
            rnd_id = int(rr["round_id"])
            if key not in final_round_by_auth_year or rnd_num > final_round_by_auth_year[key][0]:
                final_round_by_auth_year[key] = (rnd_num, rnd_id)

        all_final_round_ids = sorted({pair[1] for pair in final_round_by_auth_year.values()})
        target_final_round_ids = sorted(
            {pair[1] for (aid, yr), pair in final_round_by_auth_year.items() if yr == target_year}
        )

        # Build SQL conditions over published records for target_year
        conditions = [
            "dv.status = 'published'",
            "ocr.examination_id = ?",
            "cy.year = ?",
            "ocr.is_preparatory = 0",
        ]
        params: list[Any] = [exam_id, target_year]

        if authority and authority.upper() != "ALL":
            conditions.append("ca.code = ?")
            params.append(authority.upper())

        if round_number is not None:
            conditions.append("cr.round_number = ?")
            params.append(int(round_number))
        elif target_final_round_ids:
            r_placeholders = ",".join("?" for _ in target_final_round_ids)
            conditions.append(f"ocr.round_id IN ({r_placeholders})")
            params.extend(target_final_round_ids)

        # JEE Advanced strict IIT rule: never apply HS/OS quotas
        if examination_code == "jee_adv":
            conditions.append("i.college_type = 'IIT'")
            conditions.append("q.code = 'AI'")
        elif quota and quota.upper() != "ALL":
            conditions.append("q.code = ?")
            params.append(quota.upper())

        # Seat Pool rules (Gender)
        if examination_code == "neet_ug":
            conditions.append("sp.code IN ('All', 'Gender-Neutral')")
        elif gender.lower().startswith("female"):
            conditions.append("sp.code IN ('Female-only', 'Gender-Neutral', 'All')")
        else:
            conditions.append("sp.code IN ('Gender-Neutral', 'All')")

        # Category filtering
        eligible_cat_codes = [cat_code]
        if include_open_seats and base_cat != "OPEN":
            eligible_cat_codes.append("OPEN (PwD)" if is_pwd else "OPEN")
        cat_placeholders = ",".join("?" for _ in eligible_cat_codes)
        conditions.append(f"c.code IN ({cat_placeholders})")
        params.extend(eligible_cat_codes)

        # Additional UI filters
        if college_types:
            ct_placeholders = ",".join("?" for _ in college_types)
            conditions.append(f"i.college_type IN ({ct_placeholders})")
            params.extend(college_types)

        if preferred_branches:
            clean_branches = [b.strip() for b in preferred_branches if b.strip()]
            if clean_branches:
                br_clauses = []
                for br in clean_branches:
                    br_clauses.append("(ap.branch_group = ? OR LOWER(ap.name) LIKE ?)")
                    params.extend([br, f"%{br.lower()}%"])
                conditions.append("(" + " OR ".join(br_clauses) + ")")

        if preferred_states:
            clean_states = [s.strip() for s in preferred_states if s.strip()]
            if clean_states:
                st_clauses = []
                for st in clean_states:
                    _, scode = normalize_state(st)
                    st_clauses.append("(i.state_code = ? OR LOWER(i.state) LIKE ? OR LOWER(i.city) LIKE ?)")
                    params.extend([scode or st.upper(), f"%{st.lower()}%", f"%{st.lower()}%"])
                conditions.append("(" + " OR ".join(st_clauses) + ")")

        if preferred_institute and preferred_institute.strip():
            q_text = f"%{preferred_institute.strip().lower()}%"
            conditions.append("(LOWER(i.name) LIKE ? OR LOWER(COALESCE(i.city, '')) LIKE ?)")
            params.extend([q_text, q_text])

        if max_nirf_rank is not None:
            conditions.append("(i.nirf_rank IS NOT NULL AND i.nirf_rank <= ?)")
            params.append(int(max_nirf_rank))

        where_sql = " AND ".join(conditions)
        sql = f"""
            SELECT
                ocr.id AS ocr_id,
                ocr.institution_id,
                ocr.programme_id,
                ocr.authority_id,
                ocr.category_id,
                ocr.quota_id,
                ocr.seat_pool_id,
                ocr.rank_type,
                ocr.opening_rank,
                ocr.closing_rank,
                ocr.allotted_count,
                i.canonical_code AS institute_code,
                i.name AS institute_name,
                i.college_type,
                i.city,
                i.state,
                i.state_code,
                i.official_website,
                i.nirf_rank,
                i.nirf_year,
                i.nirf_category,
                ap.code AS programme_code,
                ap.name AS programme_name,
                ap.branch_group,
                ap.degree,
                ap.duration_years,
                ca.code AS authority_code,
                ca.name AS authority_name,
                cy.year AS counselling_year,
                cr.round_number,
                cr.round_label,
                q.code AS quota_code,
                q.label AS quota_label,
                c.code AS category_code,
                c.base_category,
                c.is_pwd,
                sp.code AS seat_pool_code,
                ds.source_url,
                ds.last_updated_at,
                (
                    SELECT cf.annual_tuition_fee_inr
                    FROM college_fees cf
                    WHERE cf.institution_id = i.id
                      AND (cf.programme_group = ap.branch_group OR cf.programme_group = 'ALL')
                    ORDER BY CASE WHEN cf.programme_group = 'ALL' THEN 1 ELSE 0 END, cf.academic_year DESC
                    LIMIT 1
                ) AS annual_fee_inr,
                (
                    SELECT ps.median_salary_inr
                    FROM placement_statistics ps
                    WHERE ps.institution_id = i.id
                    ORDER BY ps.academic_year DESC
                    LIMIT 1
                ) AS median_salary_inr,
                (
                    SELECT ps.academic_year
                    FROM placement_statistics ps
                    WHERE ps.institution_id = i.id
                    ORDER BY ps.academic_year DESC
                    LIMIT 1
                ) AS placement_year
            FROM opening_closing_ranks ocr
            JOIN dataset_versions dv ON dv.id = ocr.version_id
            JOIN data_sources ds ON ds.id = dv.data_source_id
            JOIN institutions i ON i.id = ocr.institution_id
            JOIN academic_programmes ap ON ap.id = ocr.programme_id
            JOIN counselling_authorities ca ON ca.id = ocr.authority_id
            JOIN counselling_years cy ON cy.id = ocr.year_id
            JOIN counselling_rounds cr ON cr.id = ocr.round_id
            JOIN quotas q ON q.id = ocr.quota_id
            JOIN categories c ON c.id = ocr.category_id
            JOIN seat_pools sp ON sp.id = ocr.seat_pool_id
            WHERE {where_sql}
        """
        raw_rows = conn.execute(sql, params).fetchall()

        # Fetch multi-year historical cutoffs for trend display & classification stability (index-backed, no subquery)
        hist_rows: list[Any] = []
        if raw_rows and all_final_round_ids:
            matched_cat_ids = sorted({int(r["category_id"]) for r in raw_rows})
            matched_pool_ids = sorted({int(r["seat_pool_id"]) for r in raw_rows})
            hr_r_ph = ",".join("?" for _ in all_final_round_ids)
            hr_c_ph = ",".join("?" for _ in matched_cat_ids)
            hr_p_ph = ",".join("?" for _ in matched_pool_ids)
            hist_rows = conn.execute(
                f"""
                SELECT
                    ocr.institution_id,
                    ocr.programme_id,
                    ocr.authority_id,
                    ca.code AS authority_code,
                    ocr.category_id,
                    ocr.quota_id,
                    ocr.seat_pool_id,
                    ocr.rank_type,
                    cy.year,
                    cr.round_number,
                    cr.round_label,
                    ocr.opening_rank,
                    ocr.closing_rank
                FROM opening_closing_ranks ocr
                JOIN dataset_versions dv ON dv.id = ocr.version_id AND dv.status = 'published'
                JOIN counselling_authorities ca ON ca.id = ocr.authority_id
                JOIN counselling_years cy ON cy.id = ocr.year_id
                JOIN counselling_rounds cr ON cr.id = ocr.round_id
                WHERE ocr.examination_id = ?
                  AND ocr.is_preparatory = 0
                  AND ocr.round_id IN ({hr_r_ph})
                  AND ocr.category_id IN ({hr_c_ph})
                  AND ocr.seat_pool_id IN ({hr_p_ph})
                ORDER BY cy.year DESC, cr.round_number DESC
                """,
                [exam_id, *all_final_round_ids, *matched_cat_ids, *matched_pool_ids],
            ).fetchall()

        # Key history strictly WITH authority_id and deduplicate to the latest final round per (authority, year)
        hist_by_year: dict[tuple[int, int, int, int, int, int, str], dict[int, dict[str, Any]]] = {}
        for hr in hist_rows:
            k = (
                int(hr["institution_id"]),
                int(hr["programme_id"]),
                int(hr["authority_id"]),
                int(hr["category_id"]),
                int(hr["quota_id"]),
                int(hr["seat_pool_id"]),
                str(hr["rank_type"]),
            )
            yr = int(hr["year"])
            per_yr = hist_by_year.setdefault(k, {})
            existing_yr = per_yr.get(yr)
            rn = int(hr["round_number"])
            if existing_yr is None or rn > int(existing_yr["round_number"]):
                per_yr[yr] = {
                    "year": yr,
                    "opening_rank": int(hr["opening_rank"]),
                    "closing_rank": int(hr["closing_rank"]),
                    "authority_code": str(hr["authority_code"]),
                    "round_number": rn,
                    "round_label": str(hr["round_label"]),
                }
        hist_map: dict[tuple[int, int, int, int, int, int, str], list[dict[str, Any]]] = {
            k: [yr_map[y] for y in sorted(yr_map.keys(), reverse=True)]
            for k, yr_map in hist_by_year.items()
        }

    # Track whether state quota medical data is missing when requested
    if examination_code == "neet_ug" and (
        (quota and quota.upper() == "STATE") or (authority and authority.upper() == "STATE_MEDICAL")
    ):
        if len(raw_rows) == 0:
            notices.append(
                f"Data unavailable: Verified state-quota cutoff datasets for {home_state_name or 'the selected state'} have not been imported yet. Official MCC AIQ, AIIMS, JIPMER, Central, and Deemed datasets are available under All / MCC."
            )

    if examination_code in {"jee_main", "jee_adv"} and base_cat != "OPEN" and category_rank is None:
        notices.append(
            f"Category rank was not entered for {cat_code}; JoSAA category-reserved seats require your Category Rank (showing CRL-based OPEN seats and CSAB CRL seats where applicable)."
        )

    evaluated: list[dict[str, Any]] = []
    for r in raw_rows:
        q_code = r["quota_code"]
        inst_state_code = r["state_code"]
        auth_code = r["authority_code"]
        r_type = r["rank_type"]

        # Fee budget filter (excludes verified higher fees; keeps 'Data unavailable' fees unless explicitly filtered? Wait: if budget specified, filter out verified > budget; mark unknown)
        fee_val = r["annual_fee_inr"]
        if max_fee_inr is not None and fee_val is not None and fee_val > max_fee_inr:
            continue

        # Enforce Home State / Domicile & Institutional Quota eligibility rules
        if examination_code == "jee_main":
            if q_code == "HS":
                if not nit_home_state_code or inst_state_code != nit_home_state_code:
                    continue
            elif q_code == "OS":
                if nit_home_state_code and inst_state_code == nit_home_state_code:
                    continue
            elif q_code in {"GO", "JK", "LA"}:
                if home_state_code != q_code:
                    continue

        elif examination_code == "neet_ug":
            if q_code in {"CENTRAL_DU", "CENTRAL_IP"} and home_state_code != "DL":
                continue
            if q_code == "JIPMER_PUDUCHERRY" and home_state_code != "PY":
                continue
            if q_code == "STATE" and home_state_code and inst_state_code != home_state_code:
                continue

        # Resolve which user rank applies to THIS exact row
        if r_type in {"CRL", "CRL_PWD", "NEET_AIR"}:
            applicable_rank = crl_rank
            applicable_rank_label = "NEET All-India Rank" if r_type == "NEET_AIR" else ("CSAB CRL Rank" if auth_code == "CSAB" else "CRL Rank")
        else:
            applicable_rank = category_rank
            applicable_rank_label = f"{r['category_code']} Category Rank"

        if applicable_rank is None or applicable_rank < 1:
            continue

        h_key = (
            int(r["institution_id"]),
            int(r["programme_id"]),
            int(r["authority_id"]),
            int(r["category_id"]),
            int(r["quota_id"]),
            int(r["seat_pool_id"]),
            str(r_type),
        )
        hist_list = hist_map.get(h_key, [])
        hist_closings = [item["closing_rank"] for item in hist_list]
        distinct_hist_years = len({int(item["year"]) for item in hist_list})

        likelihood, explanation = classify_rank_chance(
            user_rank=applicable_rank,
            closing_rank=int(r["closing_rank"]),
            opening_rank=int(r["opening_rank"]),
            hist_closings=hist_closings,
            thresholds=thresholds,
            distinct_years=distinct_hist_years,
        )

        if not include_unlikely and likelihood == "Unlikely":
            continue

        evaluated.append(
            {
                "ocr_id": int(r["ocr_id"]),
                "institution_id": int(r["institution_id"]),
                "institute_code": r["institute_code"],
                "college_name": r["institute_name"],
                "college_type": r["college_type"],
                "city": r["city"] or "Data unavailable",
                "state": r["state"] or "Data unavailable",
                "state_code": r["state_code"],
                "programme_id": int(r["programme_id"]),
                "course_or_branch": r["programme_name"],
                "branch_group": r["branch_group"],
                "degree": r["degree"] or "Data unavailable",
                "user_applicable_rank": applicable_rank,
                "applicable_rank_label": applicable_rank_label,
                "rank_type": r_type,
                "opening_rank": int(r["opening_rank"]),
                "closing_rank": int(r["closing_rank"]),
                "allotted_count": r["allotted_count"],
                "previous_year_cutoffs": hist_list,
                "counselling_authority": r["authority_code"],
                "counselling_authority_name": r["authority_name"],
                "quota": q_code,
                "quota_label": r["quota_label"],
                "category": r["category_code"],
                "seat_pool": r["seat_pool_code"],
                "counselling_round": int(r["round_number"]),
                "counselling_round_label": r["round_label"],
                "counselling_year": int(r["counselling_year"]),
                "likelihood": likelihood,
                "explanation": explanation,
                "annual_tuition_fee_inr": fee_val,
                "nirf_rank": r["nirf_rank"],
                "nirf_year": r["nirf_year"],
                "nirf_category": r["nirf_category"],
                "median_salary_inr": r["median_salary_inr"],
                "placement_year": r["placement_year"],
                "official_website": r["official_website"],
                "source_url": r["source_url"],
                "last_updated_at": r["last_updated_at"],
            }
        )

    # Deterministic sorting
    if sort_by == "closing_rank":
        evaluated.sort(key=lambda x: (x["closing_rank"], CLASSIFICATION_ORDER[x["likelihood"]], x["college_name"]))
    elif sort_by == "fees":
        evaluated.sort(
            key=lambda x: (
                x["annual_tuition_fee_inr"] is None,
                x["annual_tuition_fee_inr"] or 10**9,
                CLASSIFICATION_ORDER[x["likelihood"]],
                x["closing_rank"],
            )
        )
    elif sort_by == "nirf":
        evaluated.sort(
            key=lambda x: (
                x["nirf_rank"] is None,
                x["nirf_rank"] or 10**9,
                CLASSIFICATION_ORDER[x["likelihood"]],
                x["closing_rank"],
            )
        )
    else:
        # Default: likelihood (Safe -> Moderate -> Ambitious), then NIRF/closing_rank proximity
        evaluated.sort(
            key=lambda x: (
                CLASSIFICATION_ORDER[x["likelihood"]],
                abs(x["closing_rank"] - x["user_applicable_rank"]),
                x["closing_rank"],
            )
        )

    counts_by_likelihood = {
        "Safe": sum(1 for x in evaluated if x["likelihood"] == "Safe"),
        "Moderate": sum(1 for x in evaluated if x["likelihood"] == "Moderate"),
        "Ambitious": sum(1 for x in evaluated if x["likelihood"] == "Ambitious"),
        "Unlikely": sum(1 for x in evaluated if x["likelihood"] == "Unlikely"),
    }

    total_matches = len(evaluated)
    start_idx = max(0, (page - 1) * page_size)
    end_idx = start_idx + page_size

    return {
        "examination_code": examination_code,
        "examination_name": exam_row["name"],
        "counselling_year": target_year,
        "total_matches": total_matches,
        "page": page,
        "page_size": page_size,
        "counts_by_likelihood": counts_by_likelihood,
        "notices": notices,
        "disclaimer": (
            "Historical opening and closing ranks are reference benchmarks only, not guaranteed seat allotments. "
            "Classification bands (Safe, Moderate, Ambitious, Unlikely) are deterministic rank-ratio heuristics rather than calibrated statistical probabilities."
        ),
        "results": evaluated[start_idx:end_idx],
    }
