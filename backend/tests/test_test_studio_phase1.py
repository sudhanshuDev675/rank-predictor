"""Phase 1 tests: Alembic schema migrations, generic exam registry discovery, pattern invariants, and admin verification."""

from __future__ import annotations

import json
import shutil
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import inspect

from backend.app.config import CONFIGS_DIR, SCHEMA_PATH
from backend.app.main import create_app
from backend.app.registry import ExamRegistry
from backend.app.test_studio.database import create_studio_engine, get_db_session, reset_engine_cache
from backend.app.test_studio.exam_engine import sync_examinations_from_registry
from backend.app.test_studio.models import AuditLog
from sqlalchemy import select


@pytest.fixture()
def studio_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "phase1_test_studio.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    monkeypatch.setenv("TEST_STUDIO_DATABASE_URL", db_url)
    monkeypatch.setenv("RANK_PREDICTOR_ADMIN_KEY", "test-admin-passkey")
    reset_engine_cache()

    # Copy configs including a synthetic 13th blueprint to prove generic discovery
    configs_dir = tmp_path / "configs"
    models_dir = tmp_path / "models"
    configs_dir.mkdir()
    models_dir.mkdir()
    for p in CONFIGS_DIR.glob("*.json"):
        shutil.copy2(p, configs_dir / p.name)

    sample_extra = json.loads((CONFIGS_DIR / "jee_main.json").read_text(encoding="utf-8"))
    sample_extra["exam_id"] = "bitsat_test"
    sample_extra["display_name"] = "BITSAT Test Blueprint"
    sample_extra["short_name"] = "BITSAT"
    (configs_dir / "bitsat_test.json").write_text(json.dumps(sample_extra), encoding="utf-8")

    app = create_app()
    with TestClient(app) as client:
        registry = ExamRegistry(
            configs_dir=configs_dir,
            models_dir=models_dir,
            schema_path=configs_dir / "schema.json",
        )
        registry.refresh()
        app.state.registry = registry
        with get_db_session() as session:
            sync_examinations_from_registry(session, registry)
        yield client, db_url

    reset_engine_cache()


def test_alembic_migration_creates_26_student_tables_no_org_tables(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    db_file = tmp_path / "alembic_verify.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    monkeypatch.setenv("TEST_STUDIO_DATABASE_URL", db_url)
    reset_engine_cache()

    alembic_cfg = Config("alembic.ini")
    alembic_cfg.set_main_option("sqlalchemy.url", db_url)
    command.upgrade(alembic_cfg, "head")

    engine = create_studio_engine(db_url)
    tables = set(inspect(engine).get_table_names())
    expected = {
        "ts_users",
        "ts_student_profiles",
        "ts_examinations",
        "ts_examination_patterns",
        "ts_subjects",
        "ts_chapters",
        "ts_topics",
        "ts_question_groups",
        "ts_questions",
        "ts_question_options",
        "ts_question_validations",
        "ts_test_blueprints",
        "ts_test_papers",
        "ts_test_questions",
        "ts_test_attempts",
        "ts_student_answers",
        "ts_test_analytics",
        "ts_chapter_mastery",
        "ts_mistake_notebook",
        "ts_bookmarks",
        "ts_subscriptions",
        "ts_payments",
        "ts_usage_allowances",
        "ts_ai_usage_logs",
        "ts_question_reports",
        "ts_audit_logs",
    }
    assert expected.issubset(tables)
    # Strictly no organization / teacher / coaching institute tables
    forbidden_substrings = ("organization", "teacher", "coaching", "institute_membership", "batch")
    assert not any(any(sub in t for sub in forbidden_substrings) for t in tables)
    engine.dispose()
    reset_engine_cache()


def test_discovers_all_12_exams_plus_dynamic_config_all_unverified_initially(studio_client) -> None:
    client, _ = studio_client
    resp = client.get("/api/test-studio/exams")
    assert resp.status_code == 200
    items = resp.json()
    codes = {i["code"] for i in items}
    expected_12 = {
        "jee_main",
        "jee_adv",
        "neet_ug",
        "gate_cs",
        "gate_ece",
        "gate_ee",
        "cat",
        "clat_ug",
        "upsc_prelims",
        "cuet_ug",
        "ugc_net",
        "ssc_cgl",
    }
    assert expected_12.issubset(codes)
    assert "bitsat_test" in codes
    # Must default to unverified for 2027 cycle until admin approves
    for item in items:
        assert item["active_pattern"] is not None
        assert item["active_pattern"]["verification_status"] == "unverified"
        assert item["official_pattern_ready"] is False

    # Detail endpoint works cleanly
    jee = client.get("/api/test-studio/exams/jee_main")
    assert jee.status_code == 200
    assert jee.json()["active_pattern"]["maximum_marks"] == 300.0


def test_admin_pattern_invariants_and_verification_workflow(studio_client) -> None:
    client, _ = studio_client

    # Must reject unauthenticated admin calls
    unauth = client.get("/api/admin/test-studio/patterns")
    assert unauth.status_code == 401

    login = client.post("/api/admin/auth/login", json={"admin_key": "test-admin-passkey"})
    assert login.status_code == 200

    # Reject invalid pattern where section marks != maximum_marks
    bad_pat = client.post(
        "/api/admin/test-studio/patterns",
        json={
            "examination_code": "jee_main",
            "exam_year": 2027,
            "config_version": "v2.0",
            "duration_minutes": 180,
            "maximum_marks": 999,
            "negative_marking_summary": "+4/-1",
            "sections": [
                {
                    "section_id": "phy",
                    "name": "Physics",
                    "subject_code": "physics",
                    "question_types": ["single_mcq"],
                    "total_questions": 25,
                    "compulsory_questions": 25,
                    "optional_questions": 0,
                    "marks_per_question": 4.0,
                    "negative_marks": 1.0,
                }
            ],
        },
    )
    assert bad_pat.status_code == 422

    # Upsert valid 2027 verified candidate pattern
    good_pat = client.post(
        "/api/admin/test-studio/patterns",
        json={
            "examination_code": "jee_main",
            "exam_year": 2027,
            "config_version": "v2.0",
            "duration_minutes": 180,
            "maximum_marks": 300,
            "negative_marking_summary": "+4/-1 across all 75 compulsory questions",
            "supported_languages": ["en", "hi"],
            "official_source_urls": [],
            "sections": [
                {
                    "section_id": "phy",
                    "name": "Physics",
                    "subject_code": "physics",
                    "question_types": ["single_mcq", "numerical"],
                    "total_questions": 25,
                    "compulsory_questions": 25,
                    "optional_questions": 0,
                    "marks_per_question": 4.0,
                    "negative_marks": 1.0,
                },
                {
                    "section_id": "chem",
                    "name": "Chemistry",
                    "subject_code": "chemistry",
                    "question_types": ["single_mcq", "numerical"],
                    "total_questions": 25,
                    "compulsory_questions": 25,
                    "optional_questions": 0,
                    "marks_per_question": 4.0,
                    "negative_marks": 1.0,
                },
                {
                    "section_id": "math",
                    "name": "Mathematics",
                    "subject_code": "mathematics",
                    "question_types": ["single_mcq", "numerical"],
                    "total_questions": 25,
                    "compulsory_questions": 25,
                    "optional_questions": 0,
                    "marks_per_question": 4.0,
                    "negative_marks": 1.0,
                },
            ],
        },
    )
    assert good_pat.status_code == 200
    pat_id = good_pat.json()["id"]

    # Attempting to verify WITHOUT official source URL must fail 422
    no_url_verify = client.post(
        f"/api/admin/test-studio/patterns/{pat_id}/verify",
        json={"verification_status": "verified"},
    )
    assert no_url_verify.status_code == 422

    # Verifying WITH official source URL succeeds and activates official_pattern_ready
    ok_verify = client.post(
        f"/api/admin/test-studio/patterns/{pat_id}/verify",
        json={
            "verification_status": "verified",
            "official_source_urls": ["https://jeemain.nta.nic.in/"],
            "notes": "Verified against official NTA 2027 bulletin.",
        },
    )
    assert ok_verify.status_code == 200
    assert ok_verify.json()["verification_status"] == "verified"
    assert ok_verify.json()["official_pattern_ready"] is True

    jee_after = client.get("/api/test-studio/exams/jee_main").json()
    assert jee_after["official_pattern_ready"] is True

    with get_db_session() as session:
        logs = session.scalars(select(AuditLog).where(AuditLog.action == "pattern_verified")).all()
        assert len(logs) >= 1
