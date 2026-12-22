"""Multi-format dataset parser & validator (CSV, Excel .xlsx, JSON, and Official PDFs)."""

from __future__ import annotations

import csv
import io
import json
import re
from dataclasses import dataclass, field
from typing import Any

from backend.app.ingestion.normalizer import (
    classify_college_type,
    extract_city_state_from_address,
    normalize_branch_group,
    normalize_category,
    normalize_quota,
    normalize_seat_pool,
    normalize_state,
    parse_rank_value,
    slugify_code,
)

HEADER_ALIASES: dict[str, str] = {
    "institute": "institute_name",
    "institute name": "institute_name",
    "college": "institute_name",
    "college name": "institute_name",
    "allotted institute": "institute_name",
    "institution": "institute_name",
    "college type": "college_type",
    "institute type": "college_type",
    "type": "college_type",
    "academic program name": "programme_name",
    "academic programme": "programme_name",
    "program": "programme_name",
    "programme": "programme_name",
    "branch": "programme_name",
    "course": "programme_name",
    "quota": "quota",
    "quota_code": "quota",
    "quota code": "quota",
    "allotted quota": "quota",
    "seat type": "category",
    "alloted category": "category",
    "allotted category": "category",
    "category": "category",
    "category_code": "category",
    "category code": "category",
    "gender": "seat_pool",
    "seat pool": "seat_pool",
    "seat_pool": "seat_pool",
    "seat_pool_code": "seat_pool",
    "seat pool code": "seat_pool",
    "opening rank": "opening_rank",
    "opening_rank": "opening_rank",
    "open rank": "opening_rank",
    "or": "opening_rank",
    "closing rank": "closing_rank",
    "closing_rank": "closing_rank",
    "close rank": "closing_rank",
    "cr": "closing_rank",
    "rank": "closing_rank",
    "allotted count": "allotted_count",
    "seats": "allotted_count",
    "round": "round_number",
    "round number": "round_number",
    "year": "year",
    "counselling year": "year",
    "state": "state",
    "city": "city",
    "website": "official_website",
    "official website": "official_website",
    "rank type": "rank_type",
    "exam": "examination_code",
    "examination": "examination_code",
    "authority": "authority_code",
    "counselling authority": "authority_code",
    "annual tuition fee": "annual_tuition_fee_inr",
    "tuition fee": "annual_tuition_fee_inr",
    "nirf rank": "nirf_rank",
}

MCC_QUOTA_PREFIXES = sorted(
    [
        "SA (AMU) Self finance All India",
        "SI (AMU) Self finance internal",
        "SI (AMU)Self finance internal",
        "Aligarh Muslim University (AMU) Quota",
        "Employees State Insurance Scheme(ESI)",
        "Employees State Insurance Scheme (ESI)",
        "Non-Resident Indian(Jamia)Quota",
        "Non-Resident Indian(AMU)Quota",
        "Internal -Puducherry UT Domicile",
        "Delhi University Quota",
        "IP University Quota",
        "Self-Financed Merit Seat",
        "Deemed/Paid Seats Quota",
        "B.Sc Nursing All India",
        "B.Sc Nursing Delhi NCR",
        "Jamia Internal Quota",
        "Open Seat Quota",
        "Non-Resident Indian",
        "Foreign Country Quota",
        "Muslim Minority Quota",
        "Jain Minority Quota",
        "Muslim Women Quota",
        "Muslim OBC Quota",
        "Muslim ST Quota",
        "Muslim Quota",
        "All India",
    ],
    key=len,
    reverse=True,
)

MCC_ALLOTTED_CATS = sorted(
    [
        "OBC-NCL (PwD)",
        "GEN-EWS (PwD)",
        "Open PwD",
        "OBC PwD",
        "EWS PwD",
        "SC PwD",
        "ST PwD",
        "BC PwD",
        "EW PwD",
        "GN PwD",
        "OBC-NCL",
        "GEN-EWS",
        "Open",
        "EWS",
        "OBC",
        "SC",
        "ST",
    ],
    key=len,
    reverse=True,
)


@dataclass
class NormalizedCutoffRecord:
    examination_code: str
    authority_code: str
    year: int
    round_number: int
    institute_name: str
    institute_code: str
    college_type: str
    city: str | None
    state: str | None
    state_code: str | None
    official_website: str | None
    programme_name: str
    programme_code: str
    branch_group: str
    degree: str | None
    duration_years: int | None
    quota_code: str
    category_code: str
    base_category: str
    is_pwd: int
    seat_pool_code: str
    rank_type: str
    is_preparatory: int
    opening_rank: int
    closing_rank: int
    allotted_count: int | None = None
    annual_tuition_fee_inr: int | None = None
    nirf_rank: int | None = None


@dataclass
class ParsedDatasetResult:
    file_format: str
    total_rows: int = 0
    valid_records: list[NormalizedCutoffRecord] = field(default_factory=list)
    duplicate_rows: int = 0
    invalid_rows: int = 0
    errors: list[dict[str, Any]] = field(default_factory=list)


def infer_rank_type(examination_code: str, authority_code: str, category_code: str) -> str:
    if examination_code == "neet_ug":
        return "NEET_AIR"
    if authority_code == "CSAB":
        return "CRL"
    if category_code == "OPEN":
        return "CRL"
    if category_code == "OPEN (PwD)":
        return "CRL_PWD"
    if "(PwD)" in category_code:
        return "CATEGORY_PWD"
    return "CATEGORY"


def infer_examination_code(
    default_exam: str,
    college_type: str,
    programme_name: str,
    authority_code: str,
) -> str:
    low_p = programme_name.lower()
    if "mbbs" in low_p or "bds" in low_p or college_type in {
        "AIIMS",
        "JIPMER",
        "Government Medical",
        "Private Medical",
        "Deemed University",
        "Central University",
        "Dental College",
        "ESIC Medical",
    }:
        return "neet_ug"
    if authority_code == "CSAB" or college_type in {"NIT", "IIIT", "GFTI"}:
        return "jee_main"
    if college_type == "IIT":
        return "jee_adv"
    return default_exam


CANONICAL_FIELDS = set(HEADER_ALIASES.values())


def _canonicalize_row_dict(raw: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for k, v in raw.items():
        if k is None:
            continue
        raw_str = str(k).strip()
        if raw_str in CANONICAL_FIELDS:
            out[raw_str] = v
            continue
        key = re.sub(r"\s+", " ", raw_str.lower())
        mapped = HEADER_ALIASES.get(key)
        if mapped:
            out[mapped] = v
    return out


def normalize_row_dict(
    row: dict[str, Any],
    row_index: int,
    *,
    default_exam: str,
    default_authority: str,
    default_year: int,
    default_round: int,
) -> tuple[NormalizedCutoffRecord | None, str | None]:
    c = _canonicalize_row_dict(row)
    inst_name = str(c.get("institute_name") or "").strip()
    prog_name = str(c.get("programme_name") or "").strip()
    raw_cat = str(c.get("category") or "OPEN").strip()
    raw_quota = str(c.get("quota") or ("AIQ" if default_exam == "neet_ug" else "AI")).strip()

    if not inst_name or not prog_name:
        return None, f"Row {row_index}: Missing institute or academic programme name."

    open_rank, open_prep = parse_rank_value(c.get("opening_rank") or c.get("closing_rank") or "")
    close_rank, close_prep = parse_rank_value(c.get("closing_rank") or c.get("opening_rank") or "")
    if open_rank is None or close_rank is None:
        return None, f"Row {row_index}: Invalid opening/closing rank."
    if open_rank > close_rank:
        return None, f"Row {row_index}: Opening rank ({open_rank}) > closing rank ({close_rank})."

    try:
        year_val = int(c.get("year") or default_year)
    except (TypeError, ValueError):
        year_val = default_year
    try:
        round_val = int(c.get("round_number") or default_round)
    except (TypeError, ValueError):
        round_val = default_round

    authority_code = str(c.get("authority_code") or default_authority).strip().upper()
    explicit_type = str(c.get("college_type") or "").strip() or None
    college_type = classify_college_type(inst_name, explicit_type=explicit_type, quota_hint=raw_quota)
    exam_code = str(c.get("examination_code") or "").strip().lower() or infer_examination_code(
        default_exam, college_type, prog_name, authority_code
    )

    state_name, state_code = normalize_state(str(c.get("state") or ""))
    city = str(c.get("city") or "").strip() or None
    if not state_name:
        ext_city, ext_state, ext_code = extract_city_state_from_address(inst_name)
        city = city or ext_city
        state_name = ext_state
        state_code = ext_code

    # Also handle JoSAA/MCC trailing state inference from known institute naming
    if not state_name:
        _, s_name, s_code = extract_city_state_from_address(inst_name)
        state_name = s_name
        state_code = s_code

    branch_group, degree, duration = normalize_branch_group(prog_name)
    cat_code, base_cat, is_pwd = normalize_category(raw_cat)
    quota_code = normalize_quota(raw_quota, college_name=inst_name, examination_code=exam_code)
    # IITs must never carry Home State / Other State quotas
    if college_type == "IIT" and quota_code in {"HS", "OS"}:
        quota_code = "AI"

    seat_pool_code = normalize_seat_pool(str(c.get("seat_pool") or ("All" if exam_code == "neet_ug" else "Gender-Neutral")))
    rank_type = str(c.get("rank_type") or "").strip().upper() or infer_rank_type(exam_code, authority_code, cat_code)

    allotted_count = None
    if c.get("allotted_count") not in (None, ""):
        try:
            allotted_count = int(c["allotted_count"])
        except (TypeError, ValueError):
            allotted_count = None

    fee_val = None
    if c.get("annual_tuition_fee_inr") not in (None, ""):
        try:
            fee_val = int(float(str(c["annual_tuition_fee_inr"]).replace(",", "")))
        except (TypeError, ValueError):
            fee_val = None

    nirf_val = None
    if c.get("nirf_rank") not in (None, ""):
        try:
            nirf_val = int(c["nirf_rank"])
        except (TypeError, ValueError):
            nirf_val = None

    website = str(c.get("official_website") or "").strip() or None

    return (
        NormalizedCutoffRecord(
            examination_code=exam_code,
            authority_code=authority_code,
            year=year_val,
            round_number=round_val,
            institute_name=re.sub(r"\s+", " ", inst_name),
            institute_code=slugify_code(inst_name),
            college_type=college_type,
            city=city,
            state=state_name,
            state_code=state_code,
            official_website=website,
            programme_name=re.sub(r"\s+", " ", prog_name),
            programme_code=slugify_code(prog_name),
            branch_group=branch_group,
            degree=degree,
            duration_years=duration,
            quota_code=quota_code,
            category_code=cat_code,
            base_category=base_cat,
            is_pwd=is_pwd,
            seat_pool_code=seat_pool_code,
            rank_type=rank_type,
            is_preparatory=1 if (open_prep or close_prep) else 0,
            opening_rank=open_rank,
            closing_rank=close_rank,
            allotted_count=allotted_count,
            annual_tuition_fee_inr=fee_val,
            nirf_rank=nirf_val,
        ),
        None,
    )


def deduplicate_and_collect(
    raw_rows: list[dict[str, Any]],
    *,
    file_format: str,
    default_exam: str,
    default_authority: str,
    default_year: int,
    default_round: int,
) -> ParsedDatasetResult:
    result = ParsedDatasetResult(file_format=file_format, total_rows=len(raw_rows))
    seen_keys: set[tuple[Any, ...]] = set()

    for idx, raw in enumerate(raw_rows, start=1):
        rec, err = normalize_row_dict(
            raw,
            idx,
            default_exam=default_exam,
            default_authority=default_authority,
            default_year=default_year,
            default_round=default_round,
        )
        if err or rec is None:
            result.invalid_rows += 1
            if len(result.errors) < 100:
                result.errors.append({"row": idx, "error": err or "Invalid row"})
            continue

        dedup_key = (
            rec.examination_code,
            rec.authority_code,
            rec.year,
            rec.round_number,
            rec.institute_code,
            rec.programme_code,
            rec.category_code,
            rec.quota_code,
            rec.seat_pool_code,
            rec.rank_type,
            rec.is_preparatory,
        )
        if dedup_key in seen_keys:
            result.duplicate_rows += 1
            continue
        seen_keys.add(dedup_key)
        result.valid_records.append(rec)

    return result


def parse_csv_bytes(
    data: bytes,
    *,
    default_exam: str,
    default_authority: str,
    default_year: int,
    default_round: int,
) -> ParsedDatasetResult:
    text = data.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    rows = [dict(r) for r in reader]
    return deduplicate_and_collect(
        rows,
        file_format="csv",
        default_exam=default_exam,
        default_authority=default_authority,
        default_year=default_year,
        default_round=default_round,
    )


def parse_xlsx_bytes(
    data: bytes,
    *,
    default_exam: str,
    default_authority: str,
    default_year: int,
    default_round: int,
) -> ParsedDatasetResult:
    import openpyxl

    wb = openpyxl.load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    ws = wb.active
    rows_iter = ws.iter_rows(values_only=True)
    headers_raw = next(rows_iter, None)
    if not headers_raw:
        return ParsedDatasetResult(
            file_format="xlsx",
            invalid_rows=1,
            errors=[{"row": 1, "error": "Worksheet contains no header row."}],
        )
    headers = [str(h).strip() if h is not None else f"col_{i}" for i, h in enumerate(headers_raw)]
    raw_rows: list[dict[str, Any]] = []
    for row_vals in rows_iter:
        if all(v is None or str(v).strip() == "" for v in row_vals):
            continue
        raw_rows.append({headers[i]: row_vals[i] if i < len(row_vals) else None for i in range(len(headers))})
    wb.close()
    return deduplicate_and_collect(
        raw_rows,
        file_format="xlsx",
        default_exam=default_exam,
        default_authority=default_authority,
        default_year=default_year,
        default_round=default_round,
    )


def parse_json_bytes(
    data: bytes,
    *,
    default_exam: str,
    default_authority: str,
    default_year: int,
    default_round: int,
) -> ParsedDatasetResult:
    payload = json.loads(data.decode("utf-8", errors="replace"))
    if isinstance(payload, dict) and isinstance(payload.get("records"), list):
        rows = payload["records"]
    elif isinstance(payload, list):
        rows = payload
    else:
        return ParsedDatasetResult(
            file_format="json",
            invalid_rows=1,
            errors=[{"row": 1, "error": "JSON payload must be an array of objects or {'records': [...]}."}],
        )
    dict_rows = [r for r in rows if isinstance(r, dict)]
    return deduplicate_and_collect(
        dict_rows,
        file_format="json",
        default_exam=default_exam,
        default_authority=default_authority,
        default_year=default_year,
        default_round=default_round,
    )


def _extract_mcc_allotment_rows_from_text(full_text: str) -> list[dict[str, Any]] | None:
    """Parse MCC NEET UG Allotment PDF entries across Round 1, Round 2/3 cumulative, and Stray formats."""
    if "Allotted Quota" not in full_text and "Allotted Institute" not in full_text:
        return None

    quota_ws_alts = "|".join(re.escape(q).replace(r"\ ", r"\s+") for q in MCC_QUOTA_PREFIXES)
    cat_alts = "|".join(re.escape(cat) for cat in MCC_ALLOTTED_CATS)

    # Mode A: Round 1 & Stray / Special Stray (`<SNo> <Rank> [RollNo] <Quota> ...`)
    pattern_a = re.compile(rf"(?m)^(\d{{1,6}})\s+(\d{{1,7}})\s+(?:\d{{8,12}}\s+)?({quota_ws_alts})\s+")
    matches_a = list(pattern_a.finditer(full_text))

    parsed_entries: list[tuple[int, str, str, str, str]] = []

    is_cumulative_round = "Round 1" in full_text[:5000] and (
        "Upgrad" in full_text[:20000] or "Retained" in full_text[:20000]
    )

    if len(matches_a) >= (10 if is_cumulative_round else 1):
        for idx, m in enumerate(matches_a):
            rank = int(m.group(2))
            quota = re.sub(r"\s+", " ", m.group(3)).strip()
            start = m.end()
            end = matches_a[idx + 1].start() if idx + 1 < len(matches_a) else len(full_text)
            chunk = re.sub(r"\s+", " ", full_text[start:end]).strip()
            chunk = re.split(r"\bNEET-UG\s+Counselling\b|\bRevised\s+Provisional\b|\bSNo\s+Rank\s+Allotted\b", chunk)[0].strip()

            course = None
            course_pos = -1
            for cname in ("MBBS", "BDS", "B.Sc. Nursing", "B.Sc. (Nursing)", "B.Sc (Nursing)", "B.Sc Nursing"):
                pos = chunk.find(f" {cname} ")
                if pos == -1 and chunk.endswith(f" {cname}"):
                    pos = len(chunk) - len(cname) - 1
                if pos != -1:
                    course = "MBBS" if cname == "MBBS" else ("BDS" if cname == "BDS" else "B.Sc Nursing")
                    course_pos = pos
                    break
            if course is None or course == "B.Sc Nursing":
                continue

            institute_raw = chunk[:course_pos].strip(" ,")
            tail = chunk[course_pos + len(course) + 2 :].strip()
            allotted_cat = None
            for cat in MCC_ALLOTTED_CATS:
                if tail.startswith(cat + " ") or tail == cat:
                    allotted_cat = cat
                    break
            if not allotted_cat:
                continue
            parsed_entries.append((rank, quota, institute_raw, course, allotted_cat))
    else:
        # Mode B: Round 2 / Round 3 cumulative sheet (`<Rank> <R1...> <R2...>`)
        pattern_b = re.compile(
            rf"(?m)^(\d{{1,7}})\s+(?=(?:-\s*-|{quota_ws_alts}))"
        )
        matches_b = list(pattern_b.finditer(full_text))
        if not matches_b:
            return None

        quota_plain_re = re.compile("|".join(re.escape(q) for q in MCC_QUOTA_PREFIXES))
        course_cat_re = re.compile(rf"\s+(MBBS|BDS)\s+({cat_alts})\s+(?:General|OBC|EWS|SC|ST|PwD|GN|BC|EW|-)")

        for idx, m in enumerate(matches_b):
            rank = int(m.group(1))
            start = m.end()
            end = matches_b[idx + 1].start() if idx + 1 < len(matches_b) else len(full_text)
            chunk = re.sub(r"\s+", " ", full_text[start:end]).strip()
            chunk = re.split(
                r"\bPage\s+No\.|\bRevised\s+Provisional\b|\bNEET-UG\s+Counselling\b",
                chunk,
            )[0].strip()

            cc_matches = list(course_cat_re.finditer(chunk))
            if not cc_matches:
                continue
            last_cc = cc_matches[-1]
            course = last_cc.group(1)
            allotted_cat = last_cc.group(2)

            prefix_zone = chunk[: last_cc.start()]
            # Advance past the latest prior-round status marker before the final quota+institute
            cut_pos = 0
            for marker in ("Reported ", "Not Reported ", "Seat Surrendered ", "- - - - "):
                m_idx = prefix_zone.rfind(marker)
                if m_idx != -1:
                    cut_pos = max(cut_pos, m_idx + len(marker))
            prefix_zone = prefix_zone[cut_pos:]

            q_matches = list(quota_plain_re.finditer(prefix_zone))
            if not q_matches:
                continue
            last_q = q_matches[-1]
            quota = last_q.group(0).strip()
            institute_raw = prefix_zone[last_q.end() :].strip(" ,-")
            if not institute_raw or institute_raw.startswith("-"):
                continue
            parsed_entries.append((rank, quota, institute_raw, course, allotted_cat))

    if not parsed_entries:
        return None

    aggregated: dict[tuple[str, str, str, str], dict[str, Any]] = {}
    for rank, quota, institute_raw, course, allotted_cat in parsed_entries:

        # Canonicalize institute name to core college + city + state
        inst_parts = [p.strip() for p in institute_raw.split(",") if p.strip()]
        clean_parts = [p for p in inst_parts if not re.fullmatch(r"\d{6}", p)]
        state = None
        if clean_parts:
            _, state_code = normalize_state(clean_parts[-1])
            if state_code:
                state = clean_parts[-1]

        city = None
        street_tokens = (
            "road",
            "marg",
            "nagar",
            "sector",
            "phase",
            "plot",
            "at ",
            "at-",
            "post",
            "po ",
            "near ",
            "opp",
            "out side",
            "dhanvantari",
            "campus",
            "hospital",
        )
        base_name = clean_parts[0] if clean_parts else institute_raw
        if len(clean_parts) >= 2:
            second = re.sub(r"\s*-\s*\d{6}$", "", clean_parts[1]).strip()
            low_sec = second.lower()
            is_street = (
                bool(re.match(r"^\d", second))
                or len(second) > 32
                or any(tok in low_sec for tok in street_tokens)
                or (state and low_sec == state.lower())
            )
            if second and not is_street and second.lower() not in base_name.lower():
                city = second.title() if second.isupper() else second
                short_inst = f"{base_name}, {city}"
            else:
                short_inst = base_name
        else:
            short_inst = base_name

        if state and state.lower() not in short_inst.lower():
            inst_display = f"{short_inst}, {state}"
        else:
            inst_display = short_inst

        # Title-case overly shouted ALL CAPS GMC/GDC names only after preserving acronyms cleanly
        key = (inst_display, course, quota, allotted_cat)
        bucket = aggregated.get(key)
        if bucket is None:
            aggregated[key] = {
                "institute_name": inst_display,
                "programme_name": course,
                "quota": quota,
                "category": allotted_cat,
                "state": state,
                "city": city,
                "opening_rank": rank,
                "closing_rank": rank,
                "allotted_count": 1,
            }
        else:
            bucket["opening_rank"] = min(bucket["opening_rank"], rank)
            bucket["closing_rank"] = max(bucket["closing_rank"], rank)
            bucket["allotted_count"] += 1

    return list(aggregated.values())


def parse_pdf_bytes(
    data: bytes,
    *,
    default_exam: str,
    default_authority: str,
    default_year: int,
    default_round: int,
) -> ParsedDatasetResult:
    import pypdf

    reader = pypdf.PdfReader(io.BytesIO(data))
    full_text = "\n".join((page.extract_text() or "") for page in reader.pages)

    mcc_rows = _extract_mcc_allotment_rows_from_text(full_text)
    if mcc_rows is not None:
        return deduplicate_and_collect(
            mcc_rows,
            file_format="pdf",
            default_exam="neet_ug",
            default_authority=default_authority or "MCC",
            default_year=default_year,
            default_round=default_round,
        )

    # Generic ORCR tabular line parser fallback: `<Institute> | <Programme> | <Quota> | <Category> | <Opening> | <Closing>`
    # or whitespace/tab separated lines ending with `<Opening> <Closing>`
    parsed_rows: list[dict[str, Any]] = []
    for line in full_text.splitlines():
        stripped = line.strip()
        if not stripped:
            continue
        if "|" in stripped:
            cols = [c.strip() for c in stripped.split("|")]
            if len(cols) >= 6 and re.search(r"\d", cols[-1]) and re.search(r"\d", cols[-2]):
                parsed_rows.append(
                    {
                        "institute_name": cols[0],
                        "programme_name": cols[1],
                        "quota": cols[2],
                        "category": cols[3],
                        "seat_pool": cols[4] if len(cols) >= 7 else ("All" if default_exam == "neet_ug" else "Gender-Neutral"),
                        "opening_rank": cols[-2],
                        "closing_rank": cols[-1],
                    }
                )

    if not parsed_rows:
        return ParsedDatasetResult(
            file_format="pdf",
            total_rows=0,
            invalid_rows=1,
            errors=[
                {
                    "row": 0,
                    "error": "Could not extract tabular ORCR or MCC allotment records from PDF. Use MCC allotment PDFs, pipe-delimited tables, or CSV/XLSX/JSON.",
                }
            ],
        )

    return deduplicate_and_collect(
        parsed_rows,
        file_format="pdf",
        default_exam=default_exam,
        default_authority=default_authority,
        default_year=default_year,
        default_round=default_round,
    )


def parse_uploaded_dataset(
    filename: str,
    data: bytes,
    *,
    default_exam: str,
    default_authority: str,
    default_year: int,
    default_round: int,
) -> ParsedDatasetResult:
    lower = filename.strip().lower()
    if lower.endswith(".csv"):
        return parse_csv_bytes(
            data,
            default_exam=default_exam,
            default_authority=default_authority,
            default_year=default_year,
            default_round=default_round,
        )
    if lower.endswith(".xlsx") or lower.endswith(".xlsm"):
        return parse_xlsx_bytes(
            data,
            default_exam=default_exam,
            default_authority=default_authority,
            default_year=default_year,
            default_round=default_round,
        )
    if lower.endswith(".json"):
        return parse_json_bytes(
            data,
            default_exam=default_exam,
            default_authority=default_authority,
            default_year=default_year,
            default_round=default_round,
        )
    if lower.endswith(".pdf"):
        return parse_pdf_bytes(
            data,
            default_exam=default_exam,
            default_authority=default_authority,
            default_year=default_year,
            default_round=default_round,
        )
    raise ValueError("Unsupported file format. Upload CSV (.csv), Excel (.xlsx), JSON (.json), or PDF (.pdf).")
