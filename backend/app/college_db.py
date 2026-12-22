"""Normalized SQLite persistence and schema manager for the College Predictor."""

from __future__ import annotations

import shutil
import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

from backend.app.config import BUNDLED_DATA_DIR, COLLEGE_DB_PATH, DATA_DIR

_SNAPSHOT = BUNDLED_DATA_DIR / "college_predictor.db"
_COPY_LOCK = threading.Lock()

SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS examinations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    rank_label TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS counselling_authorities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    official_url TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS institutions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    canonical_code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    short_name TEXT,
    college_type TEXT NOT NULL,
    city TEXT,
    state TEXT,
    state_code TEXT,
    official_website TEXT,
    nirf_rank INTEGER,
    nirf_year INTEGER,
    nirf_category TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS academic_programmes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    branch_group TEXT NOT NULL,
    degree TEXT,
    duration_years INTEGER
);

CREATE TABLE IF NOT EXISTS counselling_years (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    year INTEGER NOT NULL UNIQUE,
    is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS counselling_rounds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    authority_id INTEGER NOT NULL REFERENCES counselling_authorities(id),
    year INTEGER NOT NULL,
    round_number INTEGER NOT NULL,
    round_label TEXT NOT NULL,
    is_final_round INTEGER NOT NULL DEFAULT 0,
    UNIQUE(authority_id, year, round_number)
);

CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    base_category TEXT NOT NULL,
    is_pwd INTEGER NOT NULL DEFAULT 0,
    label TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quotas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL,
    description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS seat_pools (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS data_sources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    authority_code TEXT NOT NULL,
    source_url TEXT NOT NULL,
    publication_date TEXT,
    last_updated_at TEXT NOT NULL,
    notes TEXT
);

CREATE TABLE IF NOT EXISTS dataset_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version_tag TEXT NOT NULL UNIQUE,
    authority_id INTEGER NOT NULL REFERENCES counselling_authorities(id),
    examination_id INTEGER NOT NULL REFERENCES examinations(id),
    counselling_year INTEGER NOT NULL,
    round_number INTEGER,
    data_source_id INTEGER NOT NULL REFERENCES data_sources(id),
    status TEXT NOT NULL DEFAULT 'draft',
    record_count INTEGER NOT NULL DEFAULT 0,
    published_at TEXT,
    created_at TEXT NOT NULL,
    notes TEXT
);

CREATE TABLE IF NOT EXISTS dataset_import_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version_id INTEGER NOT NULL REFERENCES dataset_versions(id),
    filename TEXT NOT NULL,
    file_format TEXT NOT NULL,
    source_url TEXT NOT NULL,
    total_rows INTEGER NOT NULL DEFAULT 0,
    inserted_rows INTEGER NOT NULL DEFAULT 0,
    duplicate_rows INTEGER NOT NULL DEFAULT 0,
    invalid_rows INTEGER NOT NULL DEFAULT 0,
    errors_json TEXT NOT NULL DEFAULT '[]',
    preview_json TEXT NOT NULL DEFAULT '[]',
    imported_by TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_review',
    created_at TEXT NOT NULL,
    verified_at TEXT
);

CREATE TABLE IF NOT EXISTS opening_closing_ranks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version_id INTEGER NOT NULL REFERENCES dataset_versions(id) ON DELETE CASCADE,
    examination_id INTEGER NOT NULL REFERENCES examinations(id),
    authority_id INTEGER NOT NULL REFERENCES counselling_authorities(id),
    institution_id INTEGER NOT NULL REFERENCES institutions(id),
    programme_id INTEGER NOT NULL REFERENCES academic_programmes(id),
    year_id INTEGER NOT NULL REFERENCES counselling_years(id),
    round_id INTEGER NOT NULL REFERENCES counselling_rounds(id),
    category_id INTEGER NOT NULL REFERENCES categories(id),
    quota_id INTEGER NOT NULL REFERENCES quotas(id),
    seat_pool_id INTEGER NOT NULL REFERENCES seat_pools(id),
    rank_type TEXT NOT NULL,
    is_preparatory INTEGER NOT NULL DEFAULT 0,
    opening_rank INTEGER NOT NULL,
    closing_rank INTEGER NOT NULL,
    allotted_count INTEGER,
    UNIQUE(
        version_id,
        institution_id,
        programme_id,
        round_id,
        category_id,
        quota_id,
        seat_pool_id,
        rank_type,
        is_preparatory
    )
);

CREATE TABLE IF NOT EXISTS seat_matrices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version_id INTEGER NOT NULL REFERENCES dataset_versions(id) ON DELETE CASCADE,
    institution_id INTEGER NOT NULL REFERENCES institutions(id),
    programme_id INTEGER NOT NULL REFERENCES academic_programmes(id),
    year_id INTEGER NOT NULL REFERENCES counselling_years(id),
    round_id INTEGER REFERENCES counselling_rounds(id),
    quota_id INTEGER REFERENCES quotas(id),
    category_id INTEGER REFERENCES categories(id),
    seat_pool_id INTEGER REFERENCES seat_pools(id),
    total_seats INTEGER NOT NULL,
    source_id INTEGER NOT NULL REFERENCES data_sources(id),
    last_updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS college_fees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    institution_id INTEGER NOT NULL REFERENCES institutions(id),
    programme_group TEXT NOT NULL,
    academic_year INTEGER NOT NULL,
    annual_tuition_fee_inr INTEGER,
    total_annual_fee_inr INTEGER,
    fee_notes TEXT,
    source_url TEXT NOT NULL,
    last_updated_at TEXT NOT NULL,
    UNIQUE(institution_id, programme_group, academic_year)
);

CREATE TABLE IF NOT EXISTS institutional_rankings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    institution_id INTEGER NOT NULL REFERENCES institutions(id),
    framework TEXT NOT NULL,
    category TEXT NOT NULL,
    year INTEGER NOT NULL,
    rank_value INTEGER NOT NULL,
    score REAL,
    source_url TEXT NOT NULL,
    last_updated_at TEXT NOT NULL,
    UNIQUE(institution_id, framework, category, year)
);

CREATE TABLE IF NOT EXISTS placement_statistics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    institution_id INTEGER NOT NULL REFERENCES institutions(id),
    programme_level TEXT NOT NULL,
    academic_year TEXT NOT NULL,
    graduated_count INTEGER,
    placed_count INTEGER,
    median_salary_inr INTEGER NOT NULL,
    source_url TEXT NOT NULL,
    last_updated_at TEXT NOT NULL,
    UNIQUE(institution_id, programme_level, academic_year)
);

CREATE INDEX IF NOT EXISTS idx_ocr_predict_core
    ON opening_closing_ranks(examination_id, authority_id, year_id, round_id, quota_id, seat_pool_id, is_preparatory, closing_rank);
CREATE INDEX IF NOT EXISTS idx_ocr_inst_prog
    ON opening_closing_ranks(institution_id, programme_id, examination_id, year_id);
CREATE INDEX IF NOT EXISTS idx_ocr_cat_rank
    ON opening_closing_ranks(category_id, rank_type, closing_rank);
CREATE INDEX IF NOT EXISTS idx_ocr_version
    ON opening_closing_ranks(version_id);
CREATE INDEX IF NOT EXISTS idx_inst_type_state
    ON institutions(college_type, state_code, nirf_rank);
CREATE INDEX IF NOT EXISTS idx_prog_branch
    ON academic_programmes(branch_group, degree);
"""


EXAMINATIONS_SEED = [
    ("jee_main", "JEE Main (NITs / IIITs / GFTIs)", "JEE Main CRL / Category Rank"),
    ("jee_adv", "JEE Advanced (IITs)", "JEE Advanced CRL / Category Rank"),
    ("neet_ug", "NEET UG (Medical & Dental)", "NEET All-India Rank"),
]

AUTHORITIES_SEED = [
    ("JOSAA", "Joint Seat Allocation Authority (JoSAA)", "https://josaa.nic.in/"),
    ("CSAB", "Central Seat Allocation Board (CSAB Special)", "https://csab.nic.in/"),
    ("MCC", "Medical Counselling Committee (MCC DGHS)", "https://mcc.nic.in/"),
    ("STATE_MEDICAL", "State Medical Counselling Authority", "https://mcc.nic.in/"),
]

CATEGORIES_SEED = [
    ("OPEN", "OPEN", 0, "OPEN (General / Unreserved)"),
    ("EWS", "EWS", 0, "GEN-EWS"),
    ("OBC-NCL", "OBC-NCL", 0, "OBC-NCL"),
    ("SC", "SC", 0, "SC"),
    ("ST", "ST", 0, "ST"),
    ("OPEN (PwD)", "OPEN", 1, "OPEN (PwD)"),
    ("EWS (PwD)", "EWS", 1, "GEN-EWS (PwD)"),
    ("OBC-NCL (PwD)", "OBC-NCL", 1, "OBC-NCL (PwD)"),
    ("SC (PwD)", "SC", 1, "SC (PwD)"),
    ("ST (PwD)", "ST", 1, "ST (PwD)"),
]

QUOTAS_SEED = [
    ("AI", "All India (AI)", "Open All-India quota across IITs, IIITs, and AI-participating GFTIs"),
    ("HS", "Home State (HS)", "50% Home State quota for NITs and eligible state-pool GFTIs"),
    ("OS", "Other State (OS)", "50% Other State quota for NITs when candidate Home State differs"),
    ("GO", "Goa State Pool (GO)", "Specific Goa quota in participating institutes"),
    ("JK", "Jammu & Kashmir Pool (JK)", "Specific J&K quota seats"),
    ("LA", "Ladakh Pool (LA)", "Specific Ladakh quota seats"),
    ("AIQ", "15% All India Quota (AIQ)", "MCC 15% All India Quota in Government Medical & Dental Colleges"),
    ("OPEN_SEAT", "100% Open Seat Quota (AIIMS/BHU/JIPMER)", "All-India open counselling without domicile restrictions"),
    ("JIPMER_PUDUCHERRY", "JIPMER Internal (Puducherry Domicile)", "JIPMER seats reserved for Puducherry UT domicile candidates"),
    ("CENTRAL_DU", "Delhi University Internal Quota (DU)", "85% Delhi University institutional quota via MCC"),
    ("CENTRAL_IP", "IP University Internal Quota (IP)", "85% IPU Delhi institutional quota via MCC"),
    ("CENTRAL_AMU", "AMU Internal Quota", "Aligarh Muslim University 50% internal institutional quota"),
    ("CENTRAL_JAMIA", "Jamia Internal Quota", "Jamia Millia Islamia BDS institutional quota"),
    ("ESIC_IP", "ESIC Insured Persons Quota", "Employees' State Insurance Corporation IP ward quota"),
    ("DEEMED_PAID", "Deemed University Paid Seats", "100% MCC Deemed Universities Management/Paid Seats"),
    ("NRI", "NRI / Foreign Quota", "NRI / OCI / Foreign national quota seats"),
    ("MINORITY", "Minority Quota (Muslim/Jain)", "Minority seats in designated Central / Deemed institutions"),
    ("STATE", "State Counselling Quota", "State domicile medical/dental counselling seats"),
]

SEAT_POOLS_SEED = [
    ("Gender-Neutral", "Gender-Neutral Pool"),
    ("Female-only", "Female-only (including Supernumerary)"),
    ("All", "All Candidates (No Gender Split)"),
]


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def init_college_db(db_path: Path = COLLEGE_DB_PATH) -> Path:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    if not db_path.exists():
        gz_path = Path(f"{db_path}.gz")
        if gz_path.exists():
            import gzip

            with gzip.open(gz_path, "rb") as f_in, db_path.open("wb") as f_out:
                shutil.copyfileobj(f_in, f_out)
    with sqlite3.connect(db_path) as conn:
        conn.executescript(SCHEMA_SQL)
        conn.executemany(
            "INSERT OR IGNORE INTO examinations (code, name, rank_label) VALUES (?, ?, ?)",
            EXAMINATIONS_SEED,
        )
        conn.executemany(
            "INSERT OR IGNORE INTO counselling_authorities (code, name, official_url) VALUES (?, ?, ?)",
            AUTHORITIES_SEED,
        )
        conn.executemany(
            "INSERT OR IGNORE INTO categories (code, base_category, is_pwd, label) VALUES (?, ?, ?, ?)",
            CATEGORIES_SEED,
        )
        conn.executemany(
            "INSERT OR IGNORE INTO quotas (code, label, description) VALUES (?, ?, ?)",
            QUOTAS_SEED,
        )
        conn.executemany(
            "INSERT OR IGNORE INTO seat_pools (code, label) VALUES (?, ?)",
            SEAT_POOLS_SEED,
        )
        conn.commit()
    return db_path


@contextmanager
def get_db_connection(db_path: Path = COLLEGE_DB_PATH, read_only: bool = False) -> Iterator[sqlite3.Connection]:
    # A packaged Vercel snapshot is immutable. Only materialize the writable
    # runtime DB for the first admin write. Never replace a modified copy.
    snapshot = (
        db_path == DATA_DIR / "college_predictor.db"
        and db_path != _SNAPSHOT and not db_path.exists() and _SNAPSHOT.is_file()
    )
    if snapshot and not read_only:
        with _COPY_LOCK:
            if not db_path.exists():
                db_path.parent.mkdir(parents=True, exist_ok=True)
                temporary = db_path.with_suffix(".db.copying")
                shutil.copyfile(_SNAPSHOT, temporary)
                temporary.replace(db_path)
    if not snapshot and not db_path.exists():
        init_college_db(db_path)
    if read_only:
        uri = _SNAPSHOT.resolve().as_uri() + "?mode=ro&immutable=1" if snapshot else db_path.resolve().as_uri() + "?mode=ro"
        conn = sqlite3.connect(uri, uri=True, check_same_thread=False)
    else:
        conn = sqlite3.connect(db_path, timeout=30.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    if not read_only:
        conn.execute("PRAGMA journal_mode = WAL;")
    try:
        yield conn
    finally:
        conn.close()
