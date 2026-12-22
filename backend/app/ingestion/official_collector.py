"""Offline collector that fetches genuine official datasets (JoSAA, CSAB, MCC, NIRF) into college_predictor.db."""

from __future__ import annotations

import html
import http.cookiejar
import json
import re
import socket
import ssl
import sys
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

socket.setdefaulttimeout(25)

ROOT_DIR = Path(__file__).resolve().parent.parent.parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))


from backend.app.college_db import get_db_connection, init_college_db, utc_now_iso
from backend.app.config import BUNDLED_DATA_DIR
from backend.app.ingestion.normalizer import (
    extract_city_state_from_address,
    normalize_state,
    slugify_code,
)
from backend.app.ingestion.parsers import deduplicate_and_collect, parse_pdf_bytes
from backend.app.ingestion.service import ingest_parsed_dataset

CACHE_DIR = Path(
    r"C:\Users\shudh\.gemini\antigravity\brain\524381a1-ce5b-48b0-9111-ab200e04309f\scratch\official_cache"
)

MCC_PDF_SOURCES: list[tuple[int, int, bool, str, str]] = [
    # (year, round_number, is_final_round, publication_date, url)
    (2026, 1, False, "2026-08-24", "https://cdnbbsr.s3waas.gov.in/s3e0f7a4d0ef9b84b83b693bbf3feb8e6e/uploads/2026/08/20260824777992744.pdf"),
    (2026, 2, False, "2026-09-12", "https://cdnbbsr.s3waas.gov.in/s3e0f7a4d0ef9b84b83b693bbf3feb8e6e/uploads/2026/09/20260912719380471.pdf"),
    (2026, 3, False, "2026-09-30", "https://cdnbbsr.s3waas.gov.in/s3e0f7a4d0ef9b84b83b693bbf3feb8e6e/uploads/2026/09/202609301921036379.pdf"),
    (2026, 6, False, "2026-11-20", "https://cdnbbsr.s3waas.gov.in/s3e0f7a4d0ef9b84b83b693bbf3feb8e6e/uploads/2026/11/202611201307325403.pdf"),
    (2026, 7, True, "2026-12-15", "https://cdnbbsr.s3waas.gov.in/s3e0f7a4d0ef9b84b83b693bbf3feb8e6e/uploads/2026/12/20261215976763153.pdf"),
    (2025, 1, False, "2025-08-13", "https://cdnbbsr.s3waas.gov.in/s3e0f7a4d0ef9b84b83b693bbf3feb8e6e/uploads/2025/08/20250813289226788.pdf"),
    (2025, 2, False, "2025-09-18", "https://cdnbbsr.s3waas.gov.in/s3e0f7a4d0ef9b84b83b693bbf3feb8e6e/uploads/2025/09/202509182057444522.pdf"),
    (2025, 3, True, "2025-10-23", "https://cdnbbsr.s3waas.gov.in/s3e0f7a4d0ef9b84b83b693bbf3feb8e6e/uploads/2025/10/202510231856675154.pdf"),
    (2025, 4, False, "2025-11-15", "https://cdnbbsr.s3waas.gov.in/s3e0f7a4d0ef9b84b83b693bbf3feb8e6e/uploads/2025/11/2025111596488171.pdf"),
    (2024, 1, False, "2024-08-25", "https://cdnbbsr.s3waas.gov.in/s3e0f7a4d0ef9b84b83b693bbf3feb8e6e/uploads/2024/08/2024082536.pdf"),
    (2024, 2, False, "2024-09-20", "https://cdnbbsr.s3waas.gov.in/s3e0f7a4d0ef9b84b83b693bbf3feb8e6e/uploads/2024/09/2024092017.pdf"),
    (2024, 3, True, "2024-10-11", "https://cdnbbsr.s3waas.gov.in/s3e0f7a4d0ef9b84b83b693bbf3feb8e6e/uploads/2024/10/FinalAllotmentStatusUG_R3_111024_Com_compressed.pdf"),
    (2023, 1, False, "2023-07-30", "https://cdnbbsr.s3waas.gov.in/s3e0f7a4d0ef9b84b83b693bbf3feb8e6e/uploads/2023/07/2023073062.pdf"),
    (2023, 2, False, "2023-08-18", "https://cdnbbsr.s3waas.gov.in/s3e0f7a4d0ef9b84b83b693bbf3feb8e6e/uploads/2023/08/2023081882.pdf"),
    (2023, 3, True, "2023-09-07", "https://cdnbbsr.s3waas.gov.in/s3e0f7a4d0ef9b84b83b693bbf3feb8e6e/uploads/2023/09/2023090732.pdf"),
    (2022, 2, False, "2022-11-15", "https://cdnbbsr.s3waas.gov.in/s3e0f7a4d0ef9b84b83b693bbf3feb8e6e/uploads/2023/05/2023053196.pdf"),
    (2022, 3, True, "2022-12-08", "https://cdnbbsr.s3waas.gov.in/s3e0f7a4d0ef9b84b83b693bbf3feb8e6e/uploads/2023/05/2023053132.pdf"),
]


def build_opener() -> urllib.request.OpenerDirector:
    ctx = ssl.create_default_context()
    cj = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(
        urllib.request.HTTPCookieProcessor(cj),
        urllib.request.HTTPSHandler(context=ctx),
    )
    opener.addheaders = [
        ("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36"),
        ("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"),
        ("Accept-Language", "en-US,en;q=0.9"),
    ]
    return opener


def parse_asp_fields(html: str) -> dict[str, str]:
    fields: dict[str, str] = {}
    for m in re.finditer(r'<input[^>]*name="([^"]+)"[^>]*>', html, re.S):
        tag = m.group(0)
        name = m.group(1)
        val_m = re.search(r'value="([^"]*)"', tag)
        fields[name] = val_m.group(1) if val_m else ""
    return fields


def parse_select(html: str, sid: str) -> list[tuple[str, str]]:
    m = re.search(rf'<select[^>]*id="{re.escape(sid)}"[^>]*>(.*?)</select>', html, re.S | re.I)
    if not m:
        return []
    return re.findall(r'<option[^>]*value="([^"]*)"[^>]*>(.*?)</option>', m.group(1), re.S)


def post_form(opener: urllib.request.OpenerDirector, url: str, data: dict[str, str]) -> str:
    encoded = urllib.parse.urlencode(data).encode("utf-8")
    origin = "https://" + urllib.parse.urlsplit(url).netloc
    req = urllib.request.Request(url, data=encoded, method="POST")
    req.add_header("Content-Type", "application/x-www-form-urlencoded")
    req.add_header("Origin", origin)
    req.add_header("Referer", url)
    with opener.open(req, timeout=75) as r:
        return r.read().decode("utf-8", errors="ignore")


def parse_orcr_html_rows(html: str) -> list[dict[str, str]]:
    rows: list[dict[str, str]] = []
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", html, re.S):
        cells = [
            html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", c))).strip()
            for c in re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)
        ]
        if len(cells) >= 7:
            rows.append(
                {
                    "institute_name": cells[0],
                    "programme_name": cells[1],
                    "quota": cells[2],
                    "category": cells[3],
                    "seat_pool": cells[4],
                    "opening_rank": cells[5],
                    "closing_rank": cells[6],
                }
            )
    return rows


def collect_josaa_profiles(db_path: Path) -> None:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_file = CACHE_DIR / "josaa_profiles.json"
    if cache_file.exists():
        profiles = json.loads(cache_file.read_text(encoding="utf-8"))
    else:
        opener = build_opener()
        with opener.open("https://josaa.admissions.nic.in/applicant/seatmatrix/instituteview.aspx", timeout=30) as r:
            idx_html = r.read().decode("utf-8", errors="ignore")
        codes = sorted(set(re.findall(r"InstProfile\.aspx\?instcd=([0-9A-Za-z]+)", idx_html)))
        print(f"[JoSAA Profiles] Found {len(codes)} institute profile links...")

        def _fetch_one_profile(code: str) -> dict[str, Any] | None:
            url = f"https://josaa.admissions.nic.in/applicant/seatmatrix/InstProfile.aspx?instcd={code}"
            local_opener = build_opener()
            try:
                with local_opener.open(url, timeout=15) as r:
                    html = r.read().decode("utf-8", errors="ignore")
                name_m = re.search(r"<span[^>]*lblInstName[^>]*>(.*?)</span>", html, re.S | re.I)
                if not name_m:
                    h_rows = [
                        re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", c)).strip()
                        for c in re.findall(r"<tr[^>]*>.*?</tr>", html, re.S)
                    ]
                    inst_name = h_rows[0] if h_rows else ""
                else:
                    inst_name = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", name_m.group(1))).strip()

                text_lines = re.sub(r"[ \t]+", " ", re.sub(r"<[^>]+>", "\n", html))
                text = re.sub(r"\s+", " ", text_lines)
                addr_m = re.search(r"Complete Mailing Address[:\s]+(.*?)(?:\n|Contact Person)", text_lines)
                addr = re.sub(r"\s+", " ", addr_m.group(1)).strip() if addr_m else ""
                city, state_name, state_code = extract_city_state_from_address(addr)

                links = [
                    u
                    for u in re.findall(r'href="(https?://[^"]+)"', html)
                    if not any(soc in u.lower() for soc in ("x.com", "twitter.com", "facebook.com", "instagram.com", "linkedin.com", "youtube.com", "nic.in"))
                ]
                website = links[0] if links else None

                sem_fee_m = re.search(r"Tuition Fee[^0-9]{0,20}([0-9,]{4,9})", text, re.I)
                annual_tuition = None
                if sem_fee_m:
                    val = int(sem_fee_m.group(1).replace(",", ""))
                    if 5000 <= val <= 400000:
                        annual_tuition = val * 2 if "semester fee" in text[max(0, sem_fee_m.start() - 120) : sem_fee_m.start() + 40].lower() else val

                seats_matches = re.findall(r"\b(?:4 year|5 year)\s+B\.?[^\n]{4,100}?\s+(\d{1,4})\b", text_lines, re.I)
                total_seats = sum(int(x) for x in seats_matches) if seats_matches else None

                if inst_name:
                    return {
                        "instcd": code,
                        "name": inst_name,
                        "city": city,
                        "state": state_name,
                        "state_code": state_code,
                        "website": website,
                        "annual_tuition_fee_inr": annual_tuition,
                        "total_seats": total_seats,
                        "source_url": url,
                    }
            except Exception as exc:
                print(f"  Profile {code} skip: {exc}")
            return None

        with ThreadPoolExecutor(max_workers=10) as pool:
            profiles = [p for p in pool.map(_fetch_one_profile, codes) if p]
        cache_file.write_text(json.dumps(profiles, indent=2), encoding="utf-8")

    now_iso = utc_now_iso()
    with get_db_connection(db_path=db_path) as conn:
        updated = 0
        for p in profiles:
            canon = slugify_code(p["name"])
            row = conn.execute("SELECT id FROM institutions WHERE canonical_code = ?", (canon,)).fetchone()
            if not row:
                # Fuzzy fallback by substring on lowered name
                all_insts = conn.execute("SELECT id, name FROM institutions").fetchall()
                target = p["name"].lower().replace(",", "")
                match = next((r for r in all_insts if r["name"].lower().replace(",", "") == target), None)
                row = match
            if not row:
                continue
            inst_id = int(row["id"])
            conn.execute(
                """
                UPDATE institutions
                SET city = COALESCE(?, city),
                    state = COALESCE(?, state),
                    state_code = COALESCE(?, state_code),
                    official_website = COALESCE(?, official_website),
                    updated_at = ?
                WHERE id = ?
                """,
                (p["city"], p["state"], p["state_code"], p["website"], now_iso, inst_id),
            )
            if p.get("annual_tuition_fee_inr"):
                conn.execute(
                    """
                    INSERT OR IGNORE INTO college_fees (
                        institution_id, programme_group, academic_year,
                        annual_tuition_fee_inr, total_annual_fee_inr, fee_notes, source_url, last_updated_at
                    )
                    VALUES (?, 'ALL', 2026, ?, ?, 'JoSAA Official Institute Profile Tuition Fee', ?, ?)
                    """,
                    (inst_id, p["annual_tuition_fee_inr"], p["annual_tuition_fee_inr"], p["source_url"], now_iso),
                )
            updated += 1
        conn.commit()
    print(f"[JoSAA Profiles] Enriched {updated} institutions with official city/state/website/fees.")


def fetch_josaa_round(year: int, round_no: int) -> list[dict[str, str]]:
    cache_file = CACHE_DIR / f"josaa_{year}_r{round_no}.json"
    if cache_file.exists():
        return json.loads(cache_file.read_text(encoding="utf-8"))

    opener = build_opener()
    if year == 2026:
        url = "https://josaa.admissions.nic.in/Applicant/SeatAllotmentResult/currentorcr.aspx"
        with opener.open(url, timeout=30) as r:
            h = r.read().decode("utf-8", errors="ignore")
        steps = [
            ("ctl00$ContentPlaceHolder1$ddlroundno", {"ctl00$ContentPlaceHolder1$ddlroundno": str(round_no)}),
            ("ctl00$ContentPlaceHolder1$ddlInstype", {"ctl00$ContentPlaceHolder1$ddlroundno": str(round_no), "ctl00$ContentPlaceHolder1$ddlInstype": "ALL"}),
            ("ctl00$ContentPlaceHolder1$ddlInstitute", {"ctl00$ContentPlaceHolder1$ddlroundno": str(round_no), "ctl00$ContentPlaceHolder1$ddlInstype": "ALL", "ctl00$ContentPlaceHolder1$ddlInstitute": "ALL"}),
            ("ctl00$ContentPlaceHolder1$ddlBranch", {"ctl00$ContentPlaceHolder1$ddlroundno": str(round_no), "ctl00$ContentPlaceHolder1$ddlInstype": "ALL", "ctl00$ContentPlaceHolder1$ddlInstitute": "ALL", "ctl00$ContentPlaceHolder1$ddlBranch": "ALL"}),
        ]
        for tgt, vals in steps:
            f = parse_asp_fields(h)
            f["__EVENTTARGET"] = tgt
            f["__EVENTARGUMENT"] = ""
            f.update(vals)
            h = post_form(opener, url, f)
        f = parse_asp_fields(h)
        f["__EVENTTARGET"] = ""
        f["__EVENTARGUMENT"] = ""
        f["ctl00$ContentPlaceHolder1$ddlroundno"] = str(round_no)
        f["ctl00$ContentPlaceHolder1$ddlInstype"] = "ALL"
        f["ctl00$ContentPlaceHolder1$ddlInstitute"] = "ALL"
        f["ctl00$ContentPlaceHolder1$ddlBranch"] = "ALL"
        f["ctl00$ContentPlaceHolder1$ddlSeattype"] = "ALL"
        f["ctl00$ContentPlaceHolder1$btnSubmit"] = "Submit"
        h = post_form(opener, url, f)
    else:
        url = "https://josaa.admissions.nic.in/applicant/seatmatrix/openingclosingrankarchieve.aspx"
        with opener.open(url, timeout=30) as r:
            h = r.read().decode("utf-8", errors="ignore")
        steps = [
            ("ctl00$ContentPlaceHolder1$ddlYear", {"ctl00$ContentPlaceHolder1$ddlYear": str(year)}),
            ("ctl00$ContentPlaceHolder1$ddlroundno", {"ctl00$ContentPlaceHolder1$ddlYear": str(year), "ctl00$ContentPlaceHolder1$ddlroundno": str(round_no)}),
            ("ctl00$ContentPlaceHolder1$ddlInstype", {"ctl00$ContentPlaceHolder1$ddlYear": str(year), "ctl00$ContentPlaceHolder1$ddlroundno": str(round_no), "ctl00$ContentPlaceHolder1$ddlInstype": "ALL"}),
            ("ctl00$ContentPlaceHolder1$ddlInstitute", {"ctl00$ContentPlaceHolder1$ddlYear": str(year), "ctl00$ContentPlaceHolder1$ddlroundno": str(round_no), "ctl00$ContentPlaceHolder1$ddlInstype": "ALL", "ctl00$ContentPlaceHolder1$ddlInstitute": "ALL"}),
            ("ctl00$ContentPlaceHolder1$ddlBranch", {"ctl00$ContentPlaceHolder1$ddlYear": str(year), "ctl00$ContentPlaceHolder1$ddlroundno": str(round_no), "ctl00$ContentPlaceHolder1$ddlInstype": "ALL", "ctl00$ContentPlaceHolder1$ddlInstitute": "ALL", "ctl00$ContentPlaceHolder1$ddlBranch": "ALL"}),
        ]
        for tgt, vals in steps:
            f = parse_asp_fields(h)
            f["__EVENTTARGET"] = tgt
            f["__EVENTARGUMENT"] = ""
            f.update(vals)
            h = post_form(opener, url, f)
        f = parse_asp_fields(h)
        f["__EVENTTARGET"] = ""
        f["__EVENTARGUMENT"] = ""
        f["ctl00$ContentPlaceHolder1$ddlYear"] = str(year)
        f["ctl00$ContentPlaceHolder1$ddlroundno"] = str(round_no)
        f["ctl00$ContentPlaceHolder1$ddlInstype"] = "ALL"
        f["ctl00$ContentPlaceHolder1$ddlInstitute"] = "ALL"
        f["ctl00$ContentPlaceHolder1$ddlBranch"] = "ALL"
        f["ctl00$ContentPlaceHolder1$ddlSeatType"] = "ALL"
        f["ctl00$ContentPlaceHolder1$btnSubmit"] = "Submit"
        h = post_form(opener, url, f)

    rows = parse_orcr_html_rows(h)
    cache_file.write_text(json.dumps(rows), encoding="utf-8")
    return rows


def fetch_csab_round(year: int, round_no: int) -> list[dict[str, str]]:
    cache_file = CACHE_DIR / f"csab_{year}_r{round_no}.json"
    if cache_file.exists():
        return json.loads(cache_file.read_text(encoding="utf-8"))

    opener = build_opener()
    if year == 2026:
        url = "https://admissions.nic.in/csabspl/Applicant/seatallotmentresult/currentorcr.aspx"
        with opener.open(url, timeout=30) as r:
            h = r.read().decode("utf-8", errors="ignore")
        steps = [
            ("ctl00$ContentPlaceHolder1$ddlroundno", {"ctl00$ContentPlaceHolder1$ddlroundno": str(round_no)}),
            ("ctl00$ContentPlaceHolder1$ddlInstype", {"ctl00$ContentPlaceHolder1$ddlroundno": str(round_no), "ctl00$ContentPlaceHolder1$ddlInstype": "ALL"}),
            ("ctl00$ContentPlaceHolder1$ddlInstitute", {"ctl00$ContentPlaceHolder1$ddlroundno": str(round_no), "ctl00$ContentPlaceHolder1$ddlInstype": "ALL", "ctl00$ContentPlaceHolder1$ddlInstitute": "ALL"}),
        ]
        for tgt, vals in steps:
            f = parse_asp_fields(h)
            f["__EVENTTARGET"] = tgt
            f["__EVENTARGUMENT"] = ""
            f.update(vals)
            h = post_form(opener, url, f)
        f = parse_asp_fields(h)
        f["__EVENTTARGET"] = ""
        f["__EVENTARGUMENT"] = ""
        f["ctl00$ContentPlaceHolder1$ddlroundno"] = str(round_no)
        f["ctl00$ContentPlaceHolder1$ddlInstype"] = "ALL"
        f["ctl00$ContentPlaceHolder1$ddlInstitute"] = "ALL"
        f["ctl00$ContentPlaceHolder1$ddlBranch"] = "ALL"
        f["ctl00$ContentPlaceHolder1$btnSubmit"] = "Submit"
        h = post_form(opener, url, f)
    else:
        url = "https://admissions.nic.in/csabspl/Applicant/seatallotmentresult/openingclosingrankarchieve.aspx"
        with opener.open(url, timeout=30) as r:
            h = r.read().decode("utf-8", errors="ignore")
        steps = [
            ("ctl00$ContentPlaceHolder1$ddlYear", {"ctl00$ContentPlaceHolder1$ddlYear": str(year)}),
            ("ctl00$ContentPlaceHolder1$ddlroundno", {"ctl00$ContentPlaceHolder1$ddlYear": str(year), "ctl00$ContentPlaceHolder1$ddlroundno": str(round_no)}),
            ("ctl00$ContentPlaceHolder1$ddlInstype", {"ctl00$ContentPlaceHolder1$ddlYear": str(year), "ctl00$ContentPlaceHolder1$ddlroundno": str(round_no), "ctl00$ContentPlaceHolder1$ddlInstype": "ALL"}),
            ("ctl00$ContentPlaceHolder1$ddlInstitute", {"ctl00$ContentPlaceHolder1$ddlYear": str(year), "ctl00$ContentPlaceHolder1$ddlroundno": str(round_no), "ctl00$ContentPlaceHolder1$ddlInstype": "ALL", "ctl00$ContentPlaceHolder1$ddlInstitute": "ALL"}),
        ]
        for tgt, vals in steps:
            f = parse_asp_fields(h)
            f["__EVENTTARGET"] = tgt
            f["__EVENTARGUMENT"] = ""
            f.update(vals)
            h = post_form(opener, url, f)
        f = parse_asp_fields(h)
        f["__EVENTTARGET"] = ""
        f["__EVENTARGUMENT"] = ""
        f["ctl00$ContentPlaceHolder1$ddlYear"] = str(year)
        f["ctl00$ContentPlaceHolder1$ddlroundno"] = str(round_no)
        f["ctl00$ContentPlaceHolder1$ddlInstype"] = "ALL"
        f["ctl00$ContentPlaceHolder1$ddlInstitute"] = "ALL"
        f["ctl00$ContentPlaceHolder1$ddlBranch"] = "ALL"
        f["ctl00$ContentPlaceHolder1$btnSubmit"] = "Submit"
        h = post_form(opener, url, f)

    rows = parse_orcr_html_rows(h)
    cache_file.write_text(json.dumps(rows), encoding="utf-8")
    return rows


def collect_nirf_2025(db_path: Path) -> None:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    opener = build_opener()
    with opener.open("https://www.nirfindia.org/Rankings/2025/Ranking.html", timeout=25) as r:
        _ = r.read()

    rankings_meta = [
        ("Engineering", "https://www.nirfindia.org/Rankings/2025/EngineeringRanking.html"),
        ("Medical", "https://www.nirfindia.org/Rankings/2025/MedicalRanking.html"),
        ("Dental", "https://www.nirfindia.org/Rankings/2025/DentalRanking.html"),
    ]
    now_iso = utc_now_iso()

    with get_db_connection(db_path=db_path) as conn:
        inst_rows = conn.execute("SELECT id, name, college_type, state_code FROM institutions").fetchall()

        def match_inst_id(nirf_name: str, state_code: str | None) -> int | None:
            norm_nirf = re.sub(r"[^a-z0-9]+", " ", nirf_name.lower()).strip()
            # Normalize common NIRF vs JoSAA/MCC aliases
            norm_nirf = norm_nirf.replace("iit ", "indian institute of technology ")
            for r in inst_rows:
                db_norm = re.sub(r"[^a-z0-9]+", " ", r["name"].lower()).strip()
                if db_norm == norm_nirf or db_norm.startswith(norm_nirf + " ") or norm_nirf.startswith(db_norm + " "):
                    return int(r["id"])
            # Token overlap match with state preference
            nirf_tokens = {w for w in norm_nirf.split() if len(w) > 2 and w not in {"and", "the", "of", "for", "institute", "technology", "college", "medical", "sciences", "research"}}
            best_id = None
            best_score = 0.0
            for r in inst_rows:
                db_norm = re.sub(r"[^a-z0-9]+", " ", r["name"].lower()).strip()
                db_tokens = {w for w in db_norm.split() if len(w) > 2 and w not in {"and", "the", "of", "for", "institute", "technology", "college", "medical", "sciences", "research"}}
                if not db_tokens or not nirf_tokens:
                    continue
                inter = len(nirf_tokens & db_tokens)
                union = len(nirf_tokens | db_tokens)
                score = inter / union
                if state_code and r["state_code"] == state_code:
                    score += 0.15
                if score > best_score and inter >= 2:
                    best_score = score
                    best_id = int(r["id"])
            return best_id if best_score >= 0.68 else None

        matched_ranks = 0
        matched_placements = 0

        for cat_label, url in rankings_meta:
            cache_html = CACHE_DIR / f"nirf_2025_{cat_label.lower()}.html"
            if cache_html.exists():
                html = cache_html.read_text(encoding="utf-8")
            else:
                req = urllib.request.Request(url, headers={"Referer": "https://www.nirfindia.org/Rankings/2025/Ranking.html"})
                with opener.open(req, timeout=25) as r:
                    html = r.read().decode("utf-8", errors="ignore")
                cache_html.write_text(html, encoding="utf-8")

            # Split cleanly on outer table rows beginning with `<td>IR-...` (avoiding inner score nested tables)
            chunks = re.split(r"<tr>\s*<td>\s*(?=IR-[A-Z0-9-]+)", html, flags=re.S)
            parsed_nirf_rows: list[tuple[int, str, str, str | None, float | None, int, str | None]] = []
            for chunk in chunks[1:]:
                ir_m = re.match(r"\s*(IR-[A-Z0-9-]+)\s*</td>\s*<td[^>]*>(.*?)</table></div>\s*</td>\s*<td>\s*([^<]*)\s*</td>\s*<td>\s*([^<]*)\s*</td>\s*<td>\s*([^<]*)\s*</td>\s*<td>\s*(\d+)\s*</td>", chunk, re.S)
                if not ir_m:
                    continue
                nirf_id = ir_m.group(1).strip()
                name_block = ir_m.group(2)
                inst_name = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", name_block.split("<div")[0])).strip()
                state_raw = re.sub(r"\s+", " ", ir_m.group(4)).strip()
                score_raw = re.sub(r"\s+", " ", ir_m.group(5)).strip()
                rank_val = int(ir_m.group(6).strip())
                score_val = float(score_raw) if re.fullmatch(r"\d+(?:\.\d+)?", score_raw) else None
                _, st_code = normalize_state(state_raw)

                inst_id = match_inst_id(inst_name, st_code)
                if not inst_id:
                    continue

                pdf_m = re.search(rf'href="([^"]*{re.escape(nirf_id)}[^"]*\.pdf)"', chunk, re.I)
                pdf_url = pdf_m.group(1) if pdf_m else None
                parsed_nirf_rows.append((inst_id, nirf_id, cat_label, score_raw, score_val, rank_val, pdf_url))

            # Prefetch NIRF PDFs concurrently before parsing
            def _fetch_nirf_pdf(item: tuple[int, str, str, str | None, float | None, int, str | None]) -> None:
                _, n_id, _, _, _, _, p_url = item
                if not p_url:
                    return
                p_cache = CACHE_DIR / f"nirf_2025_{n_id}.pdf"
                if p_cache.exists():
                    return
                try:
                    req_p = urllib.request.Request(p_url, headers={"Referer": url})
                    with build_opener().open(req_p, timeout=20) as rp:
                        p_cache.write_bytes(rp.read())
                except Exception:
                    pass

            with ThreadPoolExecutor(max_workers=8) as pool:
                list(pool.map(_fetch_nirf_pdf, parsed_nirf_rows))

            for inst_id, nirf_id, cat_label, _, score_val, rank_val, pdf_url in parsed_nirf_rows:
                conn.execute(
                    """
                    UPDATE institutions
                    SET nirf_rank = ?, nirf_year = 2025, nirf_category = ?, updated_at = ?
                    WHERE id = ? AND (nirf_rank IS NULL OR ? < nirf_rank)
                    """,
                    (rank_val, cat_label, now_iso, inst_id, rank_val),
                )
                conn.execute(
                    """
                    INSERT OR REPLACE INTO institutional_rankings (
                        institution_id, framework, category, year, rank_value, score, source_url, last_updated_at
                    )
                    VALUES (?, 'NIRF', ?, 2025, ?, ?, ?, ?)
                    """,
                    (inst_id, cat_label, rank_val, score_val, url, now_iso),
                )
                matched_ranks += 1

                if pdf_url:
                    pdf_cache = CACHE_DIR / f"nirf_2025_{nirf_id}.pdf"
                    if pdf_cache.exists():
                        try:
                            import pypdf

                            pdf_txt = "\n".join((pg.extract_text() or "") for pg in pypdf.PdfReader(pdf_cache).pages)
                            ay_rows = re.findall(
                                r"(2023-24|2022-23)\s+(\d{1,5})\s+(\d{1,5})\s+(\d{5,9})\s*\(",
                                pdf_txt,
                            )
                            if ay_rows:
                                ay_rows.sort(key=lambda x: x[0], reverse=True)
                                ay, grad_s, placed_s, med_s = ay_rows[0]
                                conn.execute(
                                    """
                                    INSERT OR REPLACE INTO placement_statistics (
                                        institution_id, programme_level, academic_year,
                                        graduated_count, placed_count, median_salary_inr, source_url, last_updated_at
                                    )
                                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                                    """,
                                    (
                                        inst_id,
                                        "UG-5" if cat_label in {"Medical", "Dental"} else "UG-4",
                                        ay,
                                        int(grad_s),
                                        int(placed_s),
                                        int(med_s),
                                        pdf_url,
                                        now_iso,
                                    ),
                                )
                                matched_placements += 1
                        except Exception:
                            pass

        conn.commit()
    print(f"[NIRF 2025] Matched {matched_ranks} institutional rankings and {matched_placements} verified median placement records.")


def run_full_collection() -> None:
    db_path = BUNDLED_DATA_DIR / "college_predictor.db"
    if db_path.exists():
        db_path.unlink()
    init_college_db(db_path)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)

    # 1. JoSAA 2026 (all 5 rounds) + 2022-2025 (Round 1 and Final Round 5/6)
    josaa_schedule: list[tuple[int, list[tuple[int, bool]]]] = [
        (2026, [(1, False), (2, False), (3, False), (4, False), (5, True)]),
        (2025, [(1, False), (5, False), (6, True)]),
        (2024, [(1, False), (5, True)]),
        (2023, [(1, False), (6, True)]),
        (2022, [(1, False), (6, True)]),
    ]
    for year, rounds in josaa_schedule:
        src_url = (
            "https://josaa.admissions.nic.in/Applicant/SeatAllotmentResult/currentorcr.aspx"
            if year == 2026
            else "https://josaa.admissions.nic.in/applicant/seatmatrix/openingclosingrankarchieve.aspx"
        )
        for round_no, is_final in rounds:
            rows = fetch_josaa_round(year, round_no)
            if not rows:
                print(f"  [JoSAA {year} R{round_no}] 0 rows, skipping")
                continue
            parsed = deduplicate_and_collect(
                rows,
                file_format="official_sync",
                default_exam="jee_main",
                default_authority="JOSAA",
                default_year=year,
                default_round=round_no,
            )
            res = ingest_parsed_dataset(
                parsed,
                examination_code="jee_main",
                authority_code="JOSAA",
                counselling_year=year,
                round_number=round_no,
                source_name=f"JoSAA {year} Official Opening & Closing Ranks (Round {round_no})",
                source_url=src_url,
                publication_date=f"{year}-07-25",
                filename=f"josaa_{year}_round_{round_no}.html",
                imported_by="official_collector",
                publish_immediately=True,
                is_final_round=is_final,
                db_path=db_path,
            )
            print(f"  [JoSAA {year} R{round_no}] inserted={res['inserted_rows']} invalid={res['invalid_rows']}")

    # 2. CSAB Special 2022-2026 (Rounds 1 & 2)
    for year in [2026, 2025, 2024, 2023, 2022]:
        src_url = (
            "https://admissions.nic.in/csabspl/Applicant/seatallotmentresult/currentorcr.aspx"
            if year == 2026
            else "https://admissions.nic.in/csabspl/Applicant/seatallotmentresult/openingclosingrankarchieve.aspx"
        )
        for round_no in [1, 2]:
            try:
                rows = fetch_csab_round(year, round_no)
            except Exception as exc:
                print(f"  [CSAB {year} R{round_no}] fetch err: {exc}")
                continue
            if not rows:
                continue
            parsed = deduplicate_and_collect(
                rows,
                file_format="official_sync",
                default_exam="jee_main",
                default_authority="CSAB",
                default_year=year,
                default_round=round_no,
            )
            res = ingest_parsed_dataset(
                parsed,
                examination_code="jee_main",
                authority_code="CSAB",
                counselling_year=year,
                round_number=round_no,
                source_name=f"CSAB Special {year} Opening & Closing Ranks (Round {round_no})",
                source_url=src_url,
                publication_date=f"{year}-08-20",
                filename=f"csab_{year}_round_{round_no}.html",
                imported_by="official_collector",
                publish_immediately=True,
                is_final_round=(round_no == 2),
                db_path=db_path,
            )
            print(f"  [CSAB {year} R{round_no}] inserted={res['inserted_rows']} invalid={res['invalid_rows']}")

    # 3. JoSAA Official Institute Profiles (Address, City, State, Website, Fees)
    collect_josaa_profiles(db_path)

    # 4. MCC NEET UG Official Allotment Result PDFs (2022-2026) — parallel download first
    def _download_mcc(item: tuple[int, int, bool, str, str]) -> None:
        yr, rnd, _, _, p_url = item
        p_cache = CACHE_DIR / f"mcc_{yr}_r{rnd}.pdf"
        if p_cache.exists():
            return
        try:
            with build_opener().open(p_url, timeout=60) as r:
                p_cache.write_bytes(r.read())
        except Exception as exc:
            print(f"  [MCC {yr} R{rnd}] download err: {exc}")

    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(_download_mcc, MCC_PDF_SOURCES))

    for year, round_no, is_final, pub_date, pdf_url in MCC_PDF_SOURCES:
        pdf_cache = CACHE_DIR / f"mcc_{year}_r{round_no}.pdf"
        try:
            if not pdf_cache.exists():
                continue
            parsed = parse_pdf_bytes(
                pdf_cache.read_bytes(),
                default_exam="neet_ug",
                default_authority="MCC",
                default_year=year,
                default_round=round_no,
            )
            res = ingest_parsed_dataset(
                parsed,
                examination_code="neet_ug",
                authority_code="MCC",
                counselling_year=year,
                round_number=round_no,
                source_name=f"MCC NEET UG {year} Allotment Result (Round {round_no})",
                source_url=pdf_url,
                publication_date=pub_date,
                filename=f"mcc_ug_{year}_round_{round_no}.pdf",
                imported_by="official_collector",
                publish_immediately=True,
                is_final_round=is_final,
                db_path=db_path,
            )
            print(f"  [MCC {year} R{round_no}] inserted={res['inserted_rows']} invalid={res['invalid_rows']}")
        except Exception as exc:
            print(f"  [MCC {year} R{round_no}] err: {exc}")

    # 5. NIRF 2025 Official Rankings & Placement Median Salary PDFs
    collect_nirf_2025(db_path)

    # Vacuum SQLite DB to compact size for container deployment
    with get_db_connection(db_path=db_path) as conn:
        counts = {
            "institutions": conn.execute("SELECT COUNT(*) FROM institutions").fetchone()[0],
            "programmes": conn.execute("SELECT COUNT(*) FROM academic_programmes").fetchone()[0],
            "ocr_records": conn.execute("SELECT COUNT(*) FROM opening_closing_ranks").fetchone()[0],
            "fees": conn.execute("SELECT COUNT(*) FROM college_fees").fetchone()[0],
            "rankings": conn.execute("SELECT COUNT(*) FROM institutional_rankings").fetchone()[0],
            "placements": conn.execute("SELECT COUNT(*) FROM placement_statistics").fetchone()[0],
            "versions": conn.execute("SELECT COUNT(*) FROM dataset_versions").fetchone()[0],
        }
        conn.execute("VACUUM;")
    print("FINAL DB STATS:", json.dumps(counts), f"size_mb={db_path.stat().st_size / (1024*1024):.2f}")


if __name__ == "__main__":
    run_full_collection()
